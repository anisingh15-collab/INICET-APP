import { Router } from 'express';
import { asyncHandler, NotFoundError, BadRequestError } from '../middleware/errorHandler';
import { getUserSubcollection, Timestamp, getFirestore } from '../config/firebase-admin';
import { getProvider } from '../llm/provider';
import { llmRateLimiter } from '../middleware/rateLimit';
import { z } from 'zod';

const router = Router();

// Validation schemas
const createScheduleSchema = z.object({
  name: z.string().min(1),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  examName: z.string().min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dailyTargetHours: z.number().min(1).max(16).optional(),
  weekPattern: z.object({
    mon: z.enum(['build', 'maintenance', 'half', 'test', 'analysis']),
    tue: z.enum(['build', 'maintenance', 'half', 'test', 'analysis']),
    wed: z.enum(['build', 'maintenance', 'half', 'test', 'analysis']),
    thu: z.enum(['build', 'maintenance', 'half', 'test', 'analysis']),
    fri: z.enum(['build', 'maintenance', 'half', 'test', 'analysis']),
    sat: z.enum(['build', 'maintenance', 'half', 'test', 'analysis']),
    sun: z.enum(['build', 'maintenance', 'half', 'test', 'analysis']),
  }).optional(),
  revisionIntervals: z.array(z.number()).optional(),
  deprioritizedSubjects: z.array(z.string()).optional(),
  prioritizedSubjects: z.array(z.string()).optional(),
});

const importScheduleSchema = z.object({
  rawScheduleText: z.string().min(10),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  examName: z.string().min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const updateDayTaskSchema = z.object({
  taskId: z.string(),
  status: z.enum(['pending', 'in-progress', 'completed', 'partial', 'skipped']).optional(),
  actualHours: z.number().min(0).optional(),
  notes: z.string().optional(),
});

// GET /api/schedule - Get active schedule
router.get('/', asyncHandler(async (req, res) => {
  const userId = req.userId!;

  const schedulesRef = getUserSubcollection(userId, 'schedules');
  const activeSnapshot = await schedulesRef
    .where('isActive', '==', true)
    .limit(1)
    .get();

  if (activeSnapshot.empty) {
    return res.json({ success: true, data: null });
  }

  const doc = activeSnapshot.docs[0];
  const schedule = { id: doc.id, ...doc.data() };

  res.json({ success: true, data: schedule });
}));

// GET /api/schedule/all - Get all schedules
router.get('/all', asyncHandler(async (req, res) => {
  const userId = req.userId!;

  const schedulesRef = getUserSubcollection(userId, 'schedules');
  const snapshot = await schedulesRef.orderBy('createdAt', 'desc').get();

  const schedules = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  }));

  res.json({ success: true, data: schedules });
}));

// GET /api/schedule/stats - Get schedule statistics (MUST be before /:id)
router.get('/stats', asyncHandler(async (req, res) => {
  const userId = req.userId!;

  // Get active schedule
  const schedulesRef = getUserSubcollection(userId, 'schedules');
  const activeSnapshot = await schedulesRef.where('isActive', '==', true).limit(1).get();

  if (activeSnapshot.empty) {
    return res.json({ success: true, data: null });
  }

  const schedule = activeSnapshot.docs[0].data();
  const today = new Date().toISOString().split('T')[0];

  // Calculate stats
  const startDate = new Date(schedule.startDate);
  const examDate = new Date(schedule.examDate);
  const todayDate = new Date(today);

  const totalDays = Math.ceil((examDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  const daysCompleted = Math.ceil((todayDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  const daysRemaining = Math.ceil((examDate.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24));

  // Count completed blocks
  let blocksCompleted = 0;
  let totalBlocks = 0;
  for (const phase of schedule.phases || []) {
    for (const block of phase.blocks || []) {
      totalBlocks++;
      if (block.status === 'completed') {
        blocksCompleted++;
      }
    }
  }

  // Get daily plans to calculate average hours
  const dailyPlansRef = getUserSubcollection(userId, 'dailyPlans');
  const plansSnapshot = await dailyPlansRef.get();
  const totalActualHours = plansSnapshot.docs.reduce((sum, doc) => sum + (doc.data().actualHours || 0), 0);
  const averageHoursPerDay = plansSnapshot.docs.length > 0 ? totalActualHours / plansSnapshot.docs.length : 0;

  const overallProgress = totalDays > 0 ? Math.round((daysCompleted / totalDays) * 100) : 0;
  const blockProgress = totalBlocks > 0 ? Math.round((blocksCompleted / totalBlocks) * 100) : 0;

  // Determine if on track
  const expectedBlockProgress = overallProgress;
  const behindByDays = blockProgress < expectedBlockProgress ? Math.round((expectedBlockProgress - blockProgress) * totalDays / 100) : 0;

  res.json({
    success: true,
    data: {
      totalDays,
      daysCompleted: Math.max(0, daysCompleted),
      daysRemaining: Math.max(0, daysRemaining),
      blocksCompleted,
      totalBlocks,
      overallProgress,
      blockProgress,
      averageHoursPerDay: Math.round(averageHoursPerDay * 10) / 10,
      onTrack: blockProgress >= expectedBlockProgress - 10,
      behindByDays: behindByDays > 0 ? behindByDays : undefined,
      examDate: schedule.examDate,
      examName: schedule.examName,
    },
  });
}));

// GET /api/schedule/:id - Get specific schedule (MUST be after /all and /stats)
router.get('/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;

  const scheduleRef = getUserSubcollection(userId, 'schedules').doc(id);
  const doc = await scheduleRef.get();

  if (!doc.exists) {
    throw NotFoundError('Schedule not found');
  }

  res.json({ success: true, data: { id: doc.id, ...doc.data() } });
}));

// POST /api/schedule - Create new schedule
router.post('/', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const input = createScheduleSchema.parse(req.body);

  const now = Timestamp.now();
  const startDate = input.startDate || new Date().toISOString().split('T')[0];

  // Deactivate any existing active schedules
  const schedulesRef = getUserSubcollection(userId, 'schedules');
  const activeSnapshot = await schedulesRef.where('isActive', '==', true).get();
  const batch = getFirestore().batch();
  activeSnapshot.docs.forEach(doc => {
    batch.update(doc.ref, { isActive: false, updatedAt: now });
  });

  const scheduleData = {
    name: input.name,
    examDate: input.examDate,
    examName: input.examName,
    startDate,
    phases: [],
    weekPattern: input.weekPattern || {
      mon: 'build',
      tue: 'build',
      wed: 'build',
      thu: 'build',
      fri: 'build',
      sat: 'half',
      sun: 'test',
    },
    dailyTargetHours: input.dailyTargetHours || 8,
    revisionIntervals: input.revisionIntervals || [2, 7, 21],
    deprioritizedSubjects: input.deprioritizedSubjects || [],
    prioritizedSubjects: input.prioritizedSubjects || [],
    createdAt: now,
    updatedAt: now,
    isActive: true,
  };

  const docRef = schedulesRef.doc();
  batch.set(docRef, scheduleData);
  await batch.commit();

  res.json({
    success: true,
    data: { id: docRef.id, ...scheduleData },
  });
}));

