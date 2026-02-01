import { Router } from 'express';
import { asyncHandler, NotFoundError, BadRequestError } from '../middleware/errorHandler';
import { getUserSubcollection, Timestamp } from '../config/firebase-admin';
import { generateMicroCrnSchema } from '../validators/schemas';
import { getProvider } from '../llm/provider';
import { MICRO_CRN_SYSTEM_PROMPT, buildMicroCrnPrompt } from '../llm/prompts/micro-crn';
import { llmRateLimiter } from '../middleware/rateLimit';

const router = Router();

// GET /api/micro-crn - List all Micro-CRNs
router.get('/', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { topicId } = req.query;
  
  const crnsRef = getUserSubcollection(userId, 'microCrns');
  let query = crnsRef.orderBy('createdAt', 'desc');
  
  if (topicId) {
    query = crnsRef
      .where('topicId', '==', topicId)
      .orderBy('createdAt', 'desc');
  }
  
  const snapshot = await query.limit(50).get();
  const crns = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  }));

  res.json({ success: true, data: crns });
}));

// GET /api/micro-crn/:id - Get single Micro-CRN
router.get('/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const crnRef = getUserSubcollection(userId, 'microCrns').doc(id);
  const doc = await crnRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Micro-CRN not found');
  }

  res.json({ success: true, data: { id: doc.id, ...doc.data() } });
}));

// POST /api/micro-crn/generate - Generate Micro-CRN
router.post('/generate', llmRateLimiter, asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const input = generateMicroCrnSchema.parse(req.body);
  
  // Get topic details
  const topicRef = getUserSubcollection(userId, 'topics').doc(input.topicId);
  const topicDoc = await topicRef.get();
  
  if (!topicDoc.exists) {
    throw BadRequestError('Topic not found');
  }

  const topicData = topicDoc.data()!;
  
  // Gather source content
  let content = input.sourceContent || '';
  
  // If source is mistakes and sessionIds provided, gather from sessions
  if (input.sourceType === 'mistakes' && input.sessionIds?.length) {
    const sessionsRef = getUserSubcollection(userId, 'qbankSessions');
    const mistakes: string[] = [];
    
    for (const sessionId of input.sessionIds) {
      const sessionDoc = await sessionsRef.doc(sessionId).get();
      if (sessionDoc.exists) {
        const sessionData = sessionDoc.data()!;
        if (sessionData.wrongNotes) {
          mistakes.push(...sessionData.wrongNotes);
        }
        if (sessionData.guessedNotes) {
          mistakes.push(...sessionData.guessedNotes);
        }
      }
    }
    
    content = mistakes.join('\n');
  }

  if (!content.trim()) {
    throw BadRequestError('No content provided for Micro-CRN generation');
  }

  // Build prompt
  const userPrompt = buildMicroCrnPrompt({
    topic: topicData.name,
    subject: topicData.subject,
    system: topicData.system,
    sourceType: input.sourceType,
    content,
  });

  // Call LLM
  const provider = getProvider();
  const completion = await provider.generateCompletion({
    systemPrompt: MICRO_CRN_SYSTEM_PROMPT,
    userPrompt,
    maxTokens: 2048,
    temperature: 0.3,
  });

  // Parse JSON response
  let parsedContent;
  try {
    // Extract JSON from response (handle markdown code blocks)
    let jsonStr = completion.content
      .replace(/```json\n?/g, '')
      .replace(/```\n?/g, '')
      .trim();
    
    parsedContent = JSON.parse(jsonStr);
  } catch (e) {
    throw BadRequestError('Failed to parse LLM response as JSON');
  }

  // Generate markdown version
  const markdown = generateMarkdown(topicData.name, parsedContent);

  // Save to database
  const crnsRef = getUserSubcollection(userId, 'microCrns');
  const now = Timestamp.now();
  
  const crnData = {
    topicId: input.topicId,
    topicName: topicData.name,
    content: parsedContent,
    markdown,
    generatedFrom: input.sourceType,
    sourceSessionIds: input.sessionIds || [],
    createdAt: now,
    updatedAt: now,
  };

  const docRef = await crnsRef.add(crnData);

  // Update topic checklist
  await topicRef.update({
    'checklist.microCrn': {
      done: true,
      completedAt: now,
      docId: docRef.id,
    },
    'closureRequirements.microCrnGenerated': true,
    updatedAt: now,
  });

  res.json({
    success: true,
    data: {
      id: docRef.id,
      ...crnData,
      tokenCount: completion.tokenCount,
      llmProvider: completion.provider,
    },
  });
}));

// Helper to generate markdown from structured content
function generateMarkdown(topicName: string, content: any): string {
  let md = `# Micro-CRN: ${topicName}\n\n`;
  
  md += `## 🎯 Rank Deciders\n`;
  for (const item of content.rankDeciders || []) {
    md += `- ${item}\n`;
  }
  md += '\n';
  
  md += `## ⚔️ Confuser Pairs\n`;
  for (const pair of content.confuserPairs || []) {
    md += `### ${pair.item1} vs ${pair.item2}\n`;
    md += `**Discriminator:** ${pair.discriminator}\n\n`;
  }
  
  md += `## ⚠️ Exam Traps\n`;
  for (const trap of content.traps || []) {
    md += `- ${trap}\n`;
  }
  md += '\n';
  
  md += `## 🔢 Must-Recall Cutoffs\n`;
  for (const cutoff of content.mustRecallCutoffs || []) {
    md += `- ${cutoff}\n`;
  }
  
  return md;
}

// PATCH /api/micro-crn/:id - Update Micro-CRN
router.patch('/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  const { content, markdown } = req.body;
  
  const crnRef = getUserSubcollection(userId, 'microCrns').doc(id);
  const doc = await crnRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Micro-CRN not found');
  }

  await crnRef.update({
    content: content || doc.data()!.content,
    markdown: markdown || doc.data()!.markdown,
    updatedAt: Timestamp.now(),
  });

  const updated = await crnRef.get();
  res.json({ success: true, data: { id: updated.id, ...updated.data() } });
}));

// DELETE /api/micro-crn/:id - Delete Micro-CRN
router.delete('/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const crnRef = getUserSubcollection(userId, 'microCrns').doc(id);
  const doc = await crnRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Micro-CRN not found');
  }

  await crnRef.delete();
  
  res.json({ success: true, message: 'Micro-CRN deleted' });
}));

export default router;
