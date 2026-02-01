/**
 * Seed Data Script
 * Run with: npm run seed
 * 
 * Prerequisites:
 * - Firebase emulator running OR
 * - GOOGLE_APPLICATION_CREDENTIALS set
 */

import * as admin from 'firebase-admin';

// Initialize Firebase Admin
if (!admin.apps.length) {
  admin.initializeApp({
    projectId: process.env.FIREBASE_PROJECT_ID || 'inicet-prep-dev',
  });
}

const db = admin.firestore();

// Sample user ID (you'll need to create a user first via Auth)
const SAMPLE_USER_ID = 'demo-user-123';

async function seedData() {
  console.log('🌱 Starting seed...');

  // Create user document
  const userRef = db.collection('users').doc(SAMPLE_USER_ID);
  await userRef.set({
    uid: SAMPLE_USER_ID,
    email: 'demo@inicet.app',
    displayName: 'Demo User',
    createdAt: admin.firestore.Timestamp.now(),
    settings: {
      llmProvider: 'anthropic',
      dailyGoal: 50,
      weekPattern: {
        mon: 'build',
        tue: 'maintenance',
        wed: 'maintenance',
        thu: 'build',
        fri: 'build',
        sat: 'half',
        sun: 'test',
      },
    },
    stats: {
      totalQs: 0,
      totalSessions: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastActiveDate: null,
    },
  });
  console.log('✅ User document created');

  // Create sample topics
  const topics = [
    {
      name: 'Neoplasia',
      subject: 'Pathology',
      system: 'General',
      tags: ['high-yield', 'repeat-offender'],
      priority: 'critical',
      status: 'in-progress',
    },
    {
      name: 'Hemodynamics',
      subject: 'Pathology',
      system: 'CVS',
      tags: ['high-yield'],
      priority: 'high',
      status: 'backlog',
    },
    {
      name: 'ACL Injuries',
      subject: 'Orthopedics',
      system: 'Musculoskeletal',
      tags: ['clinical'],
      priority: 'medium',
      status: 'in-progress',
    },
    {
      name: 'Brachial Plexus',
      subject: 'Anatomy',
      system: 'Nervous',
      tags: ['confuser', 'high-yield'],
      priority: 'high',
      status: 'backlog',
    },
    {
      name: 'Antihypertensives',
      subject: 'Pharmacology',
      system: 'CVS',
      tags: ['drug-list'],
      priority: 'high',
      status: 'review',
    },
  ];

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

  const topicRefs: string[] = [];

  for (const topic of topics) {
    const now = admin.firestore.Timestamp.now();
    const ref = await userRef.collection('topics').add({
      ...topic,
      dueDate: null,
      checklist: defaultChecklist,
      closureRequirements: defaultClosureRequirements,
      reviewSchedule: {
        r2Day: null,
        r7Day: null,
        lastReviewed: null,
      },
      stats: {
        totalQs: Math.floor(Math.random() * 100) + 20,
        accuracy: Math.floor(Math.random() * 40) + 50,
        avgTimePerQ: Math.floor(Math.random() * 30) + 40,
        conceptGaps: Math.floor(Math.random() * 20),
        executionErrors: Math.floor(Math.random() * 15),
      },
      createdAt: now,
      updatedAt: now,
      closedAt: null,
    });
    topicRefs.push(ref.id);
    console.log(`✅ Topic created: ${topic.name}`);
  }

  // Create sample QBank sessions
  const sessions = [
    {
      topicId: topicRefs[0],
      topicName: 'Neoplasia',
      questionCount: 30,
      correctCount: 22,
      accuracy: 73.3,
      timeSpent: 2700,
      avgTimePerQ: 90,
      sessionType: 'timed',
      source: 'Marrow',
      errorTypes: { conceptGap: 4, executionError: 2, careless: 1, timing: 1, trapFell: 0 },
      wrongNotes: ['Confused Li-Fraumeni with MEN', 'Forgot BCL-2 mechanism'],
      guessedNotes: ['p53 function - need to revise'],
    },
    {
      topicId: topicRefs[0],
      topicName: 'Neoplasia',
      questionCount: 25,
      correctCount: 18,
      accuracy: 72,
      timeSpent: 2250,
      avgTimePerQ: 90,
      sessionType: 'practice',
      source: 'PrepLadder',
      errorTypes: { conceptGap: 3, executionError: 3, careless: 1, timing: 0, trapFell: 0 },
      wrongNotes: [],
      guessedNotes: [],
    },
    {
      topicId: topicRefs[2],
      topicName: 'ACL Injuries',
      questionCount: 20,
      correctCount: 16,
      accuracy: 80,
      timeSpent: 1800,
      avgTimePerQ: 90,
      sessionType: 'timed',
      source: 'Custom',
      errorTypes: { conceptGap: 2, executionError: 1, careless: 1, timing: 0, trapFell: 0 },
      wrongNotes: ['Confused graft types'],
      guessedNotes: [],
    },
  ];

  for (const session of sessions) {
    const date = new Date();
    date.setDate(date.getDate() - Math.floor(Math.random() * 7));
    
    await userRef.collection('qbankSessions').add({
      ...session,
      sessionDate: date.toISOString().split('T')[0],
      createdAt: admin.firestore.Timestamp.fromDate(date),
    });
  }
  console.log('✅ QBank sessions created');

  // Create sample test
  await userRef.collection('tests').add({
    testType: 'gt',
    testName: 'Marrow GT-1',
    testDate: new Date().toISOString().split('T')[0],
    source: 'Marrow',
    totalQuestions: 200,
    attempted: 195,
    correct: 142,
    incorrect: 53,
    unattempted: 5,
    subjectScores: [
      { subject: 'Pathology', total: 40, correct: 28, accuracy: 70 },
      { subject: 'Pharmacology', total: 30, correct: 22, accuracy: 73.3 },
      { subject: 'Medicine', total: 25, correct: 18, accuracy: 72 },
      { subject: 'Surgery', total: 25, correct: 19, accuracy: 76 },
      { subject: 'Anatomy', total: 20, correct: 12, accuracy: 60 },
    ],
    weakAreas: ['Anatomy', 'Pathology'],
    patchTasks: [
      { topic: 'Anatomy', action: 'review', status: 'pending' },
      { topic: 'Pathology', action: 'redo-qs', status: 'pending' },
    ],
    linkedTopicId: null,
    createdAt: admin.firestore.Timestamp.now(),
  });
  console.log('✅ Sample test created');

  console.log('\n🎉 Seed complete!');
  console.log(`\nUser ID: ${SAMPLE_USER_ID}`);
  console.log('Topics created:', topics.map(t => t.name).join(', '));
}

// Run seed
seedData()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