// POST /api/schedule/import - Import and parse a schedule using AI
router.post('/import', llmRateLimiter, asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const input = importScheduleSchema.parse(req.body);

  const provider = getProvider();

  // Get current date for context
  const today = new Date();
  const currentDateStr = today.toISOString().split('T')[0];
  const currentYear = today.getFullYear();

  const systemPrompt = `You are an expert medical exam preparation planner. Parse the given study schedule and convert it into a structured JSON format.

CRITICAL DATE CONTEXT:
- TODAY'S DATE: ${currentDateStr}
- CURRENT YEAR: ${currentYear}
- All dates MUST be in ${currentYear} or later (never use past years like 2025 if we're in 2026)
- If the schedule mentions months without years, use the appropriate year based on today's date
- Ensure start dates are on or after today: ${currentDateStr}

OUTPUT FORMAT (JSON only, no markdown):
{
  "phases": [
    {
      "name": "Phase Name",
      "type": "mechanism|clinical|sniper|revision|gt-phase",
      "description": "Brief description",
      "startDate": "YYYY-MM-DD",
      "endDate": "YYYY-MM-DD",
      "goal": "Phase goal",
      "blocks": [
        {
          "name": "Block Name (e.g., General Pathology & Hematology)",
          "subjects": ["Pathology", "Hematology"],
          "systems": ["Hematology", "General"],
          "startDate": "YYYY-MM-DD",
          "endDate": "YYYY-MM-DD",
          "durationDays": 10,
          "priority": "critical|high|medium|low",
          "notes": "Any specific focus areas",
          "dailyHours": 6,
          "weeklyBufferDays": 1
        }
      ]
    }
  ],
  "deprioritizedSubjects": ["Subject1", "Subject2"],
  "prioritizedSubjects": ["Subject1", "Subject2"],
  "testingSchedule": {
    "weeklyTests": "Sunday SWT",
    "gtSchedule": "Description of GT schedule"
  },
  "bufferDays": {
    "weeklyBuffer": "Saturday",
    "monthlyBuffer": "Last day of each month",
    "purpose": "Catch-up and revision"
  }
}

RULES:
1. TODAY is ${currentDateStr} - all dates must be ${currentYear} or later
2. Exam date: ${input.examDate}
3. Start date: ${input.startDate || currentDateStr}
4. Calculate actual dates for each block starting from the start date
5. Include buffer days for catch-up (typically 1 day per week)
6. Identify priority subjects and deprioritized subjects
7. Extract testing patterns (SWT, Mini-GT, GT schedules)
8. Return ONLY valid JSON, no explanations`;

  const userPrompt = `Parse this study schedule for ${input.examName} (Exam Date: ${input.examDate}).

IMPORTANT: Today is ${currentDateStr}. Use ${currentYear} for all dates.

${input.rawScheduleText}

Return the structured JSON representation.`;

  const completion = await provider.generateCompletion({
    systemPrompt,
    userPrompt,
    maxTokens: 4096,
    temperature: 0.2,
  });

  let parsedSchedule;
  try {
    // Extract JSON from response (handle potential markdown wrapping)
    let jsonContent = completion.content;
    const jsonMatch = jsonContent.match(/```(?:json)?\n?([\s\S]*?)```/);
    if (jsonMatch) {
      jsonContent = jsonMatch[1];
    }
    parsedSchedule = JSON.parse(jsonContent.trim());
  } catch (e) {
    throw BadRequestError('Failed to parse schedule. Please try reformatting.');
  }

  // Create the schedule in database
  const now = Timestamp.now();
  const startDate = input.startDate || new Date().toISOString().split('T')[0];

  // Deactivate existing active schedules
  const schedulesRef = getUserSubcollection(userId, 'schedules');
  const activeSnapshot = await schedulesRef.where('isActive', '==', true).get();
  const batch = getFirestore().batch();
  activeSnapshot.docs.forEach(doc => {
    batch.update(doc.ref, { isActive: false, updatedAt: now });
  });

  // Add IDs to phases and blocks
  const phasesWithIds = (parsedSchedule.phases || []).map((phase: any, pIdx: number) => ({
    id: `phase-${pIdx + 1}`,
    ...phase,
    blocks: (phase.blocks || []).map((block: any, bIdx: number) => ({
      id: `phase-${pIdx + 1}-block-${bIdx + 1}`,
      status: 'pending',
      ...block,
    })),
  }));

  const scheduleData = {
    name: `${input.examName} Prep Schedule`,
    examDate: input.examDate,
    examName: input.examName,
    startDate,
    phases: phasesWithIds,
    weekPattern: {
      mon: 'build',
      tue: 'build',
      wed: 'build',
      thu: 'build',
      fri: 'build',
      sat: 'half',
      sun: 'test',
    },
    dailyTargetHours: 8,
    revisionIntervals: [2, 7, 21],
    deprioritizedSubjects: parsedSchedule.deprioritizedSubjects || [],
    prioritizedSubjects: parsedSchedule.prioritizedSubjects || [],
    testingSchedule: parsedSchedule.testingSchedule || {},
    createdAt: now,
    updatedAt: now,
    isActive: true,
  };

  const docRef = schedulesRef.doc();
  batch.set(docRef, scheduleData);
  await batch.commit();

  res.json({
    success: true,
    data: {
      schedule: { id: docRef.id, ...scheduleData },
      parsed: parsedSchedule,
      tokenCount: completion.tokenCount,
    },
  });
}));

