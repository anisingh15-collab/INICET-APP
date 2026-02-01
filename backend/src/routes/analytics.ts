import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler';
import { getUserSubcollection, getFirestore, Timestamp } from '../config/firebase-admin';

const router = Router();

// GET /api/analytics/dashboard - Get dashboard analytics
router.get('/dashboard', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  
  const sessionsRef = getUserSubcollection(userId, 'qbankSessions');
  const topicsRef = getUserSubcollection(userId, 'topics');
  const userRef = getFirestore().collection('users').doc(userId);

  // Get user stats
  const userDoc = await userRef.get();
  const userStats = userDoc.exists ? userDoc.data()!.stats : {
    currentStreak: 0,
    longestStreak: 0,
  };

  // Get sessions for the last 30 days
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const thirtyDaysTimestamp = Timestamp.fromDate(thirtyDaysAgo);

  const sessionsSnapshot = await sessionsRef
    .where('createdAt', '>=', thirtyDaysTimestamp)
    .orderBy('createdAt', 'desc')
    .get();

  const sessions = sessionsSnapshot.docs.map(doc => doc.data());

  // Calculate daily Qs
  const dailyQsMap = new Map<string, { count: number; correct: number }>();
  for (const session of sessions) {
    const date = session.sessionDate;
    const current = dailyQsMap.get(date) || { count: 0, correct: 0 };
    dailyQsMap.set(date, {
      count: current.count + session.questionCount,
      correct: current.correct + session.correctCount,
    });
  }

  const dailyQs = Array.from(dailyQsMap.entries())
    .map(([date, data]) => ({
      date,
      count: data.count,
      accuracy: data.count > 0 ? Math.round((data.correct / data.count) * 1000) / 10 : 0,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Calculate rolling accuracy
  const calculateRollingAccuracy = (days: number) => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffStr = cutoff.toISOString().split('T')[0];
    
    const filtered = sessions.filter(s => s.sessionDate >= cutoffStr);
    const totalQs = filtered.reduce((sum, s) => sum + s.questionCount, 0);
    const totalCorrect = filtered.reduce((sum, s) => sum + s.correctCount, 0);
    
    return totalQs > 0 ? Math.round((totalCorrect / totalQs) * 1000) / 10 : 0;
  };

  const rollingAccuracy = {
    '7day': calculateRollingAccuracy(7),
    '30day': calculateRollingAccuracy(30),
    allTime: sessions.length > 0 
      ? Math.round(
          (sessions.reduce((sum, s) => sum + s.correctCount, 0) / 
           sessions.reduce((sum, s) => sum + s.questionCount, 0)) * 1000
        ) / 10
      : 0,
  };

  // Get all topics for weak topics analysis
  const topicsSnapshot = await topicsRef.get();
  const topics = topicsSnapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  }));

  // Calculate weakest topics (by accuracy with minimum 10 questions)
  const topicStats = new Map<string, { name: string; totalQs: number; correct: number }>();
  
  for (const session of sessions) {
    const current = topicStats.get(session.topicId) || {
      name: session.topicName,
      totalQs: 0,
      correct: 0,
    };
    topicStats.set(session.topicId, {
      name: session.topicName,
      totalQs: current.totalQs + session.questionCount,
      correct: current.correct + session.correctCount,
    });
  }

  const weakestTopics = Array.from(topicStats.entries())
    .filter(([_, data]) => data.totalQs >= 10)
    .map(([topicId, data]) => ({
      topicId,
      name: data.name,
      accuracy: Math.round((data.correct / data.totalQs) * 1000) / 10,
      qCount: data.totalQs,
    }))
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, 10);

  // Calculate error distribution
  const errorDistribution = {
    conceptGap: 0,
    executionError: 0,
    careless: 0,
    timing: 0,
    trapFell: 0,
  };

  for (const session of sessions) {
    const errors = session.errorTypes || {};
    errorDistribution.conceptGap += errors.conceptGap || 0;
    errorDistribution.executionError += errors.executionError || 0;
    errorDistribution.careless += errors.careless || 0;
    errorDistribution.timing += errors.timing || 0;
    errorDistribution.trapFell += errors.trapFell || 0;
  }

  // Calculate open loops (topics missing closure requirements)
  const openLoops = topics
    .filter(t => t.status !== 'closed')
    .map(t => {
      const cr = t.closureRequirements || {};
      const missing: string[] = [];
      
      if (!cr.timedQsDone) missing.push('Timed Qs');
      if (!cr.mistakesCaptured) missing.push('Mistake List');
      if (!cr.ankiGenerated) missing.push('Anki Export');
      if (!cr.microCrnGenerated) missing.push('Micro-CRN');
      if (!cr.miniTestPassed) missing.push('Mini Test');
      
      return {
        topicId: t.id,
        name: t.name,
        missing,
      };
    })
    .filter(t => t.missing.length > 0)
    .slice(0, 10);

  res.json({
    success: true,
    data: {
      dailyQs,
      rollingAccuracy,
      weakestTopics,
      errorDistribution,
      streaks: {
        current: userStats.currentStreak || 0,
        longest: userStats.longestStreak || 0,
      },
      openLoops,
    },
  });
}));

