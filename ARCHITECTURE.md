# INI-CET Prep App - Production Architecture

## A) File Tree & Module Breakdown

```
inicet-prep-app/
├── frontend/                          # Next.js 14 App Router
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx            # Root layout with providers
│   │   │   ├── page.tsx              # Dashboard (home)
│   │   │   ├── globals.css           # Tailwind + custom styles
│   │   │   ├── (auth)/
│   │   │   │   ├── login/page.tsx
│   │   │   │   └── layout.tsx
│   │   │   ├── topics/
│   │   │   │   ├── page.tsx          # Topic list view
│   │   │   │   ├── [id]/page.tsx     # Topic workspace
│   │   │   │   └── new/page.tsx      # Create topic
│   │   │   ├── qbank/
│   │   │   │   ├── page.tsx          # QBank sessions list
│   │   │   │   └── log/page.tsx      # Log new session
│   │   │   ├── anki/
│   │   │   │   ├── page.tsx          # Anki exports list
│   │   │   │   └── generate/page.tsx # CSV generator
│   │   │   ├── chat/
│   │   │   │   └── page.tsx          # AI Chat interface
│   │   │   ├── tests/
│   │   │   │   ├── page.tsx          # GT/Test analysis
│   │   │   │   └── [id]/page.tsx     # Individual test
│   │   │   └── api/                   # Next.js API routes (auth proxy)
│   │   │       └── auth/[...nextauth]/route.ts
│   │   ├── components/
│   │   │   ├── ui/                    # Base UI components
│   │   │   │   ├── Button.tsx
│   │   │   │   ├── Card.tsx
│   │   │   │   ├── Input.tsx
│   │   │   │   ├── Badge.tsx
│   │   │   │   ├── Modal.tsx
│   │   │   │   ├── Tabs.tsx
│   │   │   │   ├── Toast.tsx
│   │   │   │   └── Spinner.tsx
│   │   │   ├── layout/
│   │   │   │   ├── Sidebar.tsx
│   │   │   │   ├── Header.tsx
│   │   │   │   ├── NavItem.tsx
│   │   │   │   └── MobileNav.tsx
│   │   │   ├── dashboard/
│   │   │   │   ├── StatsCard.tsx
│   │   │   │   ├── AccuracyChart.tsx
│   │   │   │   ├── WeakTopicsChart.tsx
│   │   │   │   ├── StreakCalendar.tsx
│   │   │   │   └── OpenLoops.tsx
│   │   │   ├── topics/
│   │   │   │   ├── TopicCard.tsx
│   │   │   │   ├── TopicChecklist.tsx
│   │   │   │   ├── TopicForm.tsx
│   │   │   │   └── TopicFilters.tsx
│   │   │   ├── qbank/
│   │   │   │   ├── SessionForm.tsx
│   │   │   │   ├── SessionCard.tsx
│   │   │   │   └── ErrorTypeSelect.tsx
│   │   │   ├── anki/
│   │   │   │   ├── AnkiGenerator.tsx
│   │   │   │   ├── CSVPreview.tsx
│   │   │   │   ├── ValidationErrors.tsx
│   │   │   │   └── ExportHistory.tsx
│   │   │   ├── chat/
│   │   │   │   ├── ChatWindow.tsx
│   │   │   │   ├── MessageBubble.tsx
│   │   │   │   ├── ActionButtons.tsx
│   │   │   │   └── ProviderSelect.tsx
│   │   │   └── tests/
│   │   │       ├── TestForm.tsx
│   │   │       ├── TestAnalysis.tsx
│   │   │       └── PatchTasks.tsx
│   │   ├── lib/
│   │   │   ├── firebase.ts           # Firebase client init
│   │   │   ├── auth.ts               # Auth helpers
│   │   │   ├── api.ts                # API client
│   │   │   ├── hooks/
│   │   │   │   ├── useAuth.ts
│   │   │   │   ├── useTopics.ts
│   │   │   │   ├── useQBank.ts
│   │   │   │   └── useAnki.ts
│   │   │   ├── stores/
│   │   │   │   └── appStore.ts       # Zustand store
│   │   │   └── utils/
│   │   │       ├── dates.ts
│   │   │       ├── validators.ts
│   │   │       └── formatters.ts
│   │   └── types/
│   │       ├── topic.ts
│   │       ├── qbank.ts
│   │       ├── anki.ts
│   │       ├── chat.ts
│   │       └── test.ts
│   ├── public/
│   │   └── icons/
│   ├── tailwind.config.ts
│   ├── next.config.js
│   ├── package.json
│   └── tsconfig.json
│
├── backend/                           # Express.js API Server
│   ├── src/
│   │   ├── index.ts                  # Entry point
│   │   ├── config/
│   │   │   ├── firebase-admin.ts     # Admin SDK init
│   │   │   ├── env.ts                # Environment config
│   │   │   └── llm-providers.ts      # LLM provider configs
│   │   ├── middleware/
│   │   │   ├── auth.ts               # Firebase auth middleware
│   │   │   ├── rateLimit.ts          # Rate limiting
│   │   │   ├── errorHandler.ts       # Global error handler
│   │   │   └── audit.ts              # Audit logging
│   │   ├── routes/
│   │   │   ├── topics.ts
│   │   │   ├── qbank.ts
│   │   │   ├── anki.ts
│   │   │   ├── chat.ts
│   │   │   ├── tests.ts
│   │   │   └── analytics.ts
│   │   ├── services/
│   │   │   ├── topicService.ts
│   │   │   ├── qbankService.ts
│   │   │   ├── ankiService.ts        # CSV generation + validation
│   │   │   ├── chatService.ts        # LLM orchestration
│   │   │   ├── microCrnService.ts    # Micro-CRN generation
│   │   │   ├── e1pService.ts         # Emergency 1-pager
│   │   │   ├── mnemonicService.ts    # Mnemonic generation
│   │   │   └── analyticsService.ts
│   │   ├── validators/
│   │   │   ├── ankiValidator.ts      # STRICT Anki CSV validation
│   │   │   └── schemas.ts            # Zod schemas
│   │   ├── llm/
│   │   │   ├── provider.ts           # Provider interface
│   │   │   ├── openai.ts
│   │   │   ├── anthropic.ts
│   │   │   ├── gemini.ts
│   │   │   └── prompts/
│   │   │       ├── anki-cards.ts
│   │   │       ├── micro-crn.ts
│   │   │       ├── e1p.ts
│   │   │       └── mnemonics.ts
│   │   └── types/
│   │       └── index.ts
│   ├── tests/
│   │   ├── anki-validator.test.ts    # Critical validation tests
│   │   └── services/
│   ├── Dockerfile
│   ├── package.json
│   └── tsconfig.json
│
├── shared/                            # Shared types & constants
│   ├── types.ts
│   ├── constants.ts
│   └── anki-spec.ts                  # Anki CSV specification
│
├── infra/                             # Infrastructure configs
│   ├── firebase.json
│   ├── firestore.rules
│   ├── firestore.indexes.json
│   └── cloudbuild.yaml
│
├── scripts/
│   ├── seed-data.ts                  # Seed development data
│   └── deploy.sh
│
├── README.md
├── package.json                       # Workspace root
└── .env.example
```