// POST /api/schedule/:id/extend - Extend schedule to new exam date with AI
router.post('/:id/extend', llmRateLimiter, asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;
  const { newExamDate, additionalInstructions } = req.body;

  if (!newExamDate) {
    throw BadRequestError('newExamDate is required');
  }

  const scheduleRef = getUserSubcollection(userId, 'schedules').doc(id);
  const doc = await scheduleRef.get();

  if (!doc.exists) {
    throw NotFoundError('Schedule not found');
  }

  const existingSchedule = doc.data()!;

  const provider = getProvider();

  const systemPrompt = `You are an expert medical exam preparation planner. Extend the existing study schedule to a new exam date.

EXISTING SCHEDULE:
${JSON.stringify(existingSchedule.phases, null, 2)}

Original Exam Date: ${existingSchedule.examDate}
New Exam Date: ${newExamDate}

EXTENSION RULES:
1. Keep the existing phases as-is up to the original exam date
2. Add new phases for the extended period:
   - "REVISION PHASE": Systematic revision of all covered topics
   - "GT PHASE": Intensive grand tests (2 per week) with analysis
   - "FINAL SPRINT": Last 2 weeks before exam
3. Include spaced repetition for weak areas
4. Add more GT opportunities
5. Plan for exam-day strategy sessions

OUTPUT FORMAT (JSON only):
{
  "extendedPhases": [
    {
      "name": "Phase Name",
      "type": "revision|gt-phase",
      "description": "...",
      "startDate": "YYYY-MM-DD",
      "endDate": "YYYY-MM-DD",
      "goal": "...",
      "blocks": [...]
    }
  ],
  "revisedTestingSchedule": {
    "gtsPerWeek": 2,
    "analysisTime": "1 day after each GT",
    "finalWeekStrategy": "..."
  },
  "recommendations": ["...", "..."]
}`;

  const userPrompt = `Extend this ${existingSchedule.examName} schedule from ${existingSchedule.examDate} to ${newExamDate}.

${additionalInstructions ? `Additional Instructions: ${additionalInstructions}` : ''}

Focus on:
1. Adding revision phases for covered subjects
2. Intensive GT practice
3. Weak area targeting
4. Exam strategy preparation`;

  const completion = await provider.generateCompletion({
    systemPrompt,
    userPrompt,
    maxTokens: 4096,
    temperature: 0.3,
  });

  let extensionPlan;
  try {
    let jsonContent = completion.content;
    const jsonMatch = jsonContent.match(/```(?:json)?\n?([\s\S]*?)```/);
    if (jsonMatch) {
      jsonContent = jsonMatch[1];
    }
    extensionPlan = JSON.parse(jsonContent.trim());
  } catch (e) {
    throw BadRequestError('Failed to generate extension plan');
  }

  // Add IDs to new phases
  const existingPhaseCount = existingSchedule.phases.length;
  const extendedPhasesWithIds = (extensionPlan.extendedPhases || []).map((phase: any, pIdx: number) => ({
    id: `phase-${existingPhaseCount + pIdx + 1}`,
    ...phase,
    blocks: (phase.blocks || []).map((block: any, bIdx: number) => ({
      id: `phase-${existingPhaseCount + pIdx + 1}-block-${bIdx + 1}`,
      status: 'pending',
      ...block,
    })),
  }));

  // Update schedule
  const updatedPhases = [...existingSchedule.phases, ...extendedPhasesWithIds];
  const now = Timestamp.now();

  await scheduleRef.update({
    examDate: newExamDate,
    phases: updatedPhases,
    testingSchedule: extensionPlan.revisedTestingSchedule || existingSchedule.testingSchedule,
    updatedAt: now,
  });

  res.json({
    success: true,
    data: {
      extendedPhases: extendedPhasesWithIds,
      recommendations: extensionPlan.recommendations || [],
      tokenCount: completion.tokenCount,
    },
  });
}));

