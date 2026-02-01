import { z } from 'zod';

// ---- Common Schemas ----

export const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (YYYY-MM-DD)');
export const isoDateSchema = z.string().datetime({ message: 'Invalid ISO date format' });

// ---- Topic Schemas ----

export const topicPrioritySchema = z.enum(['critical', 'high', 'medium', 'low']);
export const topicStatusSchema = z.enum(['backlog', 'in-progress', 'review', 'closed']);

export const createTopicSchema = z.object({
  name: z.string().min(1).max(200),
  subject: z.string().min(1).max(100),
  system: z.string().min(1).max(100),
  tags: z.array(z.string()).optional().default([]),
  priority: topicPrioritySchema.optional().default('medium'),
  dueDate: isoDateSchema.optional(),
});

export const updateTopicSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  subject: z.string().min(1).max(100).optional(),
  system: z.string().min(1).max(100).optional(),
  tags: z.array(z.string()).optional(),
  priority: topicPrioritySchema.optional(),
  status: topicStatusSchema.optional(),
  dueDate: isoDateSchema.nullable().optional(),
});

export const checklistItemSchema = z.enum([
  'notesPass',
  'timedQs',
  'mistakeList',
  'ankiExport',
  'microCrn',
  'e1p',
  'miniTest',
]);

export const updateChecklistSchema = z.object({
  item: checklistItemSchema,
  done: z.boolean(),
  linkedId: z.string().optional(),
  count: z.number().int().min(0).optional(),
});

// ---- QBank Schemas ----

export const sessionTypeSchema = z.enum(['timed', 'practice', 'review']);

export const errorTypesSchema = z.object({
  conceptGap: z.number().int().min(0),
  executionError: z.number().int().min(0),
  careless: z.number().int().min(0),
  timing: z.number().int().min(0),
  trapFell: z.number().int().min(0),
});

export const createSessionSchema = z.object({
  topicId: z.string().min(1),
  questionCount: z.number().int().min(1).max(500),
  correctCount: z.number().int().min(0),
  timeSpent: z.number().int().min(0), // seconds
  wrongNotes: z.array(z.string()).optional().default([]),
  guessedNotes: z.array(z.string()).optional().default([]),
  errorTypes: errorTypesSchema,
  sessionType: sessionTypeSchema,
  source: z.string().min(1).max(100),
}).refine(data => data.correctCount <= data.questionCount, {
  message: 'Correct count cannot exceed question count',
  path: ['correctCount'],
});

export const sessionQuerySchema = z.object({
  topicId: z.string().optional(),
  startDate: dateStringSchema.optional(),
  endDate: dateStringSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

// ---- Anki Schemas ----

export const ankiSourceTypeSchema = z.enum(['mistake-list', 'notes', 'micro-crn', 'manual']);

export const generateAnkiSchema = z.object({
  topicId: z.string().min(1),
  sourceText: z.string().min(10).max(50000),
  sourceType: ankiSourceTypeSchema,
  options: z.object({
    includeReverse: z.boolean().optional().default(true),
    maxCardsPerConcept: z.number().int().min(1).max(10).optional().default(5),
  }).optional(),
});

export const validateAnkiSchema = z.object({
  csvContent: z.string().min(1),
});

// ---- Chat Schemas ----

export const llmProviderSchema = z.enum(['openai', 'anthropic', 'gemini']);
export const chatActionSchema = z.enum([
  'generate-anki',
  'generate-micro-crn',
  'generate-e1p',
  'generate-mnemonic',
]);

export const createChatSessionSchema = z.object({
  title: z.string().max(200).optional(),
  linkedTopicId: z.string().optional(),
});

export const sendMessageSchema = z.object({
  content: z.string().min(1).max(20000),
  action: chatActionSchema.optional(),
  context: z.object({
    topicId: z.string().optional(),
    wrongList: z.array(z.string()).optional(),
    sessionIds: z.array(z.string()).optional(),
  }).optional(),
});

// ---- Micro-CRN Schemas ----

export const microCrnSourceSchema = z.enum(['mistakes', 'notes', 'chat']);

export const generateMicroCrnSchema = z.object({
  topicId: z.string().min(1),
  sourceType: microCrnSourceSchema,
  sourceContent: z.string().max(50000).optional(),
  sessionIds: z.array(z.string()).optional(),
});

// ---- E1P Schemas ----

export const generateE1pSchema = z.object({
  system: z.string().min(1).max(100),
  topicIds: z.array(z.string()).min(1),
  microCrnIds: z.array(z.string()).optional(),
});

// ---- Test Schemas ----

export const testTypeSchema = z.enum(['gt', 'subject-test', 'mini-test', 'fmge-mock']);
export const patchTaskStatusSchema = z.enum(['pending', 'done']);

export const subjectScoreSchema = z.object({
  subject: z.string().min(1),
  total: z.number().int().min(0),
  correct: z.number().int().min(0),
});

export const createTestSchema = z.object({
  testType: testTypeSchema,
  testName: z.string().min(1).max(200),
  testDate: dateStringSchema,
  source: z.string().min(1).max(100),
  totalQuestions: z.number().int().min(1),
  attempted: z.number().int().min(0),
  correct: z.number().int().min(0),
  subjectScores: z.array(subjectScoreSchema).optional(),
  linkedTopicId: z.string().optional(),
}).refine(data => data.attempted <= data.totalQuestions, {
  message: 'Attempted cannot exceed total questions',
}).refine(data => data.correct <= data.attempted, {
  message: 'Correct cannot exceed attempted',
});

export const updatePatchTaskSchema = z.object({
  taskIndex: z.number().int().min(0),
  status: patchTaskStatusSchema,
});

// Type exports
export type CreateTopicInput = z.infer<typeof createTopicSchema>;
export type UpdateTopicInput = z.infer<typeof updateTopicSchema>;
export type UpdateChecklistInput = z.infer<typeof updateChecklistSchema>;
export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type SessionQueryInput = z.infer<typeof sessionQuerySchema>;
export type GenerateAnkiInput = z.infer<typeof generateAnkiSchema>;
export type ValidateAnkiInput = z.infer<typeof validateAnkiSchema>;
export type CreateChatSessionInput = z.infer<typeof createChatSessionSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type GenerateMicroCrnInput = z.infer<typeof generateMicroCrnSchema>;
export type GenerateE1pInput = z.infer<typeof generateE1pSchema>;
export type CreateTestInput = z.infer<typeof createTestSchema>;
export type UpdatePatchTaskInput = z.infer<typeof updatePatchTaskSchema>;