## B) Data Model (Firestore Collections)

### Collection: `users/{userId}`
```typescript
interface User {
  uid: string;
  email: string;
  displayName: string;
  createdAt: Timestamp;
  settings: {
    llmProvider: 'openai' | 'anthropic' | 'gemini';
    dailyGoal: number;        // daily Q target
    weekPattern: {
      mon: 'build' | 'maintenance';
      tue: 'build' | 'maintenance';
      wed: 'build' | 'maintenance';
      thu: 'build' | 'maintenance';
      fri: 'build' | 'maintenance';
      sat: 'build' | 'maintenance' | 'half';
      sun: 'test' | 'analysis';
    };
  };
  stats: {
    totalQs: number;
    totalSessions: number;
    currentStreak: number;
    longestStreak: number;
    lastActiveDate: string;   // YYYY-MM-DD
  };
}
```

### Collection: `users/{userId}/topics/{topicId}`
```typescript
interface Topic {
  id: string;
  name: string;
  subject: string;            // e.g., "Pathology", "Anatomy"
  system: string;             // e.g., "CVS", "Respiratory"
  tags: string[];             // e.g., ["high-yield", "repeat-offender"]
  priority: 'critical' | 'high' | 'medium' | 'low';
  status: 'backlog' | 'in-progress' | 'review' | 'closed';
  dueDate: Timestamp | null;
  
  // Topic Checklist
  checklist: {
    notesPass: { done: boolean; completedAt: Timestamp | null };
    timedQs: { done: boolean; completedAt: Timestamp | null; sessionId: string | null };
    mistakeList: { done: boolean; completedAt: Timestamp | null; count: number };
    ankiExport: { done: boolean; completedAt: Timestamp | null; exportId: string | null };
    microCrn: { done: boolean; completedAt: Timestamp | null; docId: string | null };
    e1p: { done: boolean; completedAt: Timestamp | null; docId: string | null };
    miniTest: { done: boolean; completedAt: Timestamp | null; testId: string | null };
  };
  
  // Closure requirements tracking
  closureRequirements: {
    timedQsDone: boolean;
    mistakesCaptured: boolean;
    ankiGenerated: boolean;
    microCrnGenerated: boolean;
    miniTestPassed: boolean;  // 7-day mini-test
  };
  
  // Spaced review hooks (V1)
  reviewSchedule: {
    r2Day: Timestamp | null;
    r7Day: Timestamp | null;
    lastReviewed: Timestamp | null;
  };
  
  // Metadata
  createdAt: Timestamp;
  updatedAt: Timestamp;
  closedAt: Timestamp | null;
  
  // Aggregated stats
  stats: {
    totalQs: number;
    accuracy: number;
    avgTimePerQ: number;      // seconds
    conceptGaps: number;
    executionErrors: number;
  };
}
```