// Helper: Get previous day's incomplete tasks that need rescheduling
async function getCarryoverTasks(userId: string, currentDate: string): Promise<any[]> {
  const dailyPlansRef = getUserSubcollection(userId, 'dailyPlans');
  const yesterday = new Date(currentDate);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().split('T')[0];

  const yesterdayPlan = await dailyPlansRef.doc(yesterdayStr).get();
  if (!yesterdayPlan.exists) return [];

  const plan = yesterdayPlan.data()!;
  const incompleteTasks = (plan.tasks || []).filter((t: any) =>
    t.status === 'pending' || t.status === 'in-progress' || t.status === 'partial'
  );

  return incompleteTasks.map((t: any) => ({
    ...t,
    id: `carryover-${t.id}`,
    isCarryover: true,
    originalDate: yesterdayStr,
    priority: Math.max(1, (t.priority || 2) - 1), // Increase priority for carryover
  }));
}

// Helper: Check if date is a buffer day
function isBufferDay(date: string, weekPattern: any): boolean {
  const dayOfWeek = new Date(date).toLocaleDateString('en-US', { weekday: 'short' }).toLowerCase();
  return weekPattern[dayOfWeek] === 'half' || weekPattern[dayOfWeek] === 'analysis';
}

// Helper: Generate detailed study tasks from block
function generateStudyTasks(block: any, date: string, dayType: string, targetHours: number): any[] {
  const tasks: any[] = [];
  const subjects = block.subjects || [];
  const hoursPerSubject = Math.max(1, Math.floor(targetHours / Math.max(1, subjects.length)));

  // Morning session - Primary subject deep study
  if (subjects[0]) {
    tasks.push({
      id: `task-${date}-morning-study`,
      title: `Deep Study: ${subjects[0]}`,
      description: `Focus on understanding core concepts of ${subjects[0]}`,
      type: 'study',
      subject: subjects[0],
      system: block.systems?.[0],
      blockId: block.id,
      estimatedHours: Math.min(3, hoursPerSubject),
      actualHours: 0,
      status: 'pending',
      priority: 1,
      timeSlot: 'morning',
      subtasks: [
        { id: `${date}-read`, title: 'Read/watch lecture material', done: false },
        { id: `${date}-notes`, title: 'Make concise notes', done: false },
        { id: `${date}-highlight`, title: 'Highlight high-yield points', done: false },
      ],
    });
  }

  // Afternoon session - Practice questions
  tasks.push({
    id: `task-${date}-afternoon-practice`,
    title: `QBank Practice: ${subjects.join(', ')}`,
    description: 'Solve MCQs and analyze mistakes',
    type: 'practice',
    subject: subjects[0],
    blockId: block.id,
    estimatedHours: 2,
    actualHours: 0,
    status: 'pending',
    priority: 2,
    timeSlot: 'afternoon',
    targetQuestions: 50,
    completedQuestions: 0,
    subtasks: [
      { id: `${date}-solve`, title: 'Solve 50 MCQs', done: false },
      { id: `${date}-review`, title: 'Review wrong answers', done: false },
      { id: `${date}-note-mistakes`, title: 'Add mistakes to mistake list', done: false },
    ],
  });

  // Secondary subject if available
  if (subjects[1] && dayType === 'build') {
    tasks.push({
      id: `task-${date}-secondary-study`,
      title: `Study: ${subjects[1]}`,
      description: `Cover key topics in ${subjects[1]}`,
      type: 'study',
      subject: subjects[1],
      blockId: block.id,
      estimatedHours: 2,
      actualHours: 0,
      status: 'pending',
      priority: 3,
      timeSlot: 'afternoon',
      subtasks: [
        { id: `${date}-sec-read`, title: 'Read/watch material', done: false },
        { id: `${date}-sec-notes`, title: 'Quick notes', done: false },
      ],
    });
  }

  // Evening session - Consolidation
  tasks.push({
    id: `task-${date}-evening-consolidate`,
    title: 'Evening Consolidation',
    description: 'Review day\'s learning and prepare Anki cards',
    type: 'consolidation',
    subject: subjects[0],
    blockId: block.id,
    estimatedHours: 1,
    actualHours: 0,
    status: 'pending',
    priority: 4,
    timeSlot: 'evening',
    subtasks: [
      { id: `${date}-anki-review`, title: 'Review Anki cards due', done: false },
      { id: `${date}-add-cards`, title: 'Add new cards from today', done: false },
      { id: `${date}-plan-tomorrow`, title: 'Plan tomorrow\'s focus', done: false },
    ],
  });

  return tasks;
}

