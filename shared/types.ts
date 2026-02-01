// ============================================
// INI-CET Prep App - Shared Type Definitions
// ============================================

// ---- User Types ----
export interface UserSettings {
  llmProvider: LLMProvider;
  dailyGoal: number;
  weekPattern: WeekPattern;
}

export type LLMProvider = 'openai' | 'anthropic' | 'gemini';

export interface WeekPattern {
  mon: DayType;
  tue: DayType;
  wed: DayType;
  thu: DayType;
  fri: DayType;
  sat: DayType;
  sun: DayType;
}

export type DayType = 'build' | 'maintenance' | 'half' | 'test' | 'analysis';

export interface UserStats {
  totalQs: number;
  totalSessions: number;
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string; // YYYY-MM-DD
}

export interface User {
  uid: string;
  email: string;
  displayName: string;
  createdAt: Date;
  settings: UserSettings;
  stats: UserStats;
}

// ---- Topic Types ----
export type TopicPriority = 'critical' | 'high' | 'medium' | 'low';
export type TopicStatus = 'backlog' | 'in-progress' | 'review' | 'closed';

export interface ChecklistItem {
  done: boolean;
  completedAt: Date | null;
}

export interface TopicChecklist {
  notesPass: ChecklistItem;
  timedQs: ChecklistItem & { sessionId: string | null };
  mistakeList: ChecklistItem & { count: number };
  ankiExport: ChecklistItem & { exportId: string | null };
  microCrn: ChecklistItem & { docId: string | null };
  e1p: ChecklistItem & { docId: string | null };
  miniTest: ChecklistItem & { testId: string | null };
}

export interface ClosureRequirements {
  timedQsDone: boolean;
  mistakesCaptured: boolean;
  ankiGenerated: boolean;
  microCrnGenerated: boolean;
  miniTestPassed: boolean;
}

export interface ReviewSchedule {
  r2Day: Date | null;
  r7Day: Date | null;
  lastReviewed: Date | null;
}

export interface TopicStats {
  totalQs: number;
  accuracy: number;
  avgTimePerQ: number;
  conceptGaps: number;
  executionErrors: number;
}

export interface Topic {
  id: string;
  name: string;
  subject: string;
  system: string;
  tags: string[];
  priority: TopicPriority;
  status: TopicStatus;
  dueDate: Date | null;
  checklist: TopicChecklist;
  closureRequirements: ClosureRequirements;
  reviewSchedule: ReviewSchedule;
  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
  stats: TopicStats;
}

export interface CreateTopicInput {
  name: string;
  subject: string;
  system: string;
  tags?: string[];
  priority?: TopicPriority;
  dueDate?: string;
}

export interface UpdateTopicInput {
  name?: string;
  subject?: string;
  system?: string;
  tags?: string[];
  priority?: TopicPriority;
  status?: TopicStatus;
  dueDate?: string | null;
}

export interface ChecklistUpdateInput {
  item: keyof TopicChecklist;
  done: boolean;
  linkedId?: string;
  count?: number;
}

// ---- QBank Types ----
export type SessionType = 'timed' | 'practice' | 'review';

export interface ErrorTypes {
  conceptGap: number;
  executionError: number;
  careless: number;
  timing: number;
  trapFell: number;
}

export interface QBankSession {
  id: string;
  topicId: string;
  topicName: string;
  questionCount: number;
  correctCount: number;
  accuracy: number;
  timeSpent: number;
  avgTimePerQ: number;
  wrongNotes: string[];
  guessedNotes: string[];
  errorTypes: ErrorTypes;
  sessionDate: string;
  sessionType: SessionType;
  source: string;
  createdAt: Date;
}

export interface CreateSessionInput {
  topicId: string;
  questionCount: number;
  correctCount: number;
  timeSpent: number;
  wrongNotes?: string[];
  guessedNotes?: string[];
  errorTypes: ErrorTypes;
  sessionType: SessionType;
  source: string;
}

// ---- Anki Types ----
export type AnkiSourceType = 'mistake-list' | 'notes' | 'micro-crn' | 'manual';

export interface AnkiCard {
  front: string;
  back: string;
  extra: string;
  tags: string;
}

export interface AnkiValidationError {
  line: number;
  error: string;
}

export interface AnkiValidationWarning {
  line: number;
  warning: string;
}

export interface AnkiValidationResult {
  isValid: boolean;
  errors: AnkiValidationError[];
  warnings: AnkiValidationWarning[];
  cardCount: number;
}

export interface AnkiExport {
  id: string;
  topicId: string;
  topicName: string;
  csvContent: string;
  cardCount: number;
  isValid: boolean;
  validationErrors: string[];
  sourceText: string;
  sourceType: AnkiSourceType;
  createdAt: Date;
  downloadCount: number;
  lastDownloadedAt: Date | null;
}

