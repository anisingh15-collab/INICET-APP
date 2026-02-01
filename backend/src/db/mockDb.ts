/**
 * Mock Database for Local Development
 * Stores data in memory with JSON file persistence
 */

import * as fs from 'fs';
import * as path from 'path';

const DATA_DIR = path.join(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

interface DbSchema {
  users: Record<string, any>;
  topics: Record<string, any>;
  qbankSessions: Record<string, any>;
  ankiExports: Record<string, any>;
  microCrns: Record<string, any>;
  e1ps: Record<string, any>;
  tests: Record<string, any>;
  chatSessions: Record<string, any>;
}

// Default demo user
const DEMO_USER_ID = 'demo-user';
const DEMO_USER = {
  uid: DEMO_USER_ID,
  email: 'demo@inicet.app',
  displayName: 'Demo User',
  createdAt: new Date().toISOString(),
  settings: {
    llmProvider: 'anthropic',
    dailyGoal: 50,
  },
  stats: {
    totalQs: 0,
    totalSessions: 0,
    currentStreak: 0,
    longestStreak: 0,
    lastActiveDate: null,
  },
};

// Initialize empty database
function getEmptyDb(): DbSchema {
  return {
    users: { [DEMO_USER_ID]: DEMO_USER },
    topics: {},
    qbankSessions: {},
    ankiExports: {},
    microCrns: {},
    e1ps: {},
    tests: {},
    chatSessions: {},
  };
}

// Load database from file
function loadDb(): DbSchema {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (error) {
    console.error('Error loading database:', error);
  }
  return getEmptyDb();
}

// Save database to file
function saveDb(db: DbSchema): void {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  } catch (error) {
    console.error('Error saving database:', error);
  }
}

// In-memory database
let db: DbSchema = loadDb();

// Generate unique ID
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

// Timestamp helper
function now(): { _seconds: number; _nanoseconds: number } {
  const date = new Date();
  return {
    _seconds: Math.floor(date.getTime() / 1000),
    _nanoseconds: (date.getTime() % 1000) * 1000000,
  };
}