// GET /api/schedule/daily/:date - Get daily plan
router.get('/daily/:date', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { date } = req.params;

  // Get active schedule
  const schedulesRef = getUserSubcollection(userId, 'schedules');
  const activeSnapshot = await schedulesRef.where('isActive', '==', true).limit(1).get();

  if (activeSnapshot.empty) {
    return res.json({ success: true, data: null });
  }

  const schedule = { id: activeSnapshot.docs[0].id, ...activeSnapshot.docs[0].data() } as any;

  // Get or create daily plan
  const dailyPlansRef = getUserSubcollection(userId, 'dailyPlans');
  const existingPlan = await dailyPlansRef.doc(date).get();

  if (existingPlan.exists) {
    const planData = existingPlan.data()!;
    // Check if we need to add carryover tasks (only for today)
    const today = new Date().toISOString().split('T')[0];
    if (date === today && !planData.carryoverChecked) {
      const carryoverTasks = await getCarryoverTasks(userId, date);
      if (carryoverTasks.length > 0) {
        const updatedTasks = [...carryoverTasks, ...planData.tasks];
        await dailyPlansRef.doc(date).update({
          tasks: updatedTasks,
          carryoverChecked: true,
          carryoverCount: carryoverTasks.length,
        });
        return res.json({
          success: true,
          data: {
            id: date,
            ...planData,
            tasks: updatedTasks,
            carryoverCount: carryoverTasks.length,
          }
        });
      }
    }
    return res.json({ success: true, data: { id: date, ...planData } });
  }

  // Generate daily plan based on schedule
  const dayOfWeek = new Date(date).toLocaleDateString('en-US', { weekday: 'short' }).toLowerCase();
  const dayKey = dayOfWeek.substring(0, 3) as keyof typeof schedule.weekPattern;
  const dayType = schedule.weekPattern?.[dayKey] || 'build';
  const isBuffer = isBufferDay(date, schedule.weekPattern || {});

  // Find current block based on date
  let currentBlock = null;
  let currentPhase = null;
  for (const phase of schedule.phases || []) {
    for (const block of phase.blocks || []) {
      if (block.startDate <= date && block.endDate >= date) {
        currentBlock = block;
        currentPhase = phase;
        break;
      }
    }
    if (currentBlock) break;
  }

  // Get topics that need revision
  const topicsRef = getUserSubcollection(userId, 'topics');
  const topicsSnapshot = await topicsRef.get();
  const dueRevisions: any[] = [];

  topicsSnapshot.docs.forEach(doc => {
    const topic = doc.data();
    const reviewSchedule = topic.reviewSchedule || {};

    // Check spaced repetition intervals
    ['r2', 'r7', 'r21', 'r30'].forEach(interval => {
      const dueDay = reviewSchedule[`${interval}Day`];
      if (dueDay && dueDay <= date && topic.status !== 'closed') {
        dueRevisions.push({
          topicId: doc.id,
          topicName: topic.name,
          subject: topic.subject,
          lastStudied: reviewSchedule.lastReviewed,
          revisionType: interval,
          priority: interval === 'r2' ? 1 : interval === 'r7' ? 2 : 3,
        });
      }
    });
  });

  // Get carryover tasks from previous day
  const carryoverTasks = await getCarryoverTasks(userId, date);

  // Build tasks based on day type and current block
  let tasks: any[] = [...carryoverTasks];
  const isTestDay = dayType === 'test';
  const targetHours = schedule.dailyTargetHours || 8;

  if (isBuffer) {
    // Buffer day - focus on carryover and revision
    tasks.push({
      id: `task-${date}-buffer-catchup`,
      title: 'Catch-up & Review',
      description: 'Complete any pending tasks and reinforce weak areas',
      type: 'buffer',
      estimatedHours: 4,
      actualHours: 0,
      status: 'pending',
      priority: 1,
      timeSlot: 'morning',
      subtasks: [
        { id: `${date}-pending`, title: 'Complete pending tasks', done: false },
        { id: `${date}-weak`, title: 'Review weak topics', done: false },
        { id: `${date}-mistakes`, title: 'Go through mistake list', done: false },
      ],
    });
  } else if (currentBlock) {
    // Regular study day - generate detailed tasks
    const studyTasks = generateStudyTasks(currentBlock, date, dayType, targetHours);
    tasks.push(...studyTasks);
  }

  // Add revision tasks (sorted by priority)
  dueRevisions
    .sort((a, b) => a.priority - b.priority)
    .slice(0, 5)
    .forEach((rev, idx) => {
      tasks.push({
        id: `task-${date}-revision-${idx}`,
        title: `Revise: ${rev.topicName}`,
        description: `${rev.revisionType.toUpperCase()} revision - Spaced repetition`,
        type: 'revision',
        subject: rev.subject,
        linkedTopicId: rev.topicId,
        estimatedHours: rev.revisionType === 'r2' ? 0.5 : 1,
        actualHours: 0,
        status: 'pending',
        priority: idx + 5,
        revisionType: rev.revisionType,
        subtasks: [
          { id: `${date}-rev-${idx}-recall`, title: 'Active recall attempt', done: false },
          { id: `${date}-rev-${idx}-review`, title: 'Review notes/cards', done: false },
        ],
      });
    });

  // Add test task if test day
  if (isTestDay) {
    tasks.push({
      id: `task-${date}-test-1`,
      title: currentBlock ? `SWT: ${currentBlock.subjects?.join(', ') || 'Mixed'}` : 'Weekly Test',
      description: 'Subject-wise test - Simulate exam conditions',
      type: 'test',
      subject: currentBlock?.subjects?.[0],
      estimatedHours: 3,
      actualHours: 0,
      status: 'pending',
      priority: 1,
      timeSlot: 'morning',
      targetQuestions: 100,
      subtasks: [
        { id: `${date}-test-attempt`, title: 'Complete test', done: false },
        { id: `${date}-test-review`, title: 'Review answers', done: false },
        { id: `${date}-test-analyze`, title: 'Analyze weak areas', done: false },
      ],
    });
  }

  // Calculate total estimated hours
  const totalEstimatedHours = tasks.reduce((sum, t) => sum + (t.estimatedHours || 0), 0);

  const dailyPlan = {
    date,
    dayType,
    isBufferDay: isBuffer,
    tasks,
    targetHours,
    totalEstimatedHours,
    actualHours: 0,
    completionPercentage: 0,
    tasksCompleted: 0,
    totalTasks: tasks.length,
    isTestDay,
    testType: isTestDay ? 'swt' : undefined,
    currentBlock: currentBlock ? {
      id: currentBlock.id,
      name: currentBlock.name,
      subjects: currentBlock.subjects,
      progress: 0,
    } : null,
    currentPhase: currentPhase ? {
      id: currentPhase.id,
      name: currentPhase.name,
      type: currentPhase.type,
    } : null,
    dueRevisions: dueRevisions.slice(0, 10),
    carryoverCount: carryoverTasks.length,
    carryoverChecked: true,
    examCountdown: Math.ceil((new Date(schedule.examDate).getTime() - new Date(date).getTime()) / (1000 * 60 * 60 * 24)),
    createdAt: Timestamp.now(),
    lastUpdated: Timestamp.now(),
  };

  // Save daily plan
  await dailyPlansRef.doc(date).set(dailyPlan);

  res.json({ success: true, data: { id: date, ...dailyPlan } });
}));