### Collection: `users/{userId}/qbankSessions/{sessionId}`
```typescript
interface QBankSession {
  id: string;
  topicId: string;
  topicName: string;          // Denormalized for queries
  
  // Session data
  questionCount: number;
  correctCount: number;
  accuracy: number;           // Computed: correctCount / questionCount * 100
  timeSpent: number;          // Total seconds
  avgTimePerQ: number;        // Computed
  
  // Error tracking
  wrongNotes: string[];       // Free-text notes on wrong answers
  guessedNotes: string[];     // Free-text notes on guessed answers
  errorTypes: {
    conceptGap: number;       // Didn't know the concept
    executionError: number;   // Knew concept, made mistake
    careless: number;         // Silly mistake
    timing: number;           // Ran out of time
    trapFell: number;         // Fell for distractor
  };
  
  // Metadata
  sessionDate: string;        // YYYY-MM-DD
  sessionType: 'timed' | 'practice' | 'review';
  source: string;             // e.g., "Marrow", "PrepLadder", "Custom"
  createdAt: Timestamp;
}
```
**Indexes:**
- `topicId + createdAt DESC`
- `sessionDate DESC`
- `accuracy ASC` (for weak topics)

### Collection: `users/{userId}/ankiExports/{exportId}`
```typescript
interface AnkiExport {
  id: string;
  topicId: string;
  topicName: string;
  
  // CSV data
  csvContent: string;         // The actual bar-delimited CSV
  cardCount: number;
  
  // Validation
  isValid: boolean;
  validationErrors: string[]; // Empty if valid
  
  // Source data
  sourceText: string;         // Original input text
  sourceType: 'mistake-list' | 'notes' | 'micro-crn' | 'manual';
  
  // Metadata
  createdAt: Timestamp;
  downloadCount: number;
  lastDownloadedAt: Timestamp | null;
}
```

### Collection: `users/{userId}/microCrns/{docId}`
```typescript
interface MicroCRN {
  id: string;
  topicId: string;
  topicName: string;
  
  content: {
    rankDeciders: string[];     // 10-15 bullets
    confuserPairs: Array<{
      item1: string;
      item2: string;
      discriminator: string;
    }>;
    traps: string[];            // Common exam traps
    mustRecallCutoffs: string[]; // Numbers/cutoffs to memorize
  };
  
  // Raw markdown version
  markdown: string;
  
  // Source
  generatedFrom: 'mistakes' | 'notes' | 'chat';
  sourceSessionIds: string[];   // QBank sessions used
  
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### Collection: `users/{userId}/e1ps/{docId}`
```typescript
interface EmergencyOnePager {
  id: string;
  system: string;             // e.g., "CVS", "Respiratory"
  topics: string[];           // Topic IDs included
  
  content: string;            // Markdown content
  
