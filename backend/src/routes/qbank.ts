import { Router } from 'express';
import { asyncHandler, NotFoundError, BadRequestError } from '../middleware/errorHandler';
import { getUserSubcollection, Timestamp, FieldValue, getFirestore } from '../config/firebase-admin';
import { createSessionSchema, sessionQuerySchema } from '../validators/schemas';

const router = Router();

// GET /api/qbank - List sessions (alias for /sessions for frontend compatibility)
router.get('/', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  console.log(`[QBank] Fetching sessions for user: ${userId}`);

  const sessionsRef = getUserSubcollection(userId, 'qbankSessions');

  let snapshot;
  try {
    snapshot = await sessionsRef.orderBy('createdAt', 'desc').limit(100).get();
  } catch (indexError: any) {
    console.warn('[QBank] Index error, falling back to unordered query:', indexError.message);
    snapshot = await sessionsRef.limit(100).get();
  }

  console.log(`[QBank] Found ${snapshot.docs.length} sessions`);

  const sessions = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  }));

  const totalQs = sessions.reduce((sum, s) => sum + (s.questionCount || 0), 0);
  const totalCorrect = sessions.reduce((sum, s) => sum + (s.correctCount || 0), 0);
  const avgAccuracy = totalQs > 0 ? (totalCorrect / totalQs) * 100 : 0;
  const totalTime = sessions.reduce((sum, s) => sum + (s.timeSpent || 0), 0);

  res.json({
    success: true,
    data: {
      sessions,
      // Include both 'stats' and 'aggregates' for compatibility with different frontend pages
      stats: {
        totalQs,
        totalCorrect,
        avgAccuracy: Math.round(avgAccuracy * 10) / 10,
      },
      aggregates: {
        totalQs,
        avgAccuracy: Math.round(avgAccuracy * 10) / 10,
        totalTime,
      },
    },
  });
}));

// GET /api/qbank/sessions - List sessions with optional filters
router.get('/sessions', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const query = sessionQuerySchema.parse(req.query);
  
  const sessionsRef = getUserSubcollection(userId, 'qbankSessions');
  let queryRef = sessionsRef.orderBy('createdAt', 'desc');

  // Apply filters
  if (query.topicId) {
    queryRef = sessionsRef
      .where('topicId', '==', query.topicId)
      .orderBy('createdAt', 'desc');
  }

  if (query.startDate) {
    const startTimestamp = Timestamp.fromDate(new Date(query.startDate));
    queryRef = queryRef.where('createdAt', '>=', startTimestamp);
  }

  if (query.endDate) {
    const endDate = new Date(query.endDate);
    endDate.setHours(23, 59, 59, 999);
    const endTimestamp = Timestamp.fromDate(endDate);
    queryRef = queryRef.where('createdAt', '<=', endTimestamp);
  }

  queryRef = queryRef.limit(query.limit);
  
  const snapshot = await queryRef.get();
  const sessions = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  }));

  // Calculate aggregates
  const totalQs = sessions.reduce((sum, s) => sum + (s.questionCount || 0), 0);
  const totalCorrect = sessions.reduce((sum, s) => sum + (s.correctCount || 0), 0);
  const avgAccuracy = totalQs > 0 ? (totalCorrect / totalQs) * 100 : 0;
  const totalTime = sessions.reduce((sum, s) => sum + (s.timeSpent || 0), 0);

  res.json({
    success: true,
    data: {
      sessions,
      aggregates: {
        totalQs,
        avgAccuracy: Math.round(avgAccuracy * 10) / 10,
        totalTime,
      },
    },
  });
}));

// GET /api/qbank/sessions/:id - Get single session
router.get('/sessions/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  
  const sessionRef = getUserSubcollection(userId, 'qbankSessions').doc(id);
  const doc = await sessionRef.get();
  
  if (!doc.exists) {
    throw NotFoundError('Session not found');
  }

  res.json({ success: true, data: { id: doc.id, ...doc.data() } });
}));