// PATCH /api/schedule/daily/:date/task - Update a task
router.patch('/daily/:date/task', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { date } = req.params;
  const input = updateDayTaskSchema.parse(req.body);

  const dailyPlanRef = getUserSubcollection(userId, 'dailyPlans').doc(date);
  const doc = await dailyPlanRef.get();

  if (!doc.exists) {
    throw NotFoundError('Daily plan not found');
  }

  const plan = doc.data()!;
  const taskIndex = plan.tasks.findIndex((t: any) => t.id === input.taskId);

  if (taskIndex === -1) {
    throw NotFoundError('Task not found');
  }

  // Update task
  const updatedTasks = [...plan.tasks];
  updatedTasks[taskIndex] = {
    ...updatedTasks[taskIndex],
    ...(input.status && { status: input.status }),
    ...(input.actualHours !== undefined && { actualHours: input.actualHours }),
    ...(input.notes && { notes: input.notes }),
  };

  // Calculate new completion percentage and actual hours
  const completedTasks = updatedTasks.filter((t: any) => t.status === 'completed').length;
  const totalTasks = updatedTasks.length;
  const completionPercentage = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const actualHours = updatedTasks.reduce((sum: number, t: any) => sum + (t.actualHours || 0), 0);

  await dailyPlanRef.update({
    tasks: updatedTasks,
    completionPercentage,
    actualHours,
    updatedAt: Timestamp.now(),
  });

  res.json({
    success: true,
    data: {
      task: updatedTasks[taskIndex],
      completionPercentage,
      actualHours,
    },
  });
}));

// POST /api/schedule/daily/:date/briefing - Get AI daily briefing
router.post('/daily/:date/briefing', llmRateLimiter, asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { date } = req.params;

  // Get daily plan
  const dailyPlanRef = getUserSubcollection(userId, 'dailyPlans').doc(date);
  const planDoc = await dailyPlanRef.get();

  if (!planDoc.exists) {
    throw NotFoundError('Daily plan not found. Generate it first.');
  }

  const plan = planDoc.data()!;

  // Get user stats
  const userDoc = await getFirestore().collection('users').doc(userId).get();
  const userStats = userDoc.exists ? userDoc.data()?.stats : null;

  const provider = getProvider();

  const systemPrompt = `You are an encouraging and strategic study coach for medical exam preparation. Generate a personalized daily briefing.

Be conversational, motivating, and practical. Use markdown for formatting.

OUTPUT FORMAT (JSON):
{
  "greeting": "Good morning! [personalized greeting]",
  "todaysFocus": ["Focus area 1", "Focus area 2"],
  "priorityOrder": "Brief explanation of why tasks are ordered this way",
  "motivationalMessage": "Encouraging message related to their progress",
  "progressSummary": "Where they are in their prep journey",
  "warnings": ["Any concerns or things to watch out for"],
  "tips": ["Practical study tips for today"],
  "examCountdown": ${plan.examCountdown}
}`;

  const userPrompt = `Generate a daily briefing for ${date}.

Today's Plan:
- Day Type: ${plan.dayType}
- Tasks: ${JSON.stringify(plan.tasks, null, 2)}
- Target Hours: ${plan.targetHours}
- Current Block: ${plan.currentBlock?.name || 'None'}
- Current Phase: ${plan.currentPhase?.name || 'None'}
- Due Revisions: ${plan.dueRevisions?.length || 0}
- Days to Exam: ${plan.examCountdown}

User Stats:
- Current Streak: ${userStats?.currentStreak || 0} days
- Total Questions Done: ${userStats?.totalQs || 0}

Make it personal and actionable.`;

  const completion = await provider.generateCompletion({
    systemPrompt,
    userPrompt,
    maxTokens: 1024,
    temperature: 0.7,
  });

  let briefing;
  try {
    let jsonContent = completion.content;
    const jsonMatch = jsonContent.match(/```(?:json)?\n?([\s\S]*?)```/);
    if (jsonMatch) {
      jsonContent = jsonMatch[1];
    }
    briefing = JSON.parse(jsonContent.trim());
  } catch (e) {
    // If JSON parsing fails, create a simple briefing from the text
    briefing = {
      greeting: `Good morning! You have ${plan.examCountdown} days until your exam.`,
      todaysFocus: plan.tasks.map((t: any) => t.title),
      motivationalMessage: completion.content,
      progressSummary: `You're in ${plan.currentPhase?.name || 'your prep journey'}.`,
      examCountdown: plan.examCountdown,
    };
  }

  // Add date and save briefing
  briefing.date = date;

  await dailyPlanRef.update({
    aiBriefing: briefing,
    briefingGeneratedAt: Timestamp.now(),
  });

  res.json({
    success: true,
    data: {
      briefing,
      tokenCount: completion.tokenCount,
    },
  });
}));