// GET /api/analytics/topic/:topicId - Get topic-specific analytics
router.get('/topic/:topicId', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { topicId } = req.params;
  
  const sessionsRef = getUserSubcollection(userId, 'qbankSessions');
  
  const snapshot = await sessionsRef
    .where('topicId', '==', topicId)
    .orderBy('createdAt', 'desc')
    .get();

  const sessions = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  }));

  // Calculate accuracy trend
  const accuracyTrend = sessions
    .map(s => ({
      date: s.sessionDate,
      accuracy: s.accuracy,
    }))
    .reverse(); // Chronological order

  // Calculate error breakdown
  const errorBreakdown = {
    conceptGap: 0,
    executionError: 0,
    careless: 0,
    timing: 0,
    trapFell: 0,
  };

  for (const session of sessions) {
    const errors = session.errorTypes || {};
    errorBreakdown.conceptGap += errors.conceptGap || 0;
    errorBreakdown.executionError += errors.executionError || 0;
    errorBreakdown.careless += errors.careless || 0;
    errorBreakdown.timing += errors.timing || 0;
    errorBreakdown.trapFell += errors.trapFell || 0;
  }

  // Calculate time analysis
  const avgPerQ = sessions.length > 0
    ? sessions.reduce((sum, s) => sum + (s.avgTimePerQ || 0), 0) / sessions.length
    : 0;

  // Determine trend (compare first half to second half)
  let trend: 'improving' | 'stable' | 'declining' = 'stable';
  if (sessions.length >= 4) {
    const mid = Math.floor(sessions.length / 2);
    const firstHalf = sessions.slice(mid);
    const secondHalf = sessions.slice(0, mid);
    
    const firstAvg = firstHalf.reduce((sum, s) => sum + s.avgTimePerQ, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, s) => sum + s.avgTimePerQ, 0) / secondHalf.length;
    
    if (secondAvg < firstAvg * 0.9) {
      trend = 'improving';
    } else if (secondAvg > firstAvg * 1.1) {
      trend = 'declining';
    }
  }

  res.json({
    success: true,
    data: {
      sessions,
      accuracyTrend,
      errorBreakdown,
      timeAnalysis: {
        avgPerQ: Math.round(avgPerQ * 10) / 10,
        trend,
      },
    },
  });
}));

// GET /api/analytics/weekly - Get weekly summary
router.get('/weekly', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  
  const sessionsRef = getUserSubcollection(userId, 'qbankSessions');
  
  // Get sessions for this week
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  weekStart.setHours(0, 0, 0, 0);
  
  const snapshot = await sessionsRef
    .where('createdAt', '>=', Timestamp.fromDate(weekStart))
    .get();

  const sessions = snapshot.docs.map(doc => doc.data());

  // Calculate by day of week
  const byDay: Record<string, { qs: number; correct: number }> = {
    Sun: { qs: 0, correct: 0 },
    Mon: { qs: 0, correct: 0 },
    Tue: { qs: 0, correct: 0 },
    Wed: { qs: 0, correct: 0 },
    Thu: { qs: 0, correct: 0 },
    Fri: { qs: 0, correct: 0 },
    Sat: { qs: 0, correct: 0 },
  };

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  for (const session of sessions) {
    const date = new Date(session.sessionDate);
    const dayName = dayNames[date.getDay()];
    byDay[dayName].qs += session.questionCount;
    byDay[dayName].correct += session.correctCount;
  }

  const weeklyStats = Object.entries(byDay).map(([day, data]) => ({
    day,
    qs: data.qs,
    accuracy: data.qs > 0 ? Math.round((data.correct / data.qs) * 1000) / 10 : 0,
  }));

  const totalQs = sessions.reduce((sum, s) => sum + s.questionCount, 0);
  const totalCorrect = sessions.reduce((sum, s) => sum + s.correctCount, 0);

  res.json({
    success: true,
    data: {
      weeklyStats,
      summary: {
        totalQs,
        avgAccuracy: totalQs > 0 ? Math.round((totalCorrect / totalQs) * 1000) / 10 : 0,
        sessionCount: sessions.length,
      },
    },
  });
}));

export default router;
