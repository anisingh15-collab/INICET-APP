import { Router } from 'express';
import { asyncHandler, NotFoundError, BadRequestError } from '../middleware/errorHandler';
import { getUserSubcollection, Timestamp } from '../config/firebase-admin';
import { generateE1pSchema } from '../validators/schemas';
import { getProvider } from '../llm/provider';
import { llmRateLimiter } from '../middleware/rateLimit';

const router = Router();

const E1P_SYSTEM_PROMPT = `You are creating an Emergency One-Pager (E1P) for last-minute exam revision. An E1P is a single-page, ultra-condensed summary of an entire system/block.

## E1P FORMAT
Return content as markdown with these sections:

# [System Name] - Emergency One-Pager

## 🔴 Critical 5 (Absolute Must-Know)
[5 most critical facts that WILL appear on the exam]

## ⚔️ Top Confusers
[Key differentiating facts for commonly confused conditions]

## 🔢 Numbers That Matter
[All critical cutoffs, staging criteria, percentages]

## 💊 Treatment Cheat Sheet
[Quick reference for treatment of choice for key conditions]

## ⚡ Quick Fire Facts
[Rapid-fire high-yield facts, one per line]

## ⚠️ Don't Forget
[Commonly missed but important facts]

## GUIDELINES
- Maximum 1 page when printed (roughly 400-500 words)
- Every word must earn its place
- Use abbreviations where standard
- Include mnemonics
- Focus on discriminating information
- This is the LAST thing to read before the exam
`;

// GET /api/e1p - List all E1Ps
router.get('/', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { system } = req.query;
  
  const e1psRef = getUserSubcollection(userId, 'e1ps');
  let query = e1psRef.orderBy('createdAt', 'desc');
  
  if (system) {
    query = e1psRef
      .where('system', '==', system)
      .orderBy('createdAt', 'desc');
  }
  
  const snapshot = await query.limit(50).get();
  const e1ps = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  }));

  res.json({ success: true, data: e1ps });
}));

// GET /api/e1p/:id - Get single E1P
router.get('/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const e1pRef = getUserSubcollection(userId, 'e1ps').doc(id);
  const doc = await e1pRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('E1P not found');
  }

  res.json({ success: true, data: { id: doc.id, ...doc.data() } });
}));

// POST /api/e1p/generate - Generate E1P
router.post('/generate', llmRateLimiter, asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const input = generateE1pSchema.parse(req.body);
  
  // Gather Micro-CRNs for the topics
  const crnsRef = getUserSubcollection(userId, 'microCrns');
  const topicsRef = getUserSubcollection(userId, 'topics');
  
  let microCrnContent: string[] = [];
  let errorPatterns: string[] = [];
  
  // Get content from specified Micro-CRNs
  if (input.microCrnIds?.length) {
    for (const crnId of input.microCrnIds) {
      const crnDoc = await crnsRef.doc(crnId).get();
      if (crnDoc.exists) {
        microCrnContent.push(crnDoc.data()!.markdown);
      }
    }
  }
  
  // Get content from topics
  for (const topicId of input.topicIds) {
    const topicDoc = await topicsRef.doc(topicId).get();
    if (topicDoc.exists) {
      const topicData = topicDoc.data()!;
      
      // Get Micro-CRN for this topic if not already included
      const crnSnapshot = await crnsRef
        .where('topicId', '==', topicId)
        .orderBy('createdAt', 'desc')
        .limit(1)
        .get();
      
      if (!crnSnapshot.empty && !input.microCrnIds?.includes(crnSnapshot.docs[0].id)) {
        microCrnContent.push(crnSnapshot.docs[0].data().markdown);
      }
      
      // Gather error patterns from topic stats
      const stats = topicData.stats || {};
      if (stats.conceptGaps > 5) {
        errorPatterns.push(`High concept gaps in ${topicData.name}`);
      }
    }
  }

  if (microCrnContent.length === 0) {
    throw BadRequestError('No Micro-CRNs found for the specified topics. Generate Micro-CRNs first.');
  }

  // Build prompt
  const userPrompt = `Generate an Emergency One-Pager for the ${input.system} system.

Based on these Micro-CRNs:

${microCrnContent.join('\n\n---\n\n')}

${errorPatterns.length > 0 ? `\nError patterns to address:\n${errorPatterns.join('\n')}` : ''}

Create a condensed, ultra-high-yield one-pager for last-minute revision.`;

  // Call LLM
  const provider = getProvider();
  const completion = await provider.generateCompletion({
    systemPrompt: E1P_SYSTEM_PROMPT,
    userPrompt,
    maxTokens: 2048,
    temperature: 0.3,
  });

  // Save to database
  const e1psRef = getUserSubcollection(userId, 'e1ps');
  const now = Timestamp.now();
  
  const e1pData = {
    system: input.system,
    topics: input.topicIds,
    content: completion.content,
    microCrnIds: input.microCrnIds || [],
    errorPatterns,
    createdAt: now,
    updatedAt: now,
  };

  const docRef = await e1psRef.add(e1pData);

  // Update topic checklists
  for (const topicId of input.topicIds) {
    await topicsRef.doc(topicId).update({
      'checklist.e1p': {
        done: true,
        completedAt: now,
        docId: docRef.id,
      },
      updatedAt: now,
    });
  }

  res.json({
    success: true,
    data: {
      id: docRef.id,
      ...e1pData,
      tokenCount: completion.tokenCount,
      llmProvider: completion.provider,
    },
  });
}));

// PATCH /api/e1p/:id - Update E1P
router.patch('/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  const { content } = req.body;
  
  const e1pRef = getUserSubcollection(userId, 'e1ps').doc(id);
  const doc = await e1pRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('E1P not found');
  }

  await e1pRef.update({
    content,
    updatedAt: Timestamp.now(),
  });

  const updated = await e1pRef.get();
  res.json({ success: true, data: { id: updated.id, ...updated.data() } });
}));

// DELETE /api/e1p/:id - Delete E1P
router.delete('/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const e1pRef = getUserSubcollection(userId, 'e1ps').doc(id);
  const doc = await e1pRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('E1P not found');
  }

  await e1pRef.delete();
  
  res.json({ success: true, message: 'E1P deleted' });
}));

export default router;