// POST /api/schedule/daily/:date/end-day - End of day summary and auto-reschedule
router.post('/daily/:date/end-day', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { date } = req.params;

  const dailyPlanRef = getUserSubcollection(userId, 'dailyPlans').doc(date);
  const doc = await dailyPlanRef.get();

  if (!doc.exists) {
    throw NotFoundError('Daily plan not found');
  }

  const plan = doc.data()!;
  const tasks = plan.tasks || [];

  // Calculate end-of-day statistics
  const completedTasks = tasks.filter((t: any) => t.status === 'completed');
  const incompleteTasks = tasks.filter((t: any) =>
    t.status === 'pending' || t.status === 'in-progress' || t.status === 'partial'
  );
  const skippedTasks = tasks.filter((t: any) => t.status === 'skipped');

  const totalEstimatedHours = tasks.reduce((sum: number, t: any) => sum + (t.estimatedHours || 0), 0);
  const actualHours = tasks.reduce((sum: number, t: any) => sum + (t.actualHours || 0), 0);
  const completedHours = completedTasks.reduce((sum: number, t: any) => sum + (t.estimatedHours || 0), 0);

  const summary = {
    date,
    totalTasks: tasks.length,
    completedCount: completedTasks.length,
    incompleteCount: incompleteTasks.length,
    skippedCount: skippedTasks.length,
    completionRate: tasks.length > 0 ? Math.round((completedTasks.length / tasks.length) * 100) : 0,
    targetHours: plan.targetHours,
    actualHours,
    hoursEfficiency: totalEstimatedHours > 0 ? Math.round((actualHours / totalEstimatedHours) * 100) : 0,
    productivityScore: calculateProductivityScore(completedTasks.length, tasks.length, actualHours, plan.targetHours),
    incompleteTasks: incompleteTasks.map((t: any) => ({
      id: t.id,
      title: t.title,
      type: t.type,
      estimatedHours: t.estimatedHours,
      subject: t.subject,
    })),
    achievements: generateAchievements(completedTasks, actualHours, plan),
  };

  // Find next available day for rescheduling (skip to next buffer day or tomorrow)
  const schedulesRef = getUserSubcollection(userId, 'schedules');
  const activeSnapshot = await schedulesRef.where('isActive', '==', true).limit(1).get();

  let rescheduleDate = null;
  let rescheduledTasks: any[] = [];

  if (!activeSnapshot.empty && incompleteTasks.length > 0) {
    const schedule = activeSnapshot.docs[0].data();
    const weekPattern = schedule.weekPattern || {};

    // Find next buffer day within the next 7 days
    const tomorrow = new Date(date);
    tomorrow.setDate(tomorrow.getDate() + 1);

    for (let i = 0; i < 7; i++) {
      const checkDate = new Date(tomorrow);
      checkDate.setDate(checkDate.getDate() + i);
      const checkDateStr = checkDate.toISOString().split('T')[0];
      const dayOfWeek = checkDate.toLocaleDateString('en-US', { weekday: 'short' }).toLowerCase().substring(0, 3);
      const dayType = weekPattern[dayOfWeek];

      // Prefer buffer/half days, but fall back to tomorrow if none found
      if (dayType === 'half' || dayType === 'analysis' || i === 0) {
        rescheduleDate = checkDateStr;
        break;
      }
    }

    if (rescheduleDate) {
      // Mark incomplete tasks for carryover
      rescheduledTasks = incompleteTasks.map((t: any) => ({
        ...t,
        rescheduledFrom: date,
        rescheduledTo: rescheduleDate,
      }));

      // Update the tasks with reschedule info
      const updatedTasks = tasks.map((t: any) => {
        const rescheduled = rescheduledTasks.find((r: any) => r.id === t.id);
        if (rescheduled) {
          return { ...t, rescheduledTo: rescheduleDate };
        }
        return t;
      });

      await dailyPlanRef.update({
        tasks: updatedTasks,
        endOfDaySummary: summary,
        dayEnded: true,
        dayEndedAt: Timestamp.now(),
      });
    }
  } else {
    await dailyPlanRef.update({
      endOfDaySummary: summary,
      dayEnded: true,
      dayEndedAt: Timestamp.now(),
    });
  }

  res.json({
    success: true,
    data: {
      summary,
      rescheduled: {
        date: rescheduleDate,
        tasks: rescheduledTasks.map((t: any) => ({ id: t.id, title: t.title })),
        count: rescheduledTasks.length,
      },
    },
  });
}));

// Helper function to calculate productivity score
function calculateProductivityScore(
  completedTasks: number,
  totalTasks: number,
  actualHours: number,
  targetHours: number
): number {
  if (totalTasks === 0) return 0;

  const taskScore = (completedTasks / totalTasks) * 50; // 50% weight
  const hoursScore = Math.min(actualHours / targetHours, 1.2) * 50; // 50% weight, cap at 120%

  return Math.round(taskScore + hoursScore);
}

// Helper function to generate achievements
function generateAchievements(completedTasks: any[], actualHours: number, plan: any): string[] {
  const achievements: string[] = [];

  if (completedTasks.length === plan.tasks?.length) {
    achievements.push('🎯 Perfect Day - All tasks completed!');
  }
  if (completedTasks.length >= 5) {
    achievements.push('⭐ Task Master - Completed 5+ tasks');
  }
  if (actualHours >= plan.targetHours) {
    achievements.push('⏰ Time Champion - Met study hours target');
  }
  if (actualHours >= 10) {
    achievements.push('🔥 Marathon Studier - 10+ hours logged');
  }

  const practiceTask = completedTasks.find((t: any) => t.type === 'practice' && t.completedQuestions >= 50);
  if (practiceTask) {
    achievements.push('📝 Question Crusher - 50+ MCQs solved');
  }

  const revisionTasks = completedTasks.filter((t: any) => t.type === 'revision');
  if (revisionTasks.length >= 3) {
    achievements.push('🔄 Revision Pro - 3+ revision sessions');
  }

  return achievements;
}

