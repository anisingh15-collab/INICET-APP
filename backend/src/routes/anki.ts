import { Router } from 'express';
import { asyncHandler, NotFoundError, BadRequestError } from '../middleware/errorHandler';
import { getUserSubcollection, Timestamp } from '../config/firebase-admin';
import { generateAnkiSchema, validateAnkiSchema } from '../validators/schemas';
import { validateAnkiCSV, formatValidationResult } from '../validators/ankiValidator';
import { getProvider } from '../llm/provider';
import { ANKI_SYSTEM_PROMPT, buildAnkiPrompt } from '../llm/prompts/anki-cards';
import { llmRateLimiter } from '../middleware/rateLimit';

const router = Router();

// GET /api/anki/exports - List all exports
router.get('/exports', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { topicId } = req.query;
  
  const exportsRef = getUserSubcollection(userId, 'ankiExports');
  let query = exportsRef.orderBy('createdAt', 'desc');
  
  if (topicId) {
    query = exportsRef
      .where('topicId', '==', topicId)
      .orderBy('createdAt', 'desc');
  }
  
  const snapshot = await query.limit(50).get();
  const exports = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  }));

  res.json({ success: true, data: exports });
}));

// GET /api/anki/exports/:id - Get single export
router.get('/exports/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const exportRef = getUserSubcollection(userId, 'ankiExports').doc(id);
  const doc = await exportRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Export not found');
  }

  res.json({ success: true, data: { id: doc.id, ...doc.data() } });
}));

// POST /api/anki/generate - Generate Anki cards from content
router.post('/generate', llmRateLimiter, asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const input = generateAnkiSchema.parse(req.body);
  
  // Get topic details
  const topicRef = getUserSubcollection(userId, 'topics').doc(input.topicId);
  const topicDoc = await topicRef.get();
  
  if (!topicDoc.exists) {
    throw BadRequestError('Topic not found');
  }

  const topicData = topicDoc.data()!;
  
  // Build prompt
  const userPrompt = buildAnkiPrompt({
    topic: topicData.name,
    subject: topicData.subject,
    system: topicData.system,
    sourceType: input.sourceType,
    content: input.sourceText,
  });

  // Call LLM
  const provider = getProvider();
  const completion = await provider.generateCompletion({
    systemPrompt: ANKI_SYSTEM_PROMPT,
    userPrompt,
    maxTokens: 4096,
    temperature: 0.3,
  });

  // Extract CSV content (remove any markdown code blocks if present)
  let csvContent = completion.content
    .replace(/```csv\n?/g, '')
    .replace(/```\n?/g, '')
    .trim();

  // Validate the generated CSV
  const validationResult = validateAnkiCSV(csvContent);
  
  // Parse cards for preview
  const preview = validationResult.parsedCards.map(card => ({
    front: card.front,
    back: card.back,
    extra: card.extra,
    tags: card.tags,
  }));

  // Save export to database
  const exportsRef = getUserSubcollection(userId, 'ankiExports');
  const now = Timestamp.now();
  
  const exportData = {
    topicId: input.topicId,
    topicName: topicData.name,
    csvContent,
    cardCount: validationResult.cardCount,
    isValid: validationResult.isValid,
    validationErrors: validationResult.errors.map(e => e.error),
    sourceText: input.sourceText,
    sourceType: input.sourceType,
    createdAt: now,
    downloadCount: 0,
    lastDownloadedAt: null,
  };

  const docRef = await exportsRef.add(exportData);

  // Update topic checklist if valid
  if (validationResult.isValid) {
    await topicRef.update({
      'checklist.ankiExport': {
        done: true,
        completedAt: now,
        exportId: docRef.id,
      },
      'closureRequirements.ankiGenerated': true,
      updatedAt: now,
    });
  }

  res.json({
    success: true,
    data: {
      export: { id: docRef.id, ...exportData },
      preview,
      validationResult: formatValidationResult(validationResult),
      tokenCount: completion.tokenCount,
      llmProvider: completion.provider,
    },
  });
}));

// POST /api/anki/validate - Validate existing CSV
router.post('/validate', asyncHandler(async (req, res) => {
  const input = validateAnkiSchema.parse(req.body);

  const validationResult = validateAnkiCSV(input.csvContent);

  res.json({
    success: true,
    data: formatValidationResult(validationResult),
  });
}));

// POST /api/anki/refine - Refine existing cards based on user feedback
router.post('/refine', llmRateLimiter, asyncHandler(async (req, res) => {
  const { currentCards, userRequest, topic, subject, system } = req.body;

  if (!currentCards || !userRequest) {
    throw BadRequestError('currentCards and userRequest are required');
  }

  const refineSystemPrompt = `${ANKI_SYSTEM_PROMPT}

## REFINEMENT MODE
You are refining an existing set of Anki cards based on user feedback.
The user will provide their current cards and a request for changes.

When responding:
1. First acknowledge what the user wants in 1-2 sentences
2. Then output the COMPLETE refined card set as CSV (not just changed cards)
3. Wrap the CSV in \`\`\`csv code blocks

Remember: ALL clozes must be {{c1::...}} (single-reveal). No c2/c3/etc.`;

  const userPrompt = `TOPIC: ${topic || 'General'}
SUBJECT: ${subject || 'General'}
SYSTEM: ${system || 'General'}

CURRENT CARDS (CSV format):
${currentCards}

USER REQUEST:
${userRequest}

Please refine the cards according to the user's request. Output the COMPLETE refined card set.`;

  const provider = getProvider();
  const completion = await provider.generateCompletion({
    systemPrompt: refineSystemPrompt,
    userPrompt,
    maxTokens: 4096,
    temperature: 0.3,
  });

  res.json({
    success: true,
    data: {
      response: completion.content,
      tokenCount: completion.tokenCount,
    },
  });
}));

// GET /api/anki/exports/:id/download - Download CSV file
router.get('/exports/:id/download', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const exportRef = getUserSubcollection(userId, 'ankiExports').doc(id);
  const doc = await exportRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Export not found');
  }

  const data = doc.data()!;
  
  // Update download count
  await exportRef.update({
    downloadCount: (data.downloadCount || 0) + 1,
    lastDownloadedAt: Timestamp.now(),
  });

  // Send CSV file
  const filename = `anki_${data.topicName.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`;
  
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(data.csvContent);
}));

// DELETE /api/anki/exports/:id - Delete export
router.delete('/exports/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const exportRef = getUserSubcollection(userId, 'ankiExports').doc(id);
  const doc = await exportRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Export not found');
  }

  await exportRef.delete();
  
  res.json({ success: true, message: 'Export deleted' });
}));

export default router;
