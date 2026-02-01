/**
 * Firebase Admin SDK Configuration
 * Uses mock database in development mode when USE_MOCK_DB=true
 */

import { mockDb } from '../db/mockDb';

// Check if we should use mock database - evaluated at runtime, not module load
function shouldUseMock(): boolean {
  return process.env.USE_MOCK_DB === 'true' || !process.env.FIREBASE_PROJECT_ID;
}

let db: any;
let auth: any;
let adminSdk: any = null;
let useMockMode: boolean | null = null;

export function initializeFirebaseAdmin(): void {
  // Determine mock mode at initialization time (after dotenv has loaded)
  useMockMode = shouldUseMock();

  if (useMockMode) {
    console.log('🔧 Using mock database (no Firebase required)');
    console.log('   Set FIREBASE_PROJECT_ID to use real Firebase');

    // Seed sample data on first run
    mockDb.seed();
    return;
  }

  // Use real Firebase
  const admin = require('firebase-admin');
  adminSdk = admin;

  // Check if already initialized
  if (admin.apps.length > 0) {
    db = admin.firestore();
    auth = admin.auth();
    return;
  }

  // Initialize based on environment
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
      projectId: process.env.FIREBASE_PROJECT_ID,
    });
  } else if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      projectId: process.env.FIREBASE_PROJECT_ID,
    });
  } else {
    admin.initializeApp({
      projectId: process.env.FIREBASE_PROJECT_ID || 'inicet-prep-dev',
    });
  }

  db = admin.firestore();
  auth = admin.auth();

  db.settings({
    ignoreUndefinedProperties: true,
  });

  console.log('✅ Firebase Admin initialized');
}

export function getFirestore() {
  if (useMockMode) {
    return {
      collection: mockDb.collection,
    };
  }
  if (!db) {
    throw new Error('Firestore not initialized. Call initializeFirebaseAdmin() first.');
  }
  return db;
}

export function getAuth() {
  if (useMockMode) {
    // Mock auth - always returns demo user
    return {
      verifyIdToken: async () => ({ uid: mockDb.getDemoUserId() }),
    };
  }
  if (!auth) {
    throw new Error('Auth not initialized. Call initializeFirebaseAdmin() first.');
  }
  return auth;
}

export function getUserDoc(userId: string) {
  if (useMockMode) {
    return mockDb.collection('users').doc(userId);
  }
  return getFirestore().collection('users').doc(userId);
}

export function getUserSubcollection(userId: string, subcollection: string) {
  if (useMockMode) {
    return mockDb.userCollection(userId, subcollection);
  }
  return getUserDoc(userId).collection(subcollection);
}

// Timestamp helpers - evaluated lazily
export function getTimestamp() {
  if (useMockMode) {
    return mockDb.Timestamp;
  }
  return adminSdk?.firestore?.Timestamp || mockDb.Timestamp;
}

export function getFieldValue() {
  if (useMockMode) {
    return { increment: (n: number) => n, serverTimestamp: () => mockDb.Timestamp.now() };
  }
  return adminSdk?.firestore?.FieldValue || { increment: (n: number) => n };
}

// For backward compatibility
export const Timestamp = mockDb.Timestamp;
export const FieldValue = { increment: (n: number) => n, serverTimestamp: () => mockDb.Timestamp.now() };

// Utility exports
export const dbUtils = {
  seed: () => mockDb.seed(),
  reset: () => mockDb.reset(),
  getDemoUserId: () => mockDb.getDemoUserId(),
  isMock: () => useMockMode,
};

export default {
  initializeFirebaseAdmin,
  getFirestore,
  getAuth,
  getUserDoc,
  getUserSubcollection,
  Timestamp,
  FieldValue,
  dbUtils,
};