  // Generation source
  microCrnIds: string[];
  errorPatterns: string[];
  
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### Collection: `users/{userId}/tests/{testId}`
```typescript
interface Test {
  id: string;
  testType: 'gt' | 'subject-test' | 'mini-test' | 'fmge-mock';
  testName: string;
  testDate: string;           // YYYY-MM-DD
  source: string;             // e.g., "Marrow GT-1"
  
  // Scores
  totalQuestions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  
  // Subject-wise breakdown
  subjectScores: Array<{
    subject: string;
    total: number;
    correct: number;
    accuracy: number;
  }>;
  
  // Analysis
  weakAreas: string[];        // Auto-identified weak topics
  patchTasks: Array<{
    topic: string;
    action: 'review' | 'redo-qs' | 'anki-export';
    status: 'pending' | 'done';
  }>;
  
  // For 7-day mini-tests
  linkedTopicId: string | null;
  
  createdAt: Timestamp;
}
```

### Collection: `users/{userId}/chatSessions/{chatId}`
```typescript
interface ChatSession {
  id: string;
  title: string;
  
  messages: Array<{
    role: 'user' | 'assistant';
    content: string;
    timestamp: Timestamp;
    action?: 'generate-anki' | 'generate-micro-crn' | 'generate-e1p' | 'generate-mnemonic';
    outputId?: string;        // ID of generated artifact
  }>;
  
  // Context
  linkedTopicId: string | null;
  llmProvider: string;
  
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### Collection: `users/{userId}/mnemonics/{mnemonicId}`
```typescript
interface Mnemonic {
  id: string;
  topicId: string | null;
  tags: string[];
  
  content: string;
  explanation: string;
  
  // What it helps remember
  targetConcept: string;
  