// PATCH /api/schedule/daily/:date/subtask - Update a subtask
router.patch('/daily/:date/subtask', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { date } = req.params;
  const { taskId, subtaskId, done } = req.body;

  if (!taskId || !subtaskId || done === undefined) {
    throw BadRequestError('taskId, subtaskId, and done are required');
  }

  const dailyPlanRef = getUserSubcollection(userId, 'dailyPlans').doc(date);
  const doc = await dailyPlanRef.get();

  if (!doc.exists) {
    throw NotFoundError('Daily plan not found');
  }

  const plan = doc.data()!;
  const taskIndex = plan.tasks.findIndex((t: any) => t.id === taskId);

  if (taskIndex === -1) {
    throw NotFoundError('Task not found');
  }

  const task = plan.tasks[taskIndex];
  const subtaskIndex = (task.subtasks || []).findIndex((s: any) => s.id === subtaskId);

  if (subtaskIndex === -1) {
    throw NotFoundError('Subtask not found');
  }

  // Update subtask
  const updatedSubtasks = [...(task.subtasks || [])];
  updatedSubtasks[subtaskIndex] = { ...updatedSubtasks[subtaskIndex], done };

  // Check if all subtasks are done
  const allSubtasksDone = updatedSubtasks.every((s: any) => s.done);

  const updatedTasks = [...plan.tasks];
  updatedTasks[taskIndex] = {
    ...task,
    subtasks: updatedSubtasks,
    status: allSubtasksDone ? 'completed' : task.status === 'pending' ? 'in-progress' : task.status,
  };

  // Recalculate completion
  const completedTasks = updatedTasks.filter((t: any) => t.status === 'completed').length;
  const completionPercentage = updatedTasks.length > 0 ? Math.round((completedTasks / updatedTasks.length) * 100) : 0;

  await dailyPlanRef.update({
    tasks: updatedTasks,
    completionPercentage,
    tasksCompleted: completedTasks,
    lastUpdated: Timestamp.now(),
  });

  res.json({
    success: true,
    data: {
      task: updatedTasks[taskIndex],
      completionPercentage,
    },
  });
}));

// GET /api/schedule/weekly-summary - Get weekly progress summary
router.get('/weekly-summary', asyncHandler(async (req, res) => {
  const userId = req.userId!;

  // Get last 7 days of daily plans
  const dailyPlansRef = getUserSubcollection(userId, 'dailyPlans');
  const today = new Date();
  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);

  const snapshot = await dailyPlansRef
    .where('date', '>=', weekAgo.toISOString().split('T')[0])
    .where('date', '<=', today.toISOString().split('T')[0])
    .get();

  const days = snapshot.docs.map(doc => doc.data());

  // Calculate weekly stats
  const totalHours = days.reduce((sum, d) => sum + (d.actualHours || 0), 0);
  const totalTasks = days.reduce((sum, d) => sum + (d.tasks?.length || 0), 0);
  const completedTasks = days.reduce((sum, d) => {
    return sum + (d.tasks?.filter((t: any) => t.status === 'completed').length || 0);
  }, 0);

  const avgCompletionRate = days.length > 0
    ? Math.round(days.reduce((sum, d) => sum + (d.completionPercentage || 0), 0) / days.length)
    : 0;

  // Find best and worst days
  const sortedByCompletion = [...days].sort((a, b) =>
    (b.completionPercentage || 0) - (a.completionPercentage || 0)
  );

  const bestDay = sortedByCompletion[0];
  const worstDay = sortedByCompletion[sortedByCompletion.length - 1];

  // Subjects studied
  const subjectHours: Record<string, number> = {};
  days.forEach(d => {
    (d.tasks || []).forEach((t: any) => {
      if (t.subject && t.actualHours) {
        subjectHours[t.subject] = (subjectHours[t.subject] || 0) + t.actualHours;
      }
    });
  });

  res.json({
    success: true,
    data: {
      period: {
        start: weekAgo.toISOString().split('T')[0],
        end: today.toISOString().split('T')[0],
      },
      stats: {
        totalHours: Math.round(totalHours * 10) / 10,
        avgHoursPerDay: Math.round((totalHours / 7) * 10) / 10,
        totalTasks,
        completedTasks,
        avgCompletionRate,
        daysTracked: days.length,
      },
      bestDay: bestDay ? {
        date: bestDay.date,
        completionRate: bestDay.completionPercentage,
        hours: bestDay.actualHours,
      } : null,
      worstDay: worstDay ? {
        date: worstDay.date,
        completionRate: worstDay.completionPercentage,
        hours: worstDay.actualHours,
      } : null,
      subjectBreakdown: Object.entries(subjectHours)
        .map(([subject, hours]) => ({ subject, hours: Math.round(hours * 10) / 10 }))
        .sort((a, b) => b.hours - a.hours),
      dailyBreakdown: days.map(d => ({
        date: d.date,
        completionRate: d.completionPercentage,
        hours: d.actualHours,
        tasksCompleted: d.tasks?.filter((t: any) => t.status === 'completed').length || 0,
      })),
    },
  });
}));

// DELETE /api/schedule/:id - Delete schedule
router.delete('/:id', asyncHandler(async (req, res) => {
  const userId = req.userId!;
  const { id } = req.params;

  const scheduleRef = getUserSubcollection(userId, 'schedules').doc(id);
  const doc = await scheduleRef.get();

  if (!doc.exists) {
    throw NotFoundError('Schedule not found');
  }

  await scheduleRef.delete();

  res.json({ success: true, message: 'Schedule deleted' });
}));

export default router;
