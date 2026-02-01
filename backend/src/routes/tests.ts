import { Router } from 'express';
import { asyncHandler, NotFoundError, BadRequestError } from '../middleware/errorHandler';
import { getUserSubcollection, Timestamp } from '../config/firebase-admin';
import { createTestSchema, updatePatchTaskSchema } from '../validators/schemas';

const router = Router();

// GET /api/tests - List all tests
router.get('/', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { type, startDate, endDate } = req.query;
  
  const testsRef = getUserSubcollection(userId, 'tests');
  let query = testsRef.orderBy('testDate', 'desc');
  
  if (type) {
    query = testsRef
      .where('testType', '==', type)
      .orderBy('testDate', 'desc');
  }
  
  const snapshot = await query.limit(50).get();
  const tests = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  }));

  // Filter by date if provided
  let filtered = tests;
  if (startDate) {
    filtered = filtered.filter(t => t.testDate >= startDate);
  }
  if (endDate) {
    filtered = filtered.filter(t => t.testDate <= endDate);
  }

  res.json({ success: true, data: filtered });
}));

// GET /api/tests/:id - Get single test
router.get('/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const testRef = getUserSubcollection(userId, 'tests').doc(id);
  const doc = await testRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Test not found');
  }

  res.json({ success: true, data: { id: doc.id, ...doc.data() } });
}));

// POST /api/tests - Create new test entry
router.post('/', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const input = createTestSchema.parse(req.body);
  
  const testsRef = getUserSubcollection(userId, 'tests');
  const now = Timestamp.now();
  
  // Calculate derived values
  const incorrect = input.attempted - input.correct;
  const unattempted = input.totalQuestions - input.attempted;
  
  // Calculate subject scores if provided
  const subjectScores = (input.subjectScores || []).map(s => ({
    ...s,
    accuracy: s.total > 0 ? Math.round((s.correct / s.total) * 1000) / 10 : 0,
  }));

  // Identify weak areas (accuracy < 60%)
  const weakAreas = subjectScores
    .filter(s => s.accuracy < 60)
    .map(s => s.subject);

  // Generate patch tasks for weak areas
  const patchTasks = weakAreas.map(subject => ({
    topic: subject,
    action: 'review' as const,
    status: 'pending' as const,
  }));

  const testData = {
    ...input,
    incorrect,
    unattempted,
    subjectScores,
    weakAreas,
    patchTasks,
    linkedTopicId: input.linkedTopicId || null,
    createdAt: now,
  };

  const docRef = await testsRef.add(testData);

  // If this is a mini-test linked to a topic, update the topic
  if (input.testType === 'mini-test' && input.linkedTopicId) {
    const topicRef = getUserSubcollection(userId, 'topics').doc(input.linkedTopicId);
    const topicDoc = await topicRef.get();
    
    if (topicDoc.exists) {
      const passed = (input.correct / input.attempted) >= 0.7; // 70% pass threshold
      
      await topicRef.update({
        'checklist.miniTest': {
          done: passed,
          completedAt: passed ? now : null,
          testId: docRef.id,
        },
        'closureRequirements.miniTestPassed': passed,
        updatedAt: now,
      });
    }
  }

  res.status(201).json({
    success: true,
    data: { id: docRef.id, ...testData },
  });
}));

// PATCH /api/tests/:id/patch-tasks - Update patch task status
router.patch('/:id/patch-tasks', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  const input = updatePatchTaskSchema.parse(req.body);
  
  const testRef = getUserSubcollection(userId, 'tests').doc(id);
  const doc = await testRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Test not found');
  }

  const testData = doc.data()!;
  const patchTasks = testData.patchTasks || [];
  
  if (input.taskIndex >= patchTasks.length) {
    throw BadRequestError('Invalid task index');
  }

  patchTasks[input.taskIndex].status = input.status;
  
  await testRef.update({
    patchTasks,
  });

  res.json({ success: true, data: { id: doc.id, ...testData, patchTasks } });
}));

// POST /api/tests/:id/generate-patches - Auto-generate patch tasks
router.post('/:id/generate-patches', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const testRef = getUserSubcollection(userId, 'tests').doc(id);
  const doc = await testRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Test not found');
  }

  const testData = doc.data()!;
  const subjectScores = testData.subjectScores || [];
  
  // Generate more specific patch tasks based on performance
  const newPatchTasks = [];
  
  for (const subject of subjectScores) {
    if (subject.accuracy < 50) {
      // Very weak - needs full review and Anki
      newPatchTasks.push({
        topic: subject.subject,
        action: 'review' as const,
        status: 'pending' as const,
      });
      newPatchTasks.push({
        topic: subject.subject,
        action: 'anki-export' as const,
        status: 'pending' as const,
      });
    } else if (subject.accuracy < 60) {
      // Weak - needs redo questions
      newPatchTasks.push({
        topic: subject.subject,
        action: 'redo-qs' as const,
        status: 'pending' as const,
      });
    } else if (subject.accuracy < 70) {
      // Borderline - light review
      newPatchTasks.push({
        topic: subject.subject,
        action: 'review' as const,
        status: 'pending' as const,
      });
    }
  }

  await testRef.update({
    patchTasks: newPatchTasks,
    weakAreas: subjectScores
      .filter(s => s.accuracy < 60)
      .map(s => s.subject),
  });

  res.json({
    success: true,
    data: {
      patchTasks: newPatchTasks,
      message: `Generated ${newPatchTasks.length} patch tasks`,
    },
  });
}));

// GET /api/tests/stats/summary - Get test statistics summary
router.get('/stats/summary', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  
  const testsRef = getUserSubcollection(userId, 'tests');
  const snapshot = await testsRef
    .where('testType', '==', 'gt')
    .orderBy('testDate', 'desc')
    .limit(10)
    .get();

  const tests = snapshot.docs.map(doc => doc.data());

  if (tests.length === 0) {
    res.json({
      success: true,
      data: {
        gtCount: 0,
        averageScore: 0,
        trend: 'stable',
        lastTest: null,
      },
    });
    return;
  }

  // Calculate average score
  const avgScore = tests.reduce((sum, t) => {
    return sum + (t.correct / t.totalQuestions) * 100;
  }, 0) / tests.length;

  // Calculate trend
  let trend: 'improving' | 'stable' | 'declining' = 'stable';
  if (tests.length >= 3) {
    const recentAvg = (tests[0].correct / tests[0].totalQuestions + 
                       tests[1].correct / tests[1].totalQuestions) / 2;
    const olderAvg = (tests[tests.length - 1].correct / tests[tests.length - 1].totalQuestions +
                      tests[tests.length - 2].correct / tests[tests.length - 2].totalQuestions) / 2;
    
    if (recentAvg > olderAvg * 1.05) {
      trend = 'improving';
    } else if (recentAvg < olderAvg * 0.95) {
      trend = 'declining';
    }
  }

  res.json({
    success: true,
    data: {
      gtCount: tests.length,
      averageScore: Math.round(avgScore * 10) / 10,
      trend,
      lastTest: {
        date: tests[0].testDate,
        score: Math.round((tests[0].correct / tests[0].totalQuestions) * 1000) / 10,
        name: tests[0].testName,
      },
    },
  });
}));

// DELETE /api/tests/:id - Delete test
router.delete('/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const testRef = getUserSubcollection(userId, 'tests').doc(id);
  const doc = await testRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Test not found');
  }

  await testRef.delete();
  
  res.json({ success: true, message: 'Test deleted' });
}));

export default router;