  createdAt: Timestamp;
  source: 'generated' | 'manual';
}
```

### Collection: `auditLogs/{logId}` (System-level)
```typescript
interface AuditLog {
  id: string;
  userId: string;
  action: string;             // e.g., "llm_call", "export_csv"
  details: Record<string, any>;
  llmProvider?: string;
  tokenCount?: number;
  timestamp: Timestamp;
}
```

## C) API Routes

### Authentication
All routes require `Authorization: Bearer <firebase-id-token>` header.

### Topics API

```
GET /api/topics
Response: {
  topics: Topic[];
  stats: {
    total: number;
    closed: number;
    inProgress: number;
    openLoops: number;
  }
}

GET /api/topics/:id
Response: Topic

POST /api/topics
Body: {
  name: string;
  subject: string;
  system: string;
  tags?: string[];
  priority?: 'critical' | 'high' | 'medium' | 'low';
  dueDate?: string; // ISO date
}
Response: Topic

PATCH /api/topics/:id
Body: Partial<Topic>
Response: Topic

PATCH /api/topics/:id/checklist
Body: {
  item: 'notesPass' | 'timedQs' | 'mistakeList' | 'ankiExport' | 'microCrn' | 'e1p' | 'miniTest';
  done: boolean;
  linkedId?: string;
}
Response: { success: boolean; closureStatus: ClosureRequirements }

DELETE /api/topics/:id
Response: { success: boolean }
```

### QBank API

```
GET /api/qbank/sessions
Query: { topicId?, startDate?, endDate?, limit? }
Response: {
  sessions: QBankSession[];
  aggregates: {
    totalQs: number;
    avgAccuracy: number;
    totalTime: number;
  }
}

GET /api/qbank/sessions/:id
Response: QBankSession

POST /api/qbank/sessions
Body: {
  topicId: string;
  questionCount: number;
  correctCount: number;
  timeSpent: number;
  wrongNotes?: string[];
  guessedNotes?: string[];
  errorTypes: {
    conceptGap: number;
    executionError: number;
    careless: number;
    timing: number;
    trapFell: number;
  };
  sessionType: 'timed' | 'practice' | 'review';
  source: string;
}
Response: QBankSession
```

### Analytics API

```
GET /api/analytics/dashboard
Response: {
  dailyQs: Array<{ date: string; count: number; accuracy: number }>;
  rollingAccuracy: { 7day: number; 30day: number; allTime: number };
  weakestTopics: Array<{ topicId: string; name: string; accuracy: number; qCount: number }>;
  errorDistribution: { conceptGap: number; executionError: number; careless: number; timing: number; trapFell: number };
  streaks: { current: number; longest: number };
  openLoops: Array<{ topicId: string; name: string; missing: string[] }>;
}

GET /api/analytics/topic/:topicId
Response: {
  sessions: QBankSession[];
  accuracyTrend: Array<{ date: string; accuracy: number }>;
  errorBreakdown: Record<string, number>;
  timeAnalysis: { avgPerQ: number; trend: 'improving' | 'stable' | 'declining' };
}
```

### Anki API

```
GET /api/anki/exports
Query: { topicId? }
Response: AnkiExport[]

GET /api/anki/exports/:id
Response: AnkiExport

POST /api/anki/generate
Body: {
  topicId: string;
  sourceText: string;
  sourceType: 'mistake-list' | 'notes' | 'micro-crn' | 'manual';
  options?: {
    includeReverse?: boolean;
    maxCardsPerConcept?: number;
  }
}
Response: {
  export: AnkiExport;
  preview: Array<{ front: string; back: string; extra: string; tags: string }>;
  validationResult: {
    isValid: boolean;
    errors: string[];
    warnings: string[];
  }
}

POST /api/anki/validate
Body: { csvContent: string }
Response: {
  isValid: boolean;
  errors: Array<{ line: number; error: string }>;
  warnings: Array<{ line: number; warning: string }>;
  cardCount: number;
}

GET /api/anki/exports/:id/download
Response: CSV file download
```

### Chat API

```
GET /api/chat/sessions
Response: ChatSession[]

GET /api/chat/sessions/:id
Response: ChatSession

POST /api/chat/sessions
Body: { title?: string; linkedTopicId?: string }
Response: ChatSession

POST /api/chat/sessions/:id/message
Body: {
  content: string;
  action?: 'generate-anki' | 'generate-micro-crn' | 'generate-e1p' | 'generate-mnemonic';
  context?: {
    topicId?: string;
    wrongList?: string[];
    sessionIds?: string[];
  }
}
Response: {
  message: ChatMessage;
  output?: {
    type: string;
    id: string;
    preview: string;
  }
}
```

### Micro-CRN & E1P API

```
POST /api/micro-crn/generate
Body: {
  topicId: string;
  sourceType: 'mistakes' | 'notes' | 'chat';
  sourceContent?: string;
  sessionIds?: string[];
}
Response: MicroCRN

GET /api/micro-crn/:id
Response: MicroCRN

POST /api/e1p/generate
Body: {
  system: string;
  topicIds: string[];
  microCrnIds?: string[];
}
Response: EmergencyOnePager

GET /api/e1p/:id
Response: EmergencyOnePager
```

### Tests API

```
GET /api/tests
Query: { type?, startDate?, endDate? }
Response: Test[]

GET /api/tests/:id
Response: Test

POST /api/tests
Body: {
  testType: 'gt' | 'subject-test' | 'mini-test' | 'fmge-mock';
  testName: string;
  testDate: string;
  source: string;
  totalQuestions: number;
  attempted: number;
  correct: number;
  subjectScores?: Array<{ subject: string; total: number; correct: number }>;
  linkedTopicId?: string;
}
Response: Test

PATCH /api/tests/:id/patch-tasks
Body: {
  taskIndex: number;
  status: 'pending' | 'done';
}
Response: Test
```

## D) UI Wireframes List (Component Plan)

### 1. Dashboard (`/`)
```
┌────────────────────────────────────────────────────────────────┐
│  [Sidebar]  │              DASHBOARD                           │
│             │  ┌──────────┐ ┌──────────┐ ┌──────────┐         │
│  Dashboard  │  │Today's Qs│ │ Accuracy │ │  Streak  │         │
│  Topics     │  │   45/60  │ │   72%    │ │  🔥 12   │         │
│  QBank      │  └──────────┘ └──────────┘ └──────────┘         │
│  Anki       │                                                  │
│  Chat       │  ┌─────────────────────────────────────────┐    │
│  Tests      │  │        Accuracy Trend (30 days)         │    │
│             │  │  📈 Line chart                          │    │
│             │  └─────────────────────────────────────────┘    │
│             │                                                  │
│             │  ┌──────────────────┐ ┌──────────────────┐      │
│             │  │  Weakest Topics  │ │   Open Loops     │      │
│             │  │  1. Neoplasia 45%│ │  ⚠️ 5 topics     │      │
│             │  │  2. Hemato   52% │ │  need closure    │      │
│             │  └──────────────────┘ └──────────────────┘      │
│             │                                                  │
│             │  ┌─────────────────────────────────────────┐    │
│             │  │        Error Type Distribution          │    │
│             │  │  [Donut Chart: Concept/Exec/Careless]   │    │
│             │  └─────────────────────────────────────────┘    │
└────────────────────────────────────────────────────────────────┘
```

### 2. Topic Workspace (`/topics/[id]`)
```
┌────────────────────────────────────────────────────────────────┐
│  ← Back │  TOPIC: Neoplasia - Pathology               [Edit]  │
├────────────────────────────────────────────────────────────────┤
│  Status: [In Progress ▼]    Priority: [High ▼]    Due: Jan 15 │
│  Tags: [high-yield] [repeat-offender] [+]                     │
├──────────────────────────────┬─────────────────────────────────┤
│      COMPLETION CHECKLIST    │         TOPIC STATS             │
│  ┌────────────────────────┐  │  Total Qs: 180                  │
│  │ ☑ Notes Pass           │  │  Accuracy: 68%                  │
│  │ ☑ Timed Questions      │  │  Avg Time/Q: 52s                │
│  │ ☐ Mistake List         │  │  Concept Gaps: 42               │
│  │ ☐ Anki Export          │  │  Execution Errors: 23           │
│  │ ☐ Micro-CRN            │  │                                 │
│  │ ☐ E1P (optional)       │  │  ┌──────────────────────────┐  │
│  │ ☐ 7-Day Mini Test      │  │  │ Accuracy Trend           │  │
│  └────────────────────────┘  │  │ [Sparkline chart]        │  │
│                              │  └──────────────────────────┘  │
│  CLOSURE STATUS:             │                                 │
│  ⚠️ Missing: Mistakes, Anki │                                 │
├──────────────────────────────┴─────────────────────────────────┤
│  RECENT QBANK SESSIONS                                         │
│  ┌────────────────────────────────────────────────────────┐   │
│  │ Jan 5 | 30 Qs | 73% | Marrow | [View Notes]            │   │
│  │ Jan 3 | 25 Qs | 68% | PrepL  | [View Notes]            │   │
│  └────────────────────────────────────────────────────────┘   │
│                                                    [+ Log Qs]  │
├────────────────────────────────────────────────────────────────┤
│  QUICK ACTIONS                                                 │
│  [Generate Micro-CRN] [Generate Anki] [Start Mini-Test]       │
└────────────────────────────────────────────────────────────────┘
```

### 3. QBank Log Session (`/qbank/log`)
```
┌────────────────────────────────────────────────────────────────┐
│  LOG QBANK SESSION                                             │
├────────────────────────────────────────────────────────────────┤
│  Topic: [Select Topic ▼]                                       │
│                                                                │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐            │
│  │ Questions   │  │  Correct    │  │ Time (min)  │            │
│  │ [  30   ]   │  │ [  22   ]   │  │ [  45   ]   │            │
│  └─────────────┘  └─────────────┘  └─────────────┘            │
│                                                                │
│  Type: [◉ Timed] [○ Practice] [○ Review]                      │
│  Source: [Marrow ▼]                                           │
│                                                                │
│  ─────────────── ERROR BREAKDOWN ───────────────               │
│  Concept Gap:     [  5  ]                                      │
│  Execution Error: [  2  ]                                      │
│  Careless:        [  1  ]                                      │
│  Timing:          [  0  ]                                      │
│  Trap Fell:       [  0  ]                                      │
│                                                                │
│  ─────────────── WRONG/GUESSED NOTES ───────────────          │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │ Wrong Questions (paste notes):                          │  │
│  │ 1. Confused Li-Fraumeni vs MEN syndrome...              │  │
│  │ 2. Forgot cutoff for staging...                         │  │
│  │                                                         │  │
│  └─────────────────────────────────────────────────────────┘  │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │ Guessed Questions:                                      │  │
│  │ 1. BCL-2 mechanism - need to revise                     │  │
│  └─────────────────────────────────────────────────────────┘  │
│                                                                │
│                            [Cancel]  [Save Session]            │
└────────────────────────────────────────────────────────────────┘
```

### 4. Anki Generator (`/anki/generate`)
```
┌────────────────────────────────────────────────────────────────┐
│  ANKI CSV GENERATOR                                            │
├────────────────────────────────────────────────────────────────┤
│  Topic: [Select Topic ▼]                                       │
│  Source: [◉ Mistake List] [○ Notes] [○ Micro-CRN] [○ Manual]  │
│                                                                │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │ INPUT TEXT:                                              │  │
│  │                                                          │  │
│  │ Li-Fraumeni syndrome: p53 mutation, autosomal dominant  │  │
│  │ Multiple primary tumors: SBLA (Sarcoma, Breast,         │  │
│  │ Leukemia, Adrenal)...                                   │  │
│  │                                                          │  │
│  └─────────────────────────────────────────────────────────┘  │
│                                                                │
│  Options:                                                      │
│  ☑ Include reverse cards for classifications                  │
│  ☐ Max 3 clozes per card                                      │
│                                                                │
│                                       [Generate Preview]       │
├────────────────────────────────────────────────────────────────┤
│  PREVIEW (5 cards generated)                         [Valid ✓] │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │ CARD 1                                                   │  │
│  │ Front: Li-Fraumeni syndrome is caused by {{c1::p53}}    │  │
│  │        mutation with {{c2::autosomal dominant}}         │  │
│  │ Back:  [auto]                                           │  │
│  │ Extra: Full syndrome details...                         │  │
│  │ Tags:  Pathology::Neoplasia Type::Cloze Source::Mistakes│  │
│  └─────────────────────────────────────────────────────────┘  │
│  │ CARD 2 ... │                                               │
│                                                                │
│  VALIDATION:                                                   │
│  ✓ All cards have Type::Cloze tag                             │
│  ✓ All cards have hierarchical tags                           │
│  ✓ No malformed cloze syntax                                  │
│  ✓ Cues preserved (not clozed)                                │
│                                                                │
│                    [Copy CSV] [Download CSV] [Save to Topic]   │
└────────────────────────────────────────────────────────────────┘
```

### 5. Chat Interface (`/chat`)
```
┌────────────────────────────────────────────────────────────────┐
│  AI ASSISTANT                              Provider: [Claude▼] │
├────────────────────────────────────────────────────────────────┤
│  ┌────────────────────────────────────────────────────────┐   │
│  │                                                        │   │
│  │  [User]: Here are my wrong questions from today's      │   │
│  │  Neoplasia session:                                    │   │
│  │  1. Li-Fraumeni - confused with MEN                    │   │
│  │  2. BCL-2 mechanism...                                 │   │
│  │                                                        │   │
│  │  ────────────────────────────────────────────────      │   │
│  │                                                        │   │
│  │  [Assistant]: I'll analyze these errors and help you   │   │
│  │  create targeted study materials.                      │   │
│  │                                                        │   │
│  │  **Error Pattern Analysis:**                           │   │
│  │  1. Li-Fraumeni vs MEN: This is a classic confuser...  │   │
│  │                                                        │   │
│  │  What would you like me to generate?                   │   │
│  │                                                        │   │
│  └────────────────────────────────────────────────────────┘   │
│                                                                │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │ Type your message...                                    │  │
│  └─────────────────────────────────────────────────────────┘  │
│                                                                │
│  Quick Actions:                                                │
│  [📝 Micro-CRN] [🎴 Anki Cards] [💡 Mnemonics] [📄 E1P]      │
└────────────────────────────────────────────────────────────────┘
```

### 6. Tests Analysis (`/tests/[id]`)
```
┌────────────────────────────────────────────────────────────────┐
│  TEST ANALYSIS: Marrow GT-1                      Date: Jan 5   │
├────────────────────────────────────────────────────────────────┤
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐         │
│  │  Score   │ │ Attempted│ │ Correct  │ │ Accuracy │         │
│  │ 142/200  │ │ 195/200  │ │ 142/200  │ │   72.8%  │         │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘         │
│                                                                │
│  SUBJECT-WISE BREAKDOWN                                        │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │ Subject      │ Score │ Accuracy │ Status                │  │
│  ├──────────────┼───────┼──────────┼───────────────────────┤  │
│  │ Pathology    │ 28/40 │   70%    │ ⚠️ Below target       │  │
│  │ Pharmacology │ 22/30 │   73%    │ 🎯 On target          │  │
│  │ Medicine     │ 18/25 │   72%    │ 🎯 On target          │  │
│  │ Anatomy      │ 12/20 │   60%    │ 🔴 Needs work         │  │
│  └─────────────────────────────────────────────────────────┘  │
│                                                                │
│  PATCH TASKS (Auto-generated)                                  │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │ ☐ Review: Neoplasia - accuracy dropped                  │  │
│  │ ☐ Redo Qs: Anatomy - Brachial Plexus                    │  │
│  │ ☐ Anki Export: Pharmacology confusers                   │  │
│  └─────────────────────────────────────────────────────────┘  │
│                                                                │
│                          [Add Notes] [Generate Patch Plan]     │
└────────────────────────────────────────────────────────────────┘
```

## E) Implementation Sprint Plan

### Sprint 1: Foundation (Days 1-2)
```
Task 1.1: Project Setup
- Initialize monorepo with npm workspaces
- Set up Next.js 14 with App Router
- Configure TypeScript, Tailwind, ESLint
- Set up Express backend with TypeScript

Task 1.2: Firebase Setup
- Create Firebase project
- Configure Firebase Auth (email/password)
- Set up Firestore with security rules
- Initialize Firebase Admin SDK for backend

Task 1.3: Auth Implementation
- Create login/signup pages
- Implement Firebase Auth context
- Add protected route middleware
- Set up auth token verification on backend

Task 1.4: Base UI Components
- Implement design system (colors, typography)
- Create Button, Card, Input, Badge components
- Build Sidebar and Header layout
- Add Toast notification system
```

### Sprint 2: Topic Workspace (Days 3-4)
```
Task 2.1: Topic CRUD Backend
- Create Firestore schema for topics
- Implement topic routes (GET, POST, PATCH, DELETE)
- Add checklist update endpoint
- Implement closure status logic

Task 2.2: Topic List Page
- Build topic card component
- Implement filters (status, priority, subject)
- Add search functionality
- Create "New Topic" modal

Task 2.3: Topic Workspace Page
- Build checklist component with toggle
- Implement status/priority dropdowns
- Add tag management
- Show closure requirements status

Task 2.4: Topic Stats Integration
- Display topic-level statistics
- Show recent QBank sessions
- Add quick action buttons
```

### Sprint 3: QBank Logging + Analytics (Days 5-6)
```
Task 3.1: QBank Backend
- Create session schema and routes
- Implement session logging endpoint
- Add aggregate queries for analytics
- Build error type distribution calculator

Task 3.2: Session Logging UI
- Build session form with all fields
- Implement error type breakdown inputs
- Add wrong/guessed notes textarea
- Validate and submit session

Task 3.3: Dashboard Backend
- Create analytics aggregation endpoints
- Build rolling accuracy calculator
- Implement weak topics query
- Add streak calculation logic

Task 3.4: Dashboard UI
- Build stats cards (Qs, accuracy, streak)
- Implement accuracy trend chart (Recharts)
- Create weak topics list
- Add open loops warning component
- Build error distribution donut chart
```

### Sprint 4: Anki Generator (Days 7-9) ⚠️ CRITICAL
```
Task 4.1: Anki Spec Implementation
- Define exact CSV format constants
- Implement cloze syntax parser
- Build tag validation logic
- Create card splitting logic (>5 targets)

Task 4.2: Anki Validator (Unit Tested)
- Schema validation (4 bar-delimited fields)
- Type::Cloze tag requirement check
- Hierarchical tag validation
- Cloze syntax validation
- Cue-preservation check
- Write comprehensive test suite

Task 4.3: LLM Integration for Card Generation
- Create provider abstraction interface
- Implement Anthropic provider
- Build card generation prompt
- Add table/classification handling
- Implement QA-BackCloze style

Task 4.4: Anki UI
- Build generator page with input textarea
- Implement preview component
- Show validation results with errors
- Add download/copy functionality
- Save export to topic
```

### Sprint 5: Micro-CRN & E1P (Days 10-11)
```
Task 5.1: Micro-CRN Backend
- Create Micro-CRN schema
- Build generation endpoint
- Implement LLM prompt for rank-deciders
- Add confuser pair extraction

Task 5.2: E1P Backend
- Create E1P schema
- Build generation from multiple Micro-CRNs
- Implement system-level aggregation
- Add error pattern inclusion

Task 5.3: Generation UI
- Build Micro-CRN preview component
- Create E1P generation flow
- Add editing capability
- Implement markdown rendering
```

### Sprint 6: Chat Interface (Days 12-13)
```
Task 6.1: Chat Backend
- Create chat session schema
- Implement message handling
- Add action routing (generate-anki, etc.)
- Build rate limiting middleware
- Add audit logging

Task 6.2: Chat UI
- Build chat window component
- Implement message bubbles
- Add action buttons
- Create provider selector
- Handle streaming responses

Task 6.3: Action Integration
- Connect "Generate Anki" to anki service
- Connect "Generate Micro-CRN" to CRN service
- Add "Generate Mnemonics" action
- Implement output preview in chat
```

### Sprint 7: Tests Module + Polish (Days 14-15)
```
Task 7.1: Tests Backend
- Create test schema and routes
- Implement subject-wise analysis
- Build patch task generator
- Add mini-test linking to topics

Task 7.2: Tests UI
- Build test entry form
- Create analysis dashboard
- Implement patch task checklist
- Add score visualizations

Task 7.3: Final Polish
- Add loading states everywhere
- Implement error boundaries
- Add offline detection
- Performance optimization
- Mobile responsiveness check
```

### Sprint 8: Deployment (Day 16)
```
Task 8.1: Backend Deployment
- Create Dockerfile
- Set up Cloud Run service
- Configure environment variables
- Set up domain/SSL

Task 8.2: Frontend Deployment
- Configure Firebase Hosting
- Set up build pipeline
- Configure environment
- Test production build

Task 8.3: Documentation
- Write README with setup steps
- Document API endpoints
- Create seed data script
- Record demo video
```

---

## Next Steps

I'll now begin implementing this system, starting with Sprint 1. Would you like me to proceed with the full implementation?
