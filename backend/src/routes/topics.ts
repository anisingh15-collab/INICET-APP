import { Router } from 'express';
import { asyncHandler, NotFoundError, BadRequestError } from '../middleware/errorHandler';
import { getUserSubcollection, Timestamp, FieldValue } from '../config/firebase-admin';
import { createTopicSchema, updateTopicSchema, updateChecklistSchema } from '../validators/schemas';

const router = Router();

// Default checklist state
const defaultChecklist = {
  notesPass: { done: false, completedAt: null },
  timedQs: { done: false, completedAt: null, sessionId: null },
  mistakeList: { done: false, completedAt: null, count: 0 },
  ankiExport: { done: false, completedAt: null, exportId: null },
  microCrn: { done: false, completedAt: null, docId: null },
  e1p: { done: false, completedAt: null, docId: null },
  miniTest: { done: false, completedAt: null, testId: null },
};

const defaultClosureRequirements = {
  timedQsDone: false,
  mistakesCaptured: false,
  ankiGenerated: false,
  microCrnGenerated: false,
  miniTestPassed: false,
};

const defaultReviewSchedule = {
  r2Day: null,
  r7Day: null,
  lastReviewed: null,
};

const defaultStats = {
  totalQs: 0,
  accuracy: 0,
  avgTimePerQ: 0,
  conceptGaps: 0,
  executionErrors: 0,
};

// GET /api/topics - List all topics with stats
router.get('/', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  console.log(`[Topics] Fetching topics for user: ${userId}`);

  const topicsRef = getUserSubcollection(userId, 'topics');

  let snapshot;
  try {
    snapshot = await topicsRef.orderBy('updatedAt', 'desc').get();
  } catch (indexError: any) {
    // If index error, fall back to unordered query and sort in memory
    console.warn('[Topics] Index error, falling back to unordered query:', indexError.message);
    snapshot = await topicsRef.get();
  }

  console.log(`[Topics] Found ${snapshot.docs.length} topics`);
  
  const topics = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  }));

  // Calculate aggregate stats
  const stats = {
    total: topics.length,
    closed: topics.filter(t => t.status === 'closed').length,
    inProgress: topics.filter(t => t.status === 'in-progress').length,
    openLoops: topics.filter(t => {
      const cr = t.closureRequirements || defaultClosureRequirements;
      return t.status !== 'closed' && (
        !cr.timedQsDone || !cr.mistakesCaptured || 
        !cr.ankiGenerated || !cr.microCrnGenerated
      );
    }).length,
  };

  res.json({ success: true, data: { topics, stats } });
}));

// GET /api/topics/:id - Get single topic
router.get('/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const topicRef = getUserSubcollection(userId, 'topics').doc(id);
  const doc = await topicRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Topic not found');
  }

  res.json({ success: true, data: { id: doc.id, ...doc.data() } });
}));

// POST /api/topics - Create new topic
router.post('/', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const input = createTopicSchema.parse(req.body);
  
  const topicsRef = getUserSubcollection(userId, 'topics');
  
  const now = Timestamp.now();
  const topicData = {
    ...input,
    status: 'backlog',
    dueDate: input.dueDate ? Timestamp.fromDate(new Date(input.dueDate)) : null,
    checklist: defaultChecklist,
    closureRequirements: defaultClosureRequirements,
    reviewSchedule: defaultReviewSchedule,
    stats: defaultStats,
    createdAt: now,
    updatedAt: now,
    closedAt: null,
  };

  const docRef = await topicsRef.add(topicData);
  
  res.status(201).json({
    success: true,
    data: { id: docRef.id, ...topicData },
  });
}));

// PATCH /api/topics/:id - Update topic
router.patch('/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  const input = updateTopicSchema.parse(req.body);
  
  const topicRef = getUserSubcollection(userId, 'topics').doc(id);
  const doc = await topicRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Topic not found');
  }

  const updateData: Record<string, any> = {
    ...input,
    updatedAt: Timestamp.now(),
  };

  // Handle date conversion
  if (input.dueDate !== undefined) {
    updateData.dueDate = input.dueDate 
      ? Timestamp.fromDate(new Date(input.dueDate)) 
      : null;
  }

  // Handle status change to closed
  if (input.status === 'closed') {
    updateData.closedAt = Timestamp.now();
  }

  await topicRef.update(updateData);
  
  const updated = await topicRef.get();
  res.json({ success: true, data: { id: updated.id, ...updated.data() } });
}));

// PATCH /api/topics/:id/checklist - Update checklist item
router.patch('/:id/checklist', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  const input = updateChecklistSchema.parse(req.body);
  
  const topicRef = getUserSubcollection(userId, 'topics').doc(id);
  const doc = await topicRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Topic not found');
  }

  const currentData = doc.data()!;
  const checklist = currentData.checklist || defaultChecklist;
  const closureRequirements = currentData.closureRequirements || defaultClosureRequirements;

  // Update checklist item
  const now = Timestamp.now();
  checklist[input.item] = {
    ...checklist[input.item],
    done: input.done,
    completedAt: input.done ? now : null,
  };

  // Add linked ID if provided
  if (input.linkedId) {
    if (input.item === 'timedQs') {
      checklist[input.item].sessionId = input.linkedId;
    } else if (input.item === 'ankiExport') {
      checklist[input.item].exportId = input.linkedId;
    } else if (input.item === 'microCrn' || input.item === 'e1p') {
      checklist[input.item].docId = input.linkedId;
    } else if (input.item === 'miniTest') {
      checklist[input.item].testId = input.linkedId;
    }
  }

  // Add count for mistake list
  if (input.item === 'mistakeList' && input.count !== undefined) {
    checklist[input.item].count = input.count;
  }

  // Update closure requirements based on checklist
  const newClosureRequirements = {
    timedQsDone: checklist.timedQs.done,
    mistakesCaptured: checklist.mistakeList.done,
    ankiGenerated: checklist.ankiExport.done,
    microCrnGenerated: checklist.microCrn.done,
    miniTestPassed: checklist.miniTest.done,
  };

  // Check if topic can be closed
  const canClose = Object.values(newClosureRequirements).every(Boolean);

  await topicRef.update({
    checklist,
    closureRequirements: newClosureRequirements,
    updatedAt: now,
  });

  res.json({
    success: true,
    data: {
      closureStatus: newClosureRequirements,
      canClose,
    },
  });
}));

// DELETE /api/topics/:id - Delete topic
router.delete('/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const topicRef = getUserSubcollection(userId, 'topics').doc(id);
  const doc = await topicRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Topic not found');
  }

  await topicRef.delete();
  
  res.json({ success: true, message: 'Topic deleted' });
}));

export default router;