// Mock Firestore-like API
export const mockDb = {
  // Get demo user ID (used when auth is bypassed)
  getDemoUserId: () => DEMO_USER_ID,

  // Collections
  collection: (name: keyof DbSchema) => ({
    // Get all documents
    get: async () => {
      const docs = Object.entries(db[name] || {}).map(([id, data]) => ({
        id,
        exists: true,
        data: () => data,
      }));
      return { docs, empty: docs.length === 0 };
    },

    // Get single document
    doc: (id: string) => ({
      get: async () => {
        const data = db[name]?.[id];
        return {
          id,
          exists: !!data,
          data: () => data,
        };
      },
      set: async (data: any) => {
        if (!db[name]) db[name] = {};
        db[name][id] = { ...data, updatedAt: now() };
        saveDb(db);
        return { id };
      },
      update: async (data: any) => {
        if (db[name]?.[id]) {
          db[name][id] = { ...db[name][id], ...data, updatedAt: now() };
          saveDb(db);
        }
        return { id };
      },
      delete: async () => {
        if (db[name]?.[id]) {
          delete db[name][id];
          saveDb(db);
        }
      },
    }),

    // Add new document
    add: async (data: any) => {
      const id = generateId();
      if (!db[name]) db[name] = {};
      db[name][id] = { ...data, createdAt: now() };
      saveDb(db);
      return { id };
    },

    // Query helpers
    where: (field: string, op: string, value: any) => ({
      orderBy: (orderField: string, direction: string = 'asc') => ({
        limit: (n: number) => ({
          get: async () => {
            let docs = Object.entries(db[name] || {})
              .filter(([_, data]) => {
                const fieldValue = field.split('.').reduce((obj, key) => obj?.[key], data);
                if (op === '==') return fieldValue === value;
                if (op === '>=') return fieldValue >= value;
                if (op === '<=') return fieldValue <= value;
                if (op === '>') return fieldValue > value;
                if (op === '<') return fieldValue < value;
                return true;
              })
              .map(([id, data]) => ({ id, exists: true, data: () => data }));

            // Sort
            docs.sort((a, b) => {
              const aVal = orderField.split('.').reduce((obj, key) => obj?.[key], a.data());
              const bVal = orderField.split('.').reduce((obj, key) => obj?.[key], b.data());
              if (direction === 'desc') return bVal > aVal ? 1 : -1;
              return aVal > bVal ? 1 : -1;
            });

            return { docs: docs.slice(0, n), empty: docs.length === 0 };
          },
        }),
        get: async () => {
          let docs = Object.entries(db[name] || {})
            .filter(([_, data]) => {
              const fieldValue = field.split('.').reduce((obj, key) => obj?.[key], data);
              if (op === '==') return fieldValue === value;
              if (op === '>=') return fieldValue >= value;
              return true;
            })
            .map(([id, data]) => ({ id, exists: true, data: () => data }));

          docs.sort((a, b) => {
            const aVal = orderField.split('.').reduce((obj, key) => obj?.[key], a.data());
            const bVal = orderField.split('.').reduce((obj, key) => obj?.[key], b.data());
            if (direction === 'desc') return bVal > aVal ? 1 : -1;
            return aVal > bVal ? 1 : -1;
          });

          return { docs, empty: docs.length === 0 };
        },
      }),
      get: async () => {
        const docs = Object.entries(db[name] || {})
          .filter(([_, data]) => {
            const fieldValue = field.split('.').reduce((obj, key) => obj?.[key], data);
            if (op === '==') return fieldValue === value;
            return true;
          })
          .map(([id, data]) => ({ id, exists: true, data: () => data }));
        return { docs, empty: docs.length === 0 };
      },
    }),

    orderBy: (field: string, direction: string = 'asc') => ({
      limit: (n: number) => ({
        get: async () => {
          let docs = Object.entries(db[name] || {})
            .map(([id, data]) => ({ id, exists: true, data: () => data }));

          docs.sort((a, b) => {
            const aVal = field.split('.').reduce((obj, key) => obj?.[key], a.data());
            const bVal = field.split('.').reduce((obj, key) => obj?.[key], b.data());
            if (direction === 'desc') return bVal > aVal ? 1 : -1;
            return aVal > bVal ? 1 : -1;
          });

          return { docs: docs.slice(0, n), empty: docs.length === 0 };
        },
      }),
      get: async () => {
        let docs = Object.entries(db[name] || {})
          .map(([id, data]) => ({ id, exists: true, data: () => data }));

        docs.sort((a, b) => {
          const aVal = field.split('.').reduce((obj, key) => obj?.[key], a.data());
          const bVal = field.split('.').reduce((obj, key) => obj?.[key], b.data());
          if (direction === 'desc') return bVal > aVal ? 1 : -1;
          return aVal > bVal ? 1 : -1;
        });

        return { docs, empty: docs.length === 0 };
      },
    }),
  }),

  // User subcollection helper
  userCollection: (userId: string, subcollection: string) => {
    const collectionName = `${subcollection}` as keyof DbSchema;
    return {
      ...mockDb.collection(collectionName),
      // Filter by userId for all operations
      get: async () => {
        const docs = Object.entries(db[collectionName] || {})
          .filter(([_, data]) => data.userId === userId)
          .map(([id, data]) => ({ id, exists: true, data: () => data }));
        return { docs, empty: docs.length === 0 };
      },
      add: async (data: any) => {
        const id = generateId();
        if (!db[collectionName]) db[collectionName] = {} as any;
        (db[collectionName] as any)[id] = { ...data, userId, createdAt: now() };
        saveDb(db);
        return { id };
      },
      where: (field: string, op: string, value: any) => ({
        orderBy: (orderField: string, direction: string = 'asc') => ({
          limit: (n: number) => ({
            get: async () => {
              let docs = Object.entries(db[collectionName] || {})
                .filter(([_, data]) => {
                  if (data.userId !== userId) return false;
                  const fieldValue = field.split('.').reduce((obj, key) => obj?.[key], data);
                  if (op === '==') return fieldValue === value;
                  if (op === '>=') return fieldValue >= value;
                  return true;
                })
                .map(([id, data]) => ({ id, exists: true, data: () => data }));

              docs.sort((a, b) => {
                const aVal = orderField.split('.').reduce((obj, key) => obj?.[key], a.data());
                const bVal = orderField.split('.').reduce((obj, key) => obj?.[key], b.data());
                if (direction === 'desc') return bVal > aVal ? 1 : -1;
                return aVal > bVal ? 1 : -1;
              });

              return { docs: docs.slice(0, n), empty: docs.length === 0 };
            },
          }),
          get: async () => {
            let docs = Object.entries(db[collectionName] || {})
              .filter(([_, data]) => {
                if (data.userId !== userId) return false;
                const fieldValue = field.split('.').reduce((obj, key) => obj?.[key], data);
                if (op === '==') return fieldValue === value;
                if (op === '>=') return fieldValue >= value;
                return true;
              })
              .map(([id, data]) => ({ id, exists: true, data: () => data }));

            docs.sort((a, b) => {
              const aVal = orderField.split('.').reduce((obj, key) => obj?.[key], a.data());
              const bVal = orderField.split('.').reduce((obj, key) => obj?.[key], b.data());
              if (direction === 'desc') return bVal > aVal ? 1 : -1;
              return aVal > bVal ? 1 : -1;
            });

            return { docs, empty: docs.length === 0 };
          },
        }),
        get: async () => {
          const docs = Object.entries(db[collectionName] || {})
            .filter(([_, data]) => {
              if (data.userId !== userId) return false;
              const fieldValue = field.split('.').reduce((obj, key) => obj?.[key], data);
              if (op === '==') return fieldValue === value;
              return true;
            })
            .map(([id, data]) => ({ id, exists: true, data: () => data }));
          return { docs, empty: docs.length === 0 };
        },
      }),
      orderBy: (field: string, direction: string = 'asc') => ({
        limit: (n: number) => ({
          get: async () => {
            let docs = Object.entries(db[collectionName] || {})
              .filter(([_, data]) => data.userId === userId)
              .map(([id, data]) => ({ id, exists: true, data: () => data }));

            docs.sort((a, b) => {
              const aVal = field.split('.').reduce((obj, key) => obj?.[key], a.data());
              const bVal = field.split('.').reduce((obj, key) => obj?.[key], b.data());
              if (direction === 'desc') return bVal > aVal ? 1 : -1;
              return aVal > bVal ? 1 : -1;
            });

            return { docs: docs.slice(0, n), empty: docs.length === 0 };
          },
        }),
        get: async () => {
          let docs = Object.entries(db[collectionName] || {})
            .filter(([_, data]) => data.userId === userId)
            .map(([id, data]) => ({ id, exists: true, data: () => data }));

          docs.sort((a, b) => {
            const aVal = field.split('.').reduce((obj, key) => obj?.[key], a.data());
            const bVal = field.split('.').reduce((obj, key) => obj?.[key], b.data());
            if (direction === 'desc') return bVal > aVal ? 1 : -1;
            return aVal > bVal ? 1 : -1;
          });

          return { docs, empty: docs.length === 0 };
        },
      }),
    };
  },

  // Timestamp helper
  Timestamp: {
    now,
    fromDate: (date: Date) => ({
      _seconds: Math.floor(date.getTime() / 1000),
      _nanoseconds: (date.getTime() % 1000) * 1000000,
    }),
  },

  // Reset database (for testing)
  reset: () => {
    db = getEmptyDb();
    saveDb(db);
  },

  // Seed with sample data
  seed: () => {
    const sampleTopics = [
      { name: 'Neoplasia', subject: 'Pathology', system: 'General', priority: 'critical', status: 'in-progress', tags: ['high-yield'] },
      { name: 'Hemodynamics', subject: 'Pathology', system: 'CVS', priority: 'high', status: 'backlog', tags: ['high-yield'] },
      { name: 'ACL Injuries', subject: 'Orthopedics', system: 'Musculoskeletal', priority: 'medium', status: 'in-progress', tags: ['clinical'] },
      { name: 'Brachial Plexus', subject: 'Anatomy', system: 'Nervous', priority: 'high', status: 'backlog', tags: ['confuser'] },
      { name: 'Antihypertensives', subject: 'Pharmacology', system: 'CVS', priority: 'high', status: 'review', tags: ['drug-list'] },
    ];

    const defaultChecklist = {
      notesPass: { done: false, completedAt: null },
      timedQs: { done: false, completedAt: null },
      mistakeList: { done: false, completedAt: null },
      ankiExport: { done: false, completedAt: null },
      microCrn: { done: false, completedAt: null },
      e1p: { done: false, completedAt: null },
      miniTest: { done: false, completedAt: null },
    };

    const defaultClosureRequirements = {
      timedQsDone: false,
      mistakesCaptured: false,
      ankiGenerated: false,
      microCrnGenerated: false,
      miniTestPassed: false,
    };

    sampleTopics.forEach((topic, idx) => {
      const id = `topic-${idx + 1}`;
      db.topics[id] = {
        ...topic,
        userId: DEMO_USER_ID,
        dueDate: null,
        checklist: defaultChecklist,
        closureRequirements: defaultClosureRequirements,
        stats: {
          totalQs: Math.floor(Math.random() * 80) + 20,
          accuracy: Math.floor(Math.random() * 35) + 55,
          avgTimePerQ: Math.floor(Math.random() * 30) + 50,
          conceptGaps: Math.floor(Math.random() * 15),
          executionErrors: Math.floor(Math.random() * 10),
        },
        createdAt: now(),
        updatedAt: now(),
      };
    });

    // Add sample sessions
    const sessions = [
      { topicId: 'topic-1', topicName: 'Neoplasia', questionCount: 30, correctCount: 22, source: 'Marrow' },
      { topicId: 'topic-1', topicName: 'Neoplasia', questionCount: 25, correctCount: 19, source: 'PrepLadder' },
      { topicId: 'topic-3', topicName: 'ACL Injuries', questionCount: 20, correctCount: 16, source: 'Custom' },
    ];

    sessions.forEach((session, idx) => {
      const id = `session-${idx + 1}`;
      const date = new Date();
      date.setDate(date.getDate() - idx);
      
      db.qbankSessions[id] = {
        ...session,
        userId: DEMO_USER_ID,
        accuracy: Math.round((session.correctCount / session.questionCount) * 1000) / 10,
        timeSpent: session.questionCount * 90,
        avgTimePerQ: 90,
        sessionType: 'timed',
        sessionDate: date.toISOString().split('T')[0],
        errorTypes: { conceptGap: 3, executionError: 2, careless: 1, timing: 1, trapFell: 1 },
        wrongNotes: [],
        guessedNotes: [],
        createdAt: mockDb.Timestamp.fromDate(date),
      };
    });

    saveDb(db);
    console.log('✅ Database seeded with sample data');
  },
};

export default mockDb;