export interface GenerateAnkiInput {
  topicId: string;
  sourceText: string;
  sourceType: AnkiSourceType;
  options?: {
    includeReverse?: boolean;
    maxCardsPerConcept?: number;
  };
}

// ---- Micro-CRN Types ----
export type MicroCRNSource = 'mistakes' | 'notes' | 'chat';

export interface ConfuserPair {
  item1: string;
  item2: string;
  discriminator: string;
}

export interface MicroCRNContent {
  rankDeciders: string[];
  confuserPairs: ConfuserPair[];
  traps: string[];
  mustRecallCutoffs: string[];
}

export interface MicroCRN {
  id: string;
  topicId: string;
  topicName: string;
  content: MicroCRNContent;
  markdown: string;
  generatedFrom: MicroCRNSource;
  sourceSessionIds: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface GenerateMicroCRNInput {
  topicId: string;
  sourceType: MicroCRNSource;
  sourceContent?: string;
  sessionIds?: string[];
}

// ---- Emergency One-Pager Types ----
export interface EmergencyOnePager {
  id: string;
  system: string;
  topics: string[];
  content: string;
  microCrnIds: string[];
  errorPatterns: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface GenerateE1PInput {
  system: string;
  topicIds: string[];
  microCrnIds?: string[];
}

// ---- Test Types ----
export type TestType = 'gt' | 'subject-test' | 'mini-test' | 'fmge-mock';
export type PatchTaskStatus = 'pending' | 'done';
export type PatchAction = 'review' | 'redo-qs' | 'anki-export';

export interface SubjectScore {
  subject: string;
  total: number;
  correct: number;
  accuracy: number;
}

export interface PatchTask {
  topic: string;
  action: PatchAction;
  status: PatchTaskStatus;
}

export interface Test {
  id: string;
  testType: TestType;
  testName: string;
  testDate: string;
  source: string;
  totalQuestions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  subjectScores: SubjectScore[];
  weakAreas: string[];
  patchTasks: PatchTask[];
  linkedTopicId: string | null;
  createdAt: Date;
}

export interface CreateTestInput {
  testType: TestType;
  testName: string;
  testDate: string;
  source: string;
  totalQuestions: number;
  attempted: number;
  correct: number;
  subjectScores?: SubjectScore[];
  linkedTopicId?: string;
}

// ---- Chat Types ----
export type ChatAction = 'generate-anki' | 'generate-micro-crn' | 'generate-e1p' | 'generate-mnemonic';
export type MessageRole = 'user' | 'assistant';

export interface ChatMessage {
  role: MessageRole;
  content: string;
  timestamp: Date;
  action?: ChatAction;
  outputId?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  linkedTopicId: string | null;
  llmProvider: LLMProvider;
  createdAt: Date;
  updatedAt: Date;
}

export interface SendMessageInput {
  content: string;
  action?: ChatAction;
  context?: {
    topicId?: string;
    wrongList?: string[];
    sessionIds?: string[];
  };
}

export interface ChatOutput {
  type: string;
  id: string;
  preview: string;
}

// ---- Mnemonic Types ----
export type MnemonicSource = 'generated' | 'manual';

export interface Mnemonic {
  id: string;
  topicId: string | null;
  tags: string[];
  content: string;
  explanation: string;
  targetConcept: string;
  createdAt: Date;
  source: MnemonicSource;
}

// ---- Analytics Types ----
export interface DailyQs {
  date: string;
  count: number;
  accuracy: number;
}

export interface RollingAccuracy {
  '7day': number;
  '30day': number;
  allTime: number;
}

export interface WeakTopic {
  topicId: string;
  name: string;
  accuracy: number;
  qCount: number;
}

export interface OpenLoop {
  topicId: string;
  name: string;
  missing: string[];
}

export interface DashboardAnalytics {
  dailyQs: DailyQs[];
  rollingAccuracy: RollingAccuracy;
  weakestTopics: WeakTopic[];
  errorDistribution: ErrorTypes;
  streaks: {
    current: number;
    longest: number;
  };
  openLoops: OpenLoop[];
}

export interface TopicAnalytics {
  sessions: QBankSession[];
  accuracyTrend: Array<{ date: string; accuracy: number }>;
  errorBreakdown: ErrorTypes;
  timeAnalysis: {
    avgPerQ: number;
    trend: 'improving' | 'stable' | 'declining';
  };
}

// ---- Audit Log Types ----
export interface AuditLog {
  id: string;
  userId: string;
  action: string;
  details: Record<string, unknown>;
  llmProvider?: string;
  tokenCount?: number;
  timestamp: Date;
}

// ---- API Response Types ----
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

// ---- Subjects & Systems Constants ----
export const MEDICAL_SUBJECTS = [
  'Anatomy',
  'Physiology',
  'Biochemistry',
  'Pathology',
  'Pharmacology',
  'Microbiology',
  'Forensic Medicine',
  'Community Medicine',
  'Medicine',
  'Surgery',
  'Obstetrics & Gynecology',
  'Pediatrics',
  'Ophthalmology',
  'ENT',
  'Dermatology',
  'Psychiatry',
  'Orthopedics',
  'Radiology',
  'Anesthesia',
] as const;

export const BODY_SYSTEMS = [
  'CVS',
  'Respiratory',
  'GIT',
  'Hepatobiliary',
  'Renal',
  'Nervous',
  'Musculoskeletal',
  'Endocrine',
  'Hematology',
  'Reproductive',
  'Integumentary',
  'Immunology',
  'General',
] as const;

export const QBANK_SOURCES = [
  'Marrow',
  'PrepLadder',
  'DAMS',
  'Bhatia',
  'DBMCI',
  'Custom',
] as const;

export type MedicalSubject = typeof MEDICAL_SUBJECTS[number];
export type BodySystem = typeof BODY_SYSTEMS[number];
export type QBankSource = typeof QBANK_SOURCES[number];

// ---- Schedule Types ----
export type SchedulePhaseType = 'mechanism' | 'clinical' | 'sniper' | 'revision' | 'gt-phase';
export type StudyBlockStatus = 'pending' | 'in-progress' | 'completed' | 'skipped';
export type DayTaskType = 'study' | 'revision' | 'test' | 'gt' | 'rest' | 'analysis';
export type TaskStatus = 'pending' | 'in-progress' | 'completed' | 'partial' | 'skipped';

export interface StudyBlock {
  id: string;
  name: string;
  subjects: string[];
  systems?: string[];
  startDate: string; // YYYY-MM-DD
  endDate: string;
  durationDays: number;
  phase: SchedulePhaseType;
  priority: 'critical' | 'high' | 'medium' | 'low';
  status: StudyBlockStatus;
  notes?: string;
  linkedTopicIds?: string[];
}

export interface DayTask {
  id: string;
  title: string;
  type: DayTaskType;
  subject?: string;
  system?: string;
  blockId?: string;
  estimatedHours: number;
  actualHours?: number;
  status: TaskStatus;
  priority: number; // 1-5, 1 being highest
  notes?: string;
  linkedTopicId?: string;
}

export interface ScheduleDay {
  date: string; // YYYY-MM-DD
  dayType: DayType;
  tasks: DayTask[];
  targetHours: number;
  actualHours: number;
  completionPercentage: number;
  notes?: string;
  isTestDay: boolean;
  testType?: 'swt' | 'mini-gt' | 'gt';
}

export interface SchedulePhase {
  id: string;
  name: string;
  type: SchedulePhaseType;
  description: string;
  startDate: string;
  endDate: string;
  blocks: StudyBlock[];
  goal: string;
}

export interface StudySchedule {
  id: string;
  name: string;
  examDate: string; // YYYY-MM-DD
  examName: string;
  startDate: string;
  phases: SchedulePhase[];
  weekPattern: WeekPattern;
  dailyTargetHours: number;
  revisionIntervals: number[]; // e.g., [2, 7, 21] for day 2, 7, 21 revisions
  deprioritizedSubjects: string[];
  prioritizedSubjects: string[];
  createdAt: Date;
  updatedAt: Date;
  isActive: boolean;
}

export interface DailyPlan {
  date: string;
  schedule: ScheduleDay;
  aiSuggestions?: string[];
  motivationalNote?: string;
  dueRevisions: Array<{
    topicId: string;
    topicName: string;
    lastStudied: string;
    revisionType: 'r2' | 'r7' | 'r21' | 'r30';
  }>;
  upcomingTests?: Array<{
    date: string;
    type: string;
    subjects: string[];
  }>;
}

export interface ScheduleStats {
  totalDays: number;
  daysCompleted: number;
  daysRemaining: number;
  blocksCompleted: number;
  totalBlocks: number;
  overallProgress: number;
  currentStreak: number;
  averageHoursPerDay: number;
  onTrack: boolean;
  behindByDays?: number;
}

export interface CreateScheduleInput {
  name: string;
  examDate: string;
  examName: string;
  startDate?: string;
  dailyTargetHours?: number;
  weekPattern?: WeekPattern;
  revisionIntervals?: number[];
  deprioritizedSubjects?: string[];
  prioritizedSubjects?: string[];
}

export interface ImportScheduleInput {
  rawScheduleText: string;
  examDate: string;
  examName: string;
  startDate?: string;
}

export interface GenerateDailyPlanInput {
  date: string;
  includeAiSuggestions?: boolean;
}

export interface UpdateDayTaskInput {
  taskId: string;
  status?: TaskStatus;
  actualHours?: number;
  notes?: string;
}

export interface AIDailyBriefing {
  date: string;
  greeting: string;
  todaysFocus: string[];
  priorityTasks: DayTask[];
  revisionsDue: string[];
  motivationalMessage: string;
  examCountdown: number;
  progressSummary: string;
  warnings?: string[];
  tips?: string[];
}