// POST /api/qbank/sessions - Log a new session
router.post('/sessions', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const input = createSessionSchema.parse(req.body);
  
  // Get topic name for denormalization
  const topicRef = getUserSubcollection(userId, 'topics').doc(input.topicId);
  const topicDoc = await topicRef.get();
  
  if (!topicDoc.exists) {
    throw BadRequestError('Topic not found');
  }

  const topicName = topicDoc.data()!.name;
  
  // Calculate derived values
  const accuracy = (input.correctCount / input.questionCount) * 100;
  const avgTimePerQ = input.timeSpent / input.questionCount;
  const sessionDate = new Date().toISOString().split('T')[0];
  
  const sessionsRef = getUserSubcollection(userId, 'qbankSessions');
  const now = Timestamp.now();
  
  const sessionData = {
    ...input,
    topicName,
    accuracy: Math.round(accuracy * 10) / 10,
    avgTimePerQ: Math.round(avgTimePerQ * 10) / 10,
    sessionDate,
    createdAt: now,
  };

  const docRef = await sessionsRef.add(sessionData);

  // Update topic stats
  const topicData = topicDoc.data()!;
  const currentStats = topicData.stats || {
    totalQs: 0,
    accuracy: 0,
    avgTimePerQ: 0,
    conceptGaps: 0,
    executionErrors: 0,
  };

  // Recalculate topic stats
  const newTotalQs = currentStats.totalQs + input.questionCount;
  const totalCorrect = (currentStats.accuracy / 100 * currentStats.totalQs) + input.correctCount;
  const newAccuracy = (totalCorrect / newTotalQs) * 100;
  const totalTime = (currentStats.avgTimePerQ * currentStats.totalQs) + input.timeSpent;
  const newAvgTime = totalTime / newTotalQs;

  await topicRef.update({
    stats: {
      totalQs: newTotalQs,
      accuracy: Math.round(newAccuracy * 10) / 10,
      avgTimePerQ: Math.round(newAvgTime * 10) / 10,
      conceptGaps: currentStats.conceptGaps + input.errorTypes.conceptGap,
      executionErrors: currentStats.executionErrors + input.errorTypes.executionError,
    },
    updatedAt: now,
    // Update checklist if this is a timed session
    ...(input.sessionType === 'timed' ? {
      'checklist.timedQs': {
        done: true,
        completedAt: now,
        sessionId: docRef.id,
      },
      'closureRequirements.timedQsDone': true,
    } : {}),
  });

  // Update user stats
  const userRef = getFirestore().collection('users').doc(userId);
  const userDoc = await userRef.get();
  
  if (userDoc.exists) {
    const userData = userDoc.data()!;
    const userStats = userData.stats || {
      totalQs: 0,
      totalSessions: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastActiveDate: null,
    };

    const today = new Date().toISOString().split('T')[0];
    const lastActive = userStats.lastActiveDate;
    
    // Calculate streak
    let newStreak = userStats.currentStreak;
    if (lastActive !== today) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().split('T')[0];
      
      if (lastActive === yesterdayStr) {
        newStreak = userStats.currentStreak + 1;
      } else {
        newStreak = 1;
      }
    }

    await userRef.update({
      'stats.totalQs': FieldValue.increment(input.questionCount),
      'stats.totalSessions': FieldValue.increment(1),
      'stats.currentStreak': newStreak,
      'stats.longestStreak': Math.max(userStats.longestStreak, newStreak),
      'stats.lastActiveDate': today,
    });
  }

  res.status(201).json({
    success: true,
    data: { id: docRef.id, ...sessionData },
  });
}));

// GET /api/qbank/today - Get today's stats
router.get('/today', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const today = new Date().toISOString().split('T')[0];
  
  const sessionsRef = getUserSubcollection(userId, 'qbankSessions');
  const snapshot = await sessionsRef
    .where('sessionDate', '==', today)
    .get();
  
  const sessions = snapshot.docs.map(doc => doc.data());
  
  const totalQs = sessions.reduce((sum, s) => sum + (s.questionCount || 0), 0);
  const totalCorrect = sessions.reduce((sum, s) => sum + (s.correctCount || 0), 0);
  const accuracy = totalQs > 0 ? (totalCorrect / totalQs) * 100 : 0;

  res.json({
    success: true,
    data: {
      date: today,
      sessionCount: sessions.length,
      totalQs,
      accuracy: Math.round(accuracy * 10) / 10,
    },
  });
}));

export default router;
