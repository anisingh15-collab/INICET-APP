import { Router } from 'express';
import { asyncHandler, BadRequestError, NotFoundError } from '../middleware/errorHandler';
import { getUserSubcollection, Timestamp, getFirestore } from '../config/firebase-admin';
import { getProvider } from '../llm/provider';
import { getScheduleChatSystemPrompt } from '../llm/prompts/schedule-chat';

const router = Router();

// Types for schedule chat
interface ScheduleChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  proposedPlan?: any;
  savedPlan?: boolean;
}

interface ScheduleContext {
  currentDate: string;
  examDate: string;
  examName: string;
  daysRemaining: number;

  // Full schedule structure
  schedule: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    phases: any[];
    weekPattern: any;
    dailyTargetHours: number;
    prioritizedSubjects: string[];
    deprioritizedSubjects: string[];
  } | null;

  // Current position in schedule
  currentPhase?: any;
  currentBlock?: any;

  // Daily plans (recent + upcoming)
  dailyPlans: {
    date: string;
    dayType: string;
    tasks: any[];
    completionPercentage: number;
    actualHours: number;
    isBufferDay?: boolean;
  }[];

  // Today's detailed plan
  todaysPlan?: any;

  // Topics and revisions
  topics: any[];
  dueRevisions: any[];

  // Performance metrics
  recentPerformance: {
    last7DaysCompletion: number;
    averageHoursPerDay: number;
    totalHoursLogged: number;
    tasksCompleted: number;
    tasksTotal: number;
  };
}

// Helper: Build FULL schedule context for LLM
async function buildScheduleContext(userId: string, focusDate: string): Promise<ScheduleContext> {
  const schedulesRef = getUserSubcollection(userId, 'schedules');
  const activeSnapshot = await schedulesRef.where('isActive', '==', true).limit(1).get();

  let schedule: any = null;
  let scheduleData: ScheduleContext['schedule'] = null;

  if (!activeSnapshot.empty) {
    const doc = activeSnapshot.docs[0];
    schedule = { id: doc.id, ...doc.data() };
    scheduleData = {
      id: doc.id,
      name: schedule.name || 'Study Schedule',
      startDate: schedule.startDate || '',
      endDate: schedule.examDate || '',
      phases: schedule.phases || [],
      weekPattern: schedule.weekPattern || {},
      dailyTargetHours: schedule.dailyTargetHours || 8,
      prioritizedSubjects: schedule.prioritizedSubjects || [],
      deprioritizedSubjects: schedule.deprioritizedSubjects || [],
    };
  }

  // Get daily plans for the past 7 days and next 7 days
  const dailyPlansRef = getUserSubcollection(userId, 'dailyPlans');
  const dailyPlans: ScheduleContext['dailyPlans'] = [];

  // Generate date range: 7 days back to 7 days forward
  const dateRange: string[] = [];
  for (let i = -7; i <= 7; i++) {
    const d = new Date(focusDate);
    d.setDate(d.getDate() + i);
    dateRange.push(d.toISOString().split('T')[0]);
  }

  // Fetch all daily plans in range
  for (const date of dateRange) {
    const planDoc = await dailyPlansRef.doc(date).get();
    if (planDoc.exists) {
      const data = planDoc.data()!;
      dailyPlans.push({
        date,
        dayType: data.dayType || 'build',
        tasks: (data.tasks || []).map((t: any) => ({
          id: t.id,
          title: t.title,
          type: t.type,
          subject: t.subject,
          status: t.status,
          estimatedHours: t.estimatedHours,
          timeSlot: t.timeSlot,
        })),
        completionPercentage: data.completionPercentage || 0,
        actualHours: data.actualHours || 0,
        isBufferDay: data.isBufferDay || false,
      });
    }
  }

  // Get today's full plan
  const todayPlanDoc = await dailyPlansRef.doc(focusDate).get();
  const todaysPlan = todayPlanDoc.exists ? { date: focusDate, ...todayPlanDoc.data() } : null;

  // Find current phase and block
  let currentPhase = null;
  let currentBlock = null;
  if (schedule?.phases) {
    for (const phase of schedule.phases) {
      for (const block of phase.blocks || []) {
        if (block.startDate <= focusDate && block.endDate >= focusDate) {
          currentBlock = block;
          currentPhase = { id: phase.id, name: phase.name, type: phase.type, goal: phase.goal };
          break;
        }
      }
      if (currentBlock) break;
    }
  }

  // Get ALL topics (not just 50)
  const topicsRef = getUserSubcollection(userId, 'topics');
  const topicsSnapshot = await topicsRef.get();
  const topics = topicsSnapshot.docs.map(doc => ({
    id: doc.id,
    name: doc.data().name,
    subject: doc.data().subject,
    system: doc.data().system,
    status: doc.data().status,
    priority: doc.data().priority,
    checklist: doc.data().checklist || {},
    reviewSchedule: doc.data().reviewSchedule || {},
  }));

  // Get due revisions (within next 3 days)
  const dueRevisions: any[] = [];
  const threeDaysFromNow = new Date(focusDate);
  threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3);
  const threeDaysStr = threeDaysFromNow.toISOString().split('T')[0];

  topicsSnapshot.docs.forEach(doc => {
    const topic = doc.data();
    const reviewSchedule = topic.reviewSchedule || {};
    ['r2', 'r7', 'r21', 'r30'].forEach(interval => {
      const dueDay = reviewSchedule[`${interval}Day`];
      if (dueDay && dueDay <= threeDaysStr && dueDay >= focusDate && topic.status !== 'closed') {
        dueRevisions.push({
          topicId: doc.id,
          topicName: topic.name,
          subject: topic.subject,
          revisionType: interval,
          dueDate: dueDay,
          isOverdue: dueDay < focusDate,
        });
      }
    });
  });

  // Calculate performance metrics (last 7 days)
  let totalCompletion = 0;
  let totalHours = 0;
  let tasksCompleted = 0;
  let tasksTotal = 0;
  let daysWithData = 0;

  const pastPlans = dailyPlans.filter(p => p.date < focusDate);
  for (const plan of pastPlans.slice(-7)) {
    totalCompletion += plan.completionPercentage;
    totalHours += plan.actualHours;
    tasksCompleted += plan.tasks.filter(t => t.status === 'completed').length;
    tasksTotal += plan.tasks.length;
    daysWithData++;
  }

  const examDate = schedule?.examDate || '';
  const daysRemaining = examDate
    ? Math.ceil((new Date(examDate).getTime() - new Date(focusDate).getTime()) / (1000 * 60 * 60 * 24))
    : 0;

  return {
    currentDate: focusDate,
    examDate,
    examName: schedule?.examName || '',
    daysRemaining,
    schedule: scheduleData,
    currentPhase,
    currentBlock,
    dailyPlans,
    todaysPlan,
    topics,
    dueRevisions,
    recentPerformance: {
      last7DaysCompletion: daysWithData > 0 ? Math.round(totalCompletion / daysWithData) : 0,
      averageHoursPerDay: daysWithData > 0 ? Math.round((totalHours / daysWithData) * 10) / 10 : 0,
      totalHoursLogged: Math.round(totalHours * 10) / 10,
      tasksCompleted,
      tasksTotal,
    },
  };
}

// Helper: Parse LLM response for plan data
function parsePlanFromResponse(response: string): { message: string; plan: any | null } {
  // Try to extract JSON plan from response
  const jsonMatch = response.match(/```json\n?([\s\S]*?)\n?```/);
  if (jsonMatch) {
    try {
      const plan = JSON.parse(jsonMatch[1]);
      const message = response.replace(/```json\n?[\s\S]*?\n?```/, '').trim();
      return { message, plan };
    } catch {
      // JSON parse failed, return as-is
    }
  }

  // Check for inline JSON object
  const inlineJsonMatch = response.match(/\{[\s\S]*"tasks"[\s\S]*\}/);
  if (inlineJsonMatch) {
    try {
      const plan = JSON.parse(inlineJsonMatch[0]);
      const message = response.replace(inlineJsonMatch[0], '').trim();
      return { message, plan };
    } catch {
      // JSON parse failed
    }
  }

  return { message: response, plan: null };
}

// POST /api/schedule-chat/message - Main chat endpoint
router.post('/message', asyncHandler(async (req, res) => {
  const userId = req.user!.uid;
  const { content, date, availableHours, sessionId } = req.body;

  if (!content || typeof content !== 'string' || content.trim().length === 0) {
    throw BadRequestError('Message content is required');
  }

  const focusDate = date || new Date().toISOString().split('T')[0];

  // Build context
  const context = await buildScheduleContext(userId, focusDate);

  // Get or create session
  const sessionsRef = getUserSubcollection(userId, 'scheduleChatSessions');
  let session: any;
  let messages: ScheduleChatMessage[] = [];

  if (sessionId) {
    const sessionDoc = await sessionsRef.doc(sessionId).get();
    if (sessionDoc.exists) {
      session = { id: sessionDoc.id, ...sessionDoc.data() };
      messages = session.messages || [];
    }
  }

  // Add user message
  const userMessage: ScheduleChatMessage = {
    role: 'user',
    content: content.trim(),
    timestamp: new Date().toISOString(),
  };
  messages.push(userMessage);

  // Build LLM prompt with context
  const systemPrompt = getScheduleChatSystemPrompt(context, availableHours);

  // Format conversation history as a single user prompt
  // Include recent messages for context
  const recentMessages = messages.slice(-6);
  const conversationContext = recentMessages.length > 1
    ? recentMessages.slice(0, -1).map(m =>
        `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`
      ).join('\n\n') + '\n\n'
    : '';

  const userPrompt = conversationContext + `User: ${content.trim()}\n\nAssistant:`;

  // Call LLM
  const provider = getProvider();
  const llmResponse = await provider.generateCompletion({
    systemPrompt,
    userPrompt,
    temperature: 0.4,
    maxTokens: 2000,
  });

  // Parse response for plan data
  const { message: assistantMessage, plan: proposedPlan } = parsePlanFromResponse(llmResponse.content);

  // Add assistant message
  const assistantMsg: ScheduleChatMessage = {
    role: 'assistant',
    content: assistantMessage,
    timestamp: new Date().toISOString(),
    proposedPlan: proposedPlan,
  };
  messages.push(assistantMsg);

  // Save or update session
  const sessionData = {
    messages,
    focusDate,
    updatedAt: Timestamp.now(),
    ...(session ? {} : { createdAt: Timestamp.now(), title: content.slice(0, 50) }),
  };

  let finalSessionId = sessionId;
  if (sessionId && session) {
    await sessionsRef.doc(sessionId).update(sessionData);
  } else {
    const newSessionRef = await sessionsRef.add(sessionData);
    finalSessionId = newSessionRef.id;
  }

  res.json({
    success: true,
    data: {
      sessionId: finalSessionId,
      message: assistantMessage,
      proposedPlan,
      context: {
        daysRemaining: context.daysRemaining,
        dueRevisions: context.dueRevisions.length,
        todayHasplan: !!context.todaysPlan,
      },
    },
  });
}));

// POST /api/schedule-chat/save-plan - Save proposed plan
router.post('/save-plan', asyncHandler(async (req, res) => {
  const userId = req.user!.uid;
  const { date, plan, userPrompt } = req.body;

  if (!date || !plan) {
    throw BadRequestError('Date and plan are required');
  }

  // Validate plan structure
  if (!plan.tasks || !Array.isArray(plan.tasks)) {
    throw BadRequestError('Invalid plan structure - tasks array required');
  }

  // Build the daily plan document
  const dailyPlanData: any = {
    date,
    dayType: plan.dayType || 'build',
    tasks: plan.tasks.map((task: any, idx: number) => ({
      id: task.id || `task-${date}-${idx}`,
      title: task.title,
      description: task.description || '',
      type: task.type || 'study',
      subject: task.subject || '',
      topicName: task.topicName || '',
      estimatedHours: task.estimatedHours || task.hours || 1,
      actualHours: 0,
      status: 'pending',
      priority: task.priority || idx + 1,
      timeSlot: task.timeSlot || 'morning',
      startTime: task.startTime || '',
      endTime: task.endTime || '',
      subtasks: (task.subtasks || []).map((st: any, stIdx: number) => ({
        id: st.id || `subtask-${date}-${idx}-${stIdx}`,
        title: st.title,
        done: false,
        estimatedMinutes: st.estimatedMinutes || st.minutes || 30,
      })),
    })),
    targetHours: plan.totalHours || plan.tasks.reduce((sum: number, t: any) => sum + (t.estimatedHours || t.hours || 1), 0),
    totalEstimatedHours: plan.totalHours || plan.tasks.reduce((sum: number, t: any) => sum + (t.estimatedHours || t.hours || 1), 0),
    actualHours: 0,
    completionPercentage: 0,
    tasksCompleted: 0,
    totalTasks: plan.tasks.length,
    isTestDay: plan.isTestDay || false,
    generatedViaChat: true,
    userPrompt: userPrompt || '',
    aiReasoning: plan.reasoning || '',
    createdAt: Timestamp.now(),
    lastUpdated: Timestamp.now(),
  };

  // Calculate exam countdown if we have schedule
  const schedulesRef = getUserSubcollection(userId, 'schedules');
  const activeSnapshot = await schedulesRef.where('isActive', '==', true).limit(1).get();
  if (!activeSnapshot.empty) {
    const schedule = activeSnapshot.docs[0].data();
    if (schedule.examDate) {
      dailyPlanData.examCountdown = Math.ceil(
        (new Date(schedule.examDate).getTime() - new Date(date).getTime()) / (1000 * 60 * 60 * 24)
      );
    }
  }

  // Save the daily plan
  const dailyPlansRef = getUserSubcollection(userId, 'dailyPlans');
  await dailyPlansRef.doc(date).set(dailyPlanData, { merge: true });

  res.json({
    success: true,
    data: {
      date,
      plan: dailyPlanData,
    },
  });
}));

// GET /api/schedule-chat/context - Get current schedule context
router.get('/context', asyncHandler(async (req, res) => {
  const userId = req.user!.uid;
  const date = (req.query.date as string) || new Date().toISOString().split('T')[0];

  const context = await buildScheduleContext(userId, date);

  res.json({
    success: true,
    data: context,
  });
}));

// GET /api/schedule-chat/sessions - List chat sessions
router.get('/sessions', asyncHandler(async (req, res) => {
  const userId = req.user!.uid;
  const sessionsRef = getUserSubcollection(userId, 'scheduleChatSessions');

  const snapshot = await sessionsRef
    .orderBy('updatedAt', 'desc')
    .limit(20)
    .get();

  const sessions = snapshot.docs.map(doc => ({
    id: doc.id,
    title: doc.data().title,
    focusDate: doc.data().focusDate,
    messageCount: doc.data().messages?.length || 0,
    updatedAt: doc.data().updatedAt?.toDate?.() || new Date(),
  }));

  res.json({
    success: true,
    data: sessions,
  });
}));

// GET /api/schedule-chat/sessions/:id - Get specific session
router.get('/sessions/:id', asyncHandler(async (req, res) => {
  const userId = req.user!.uid;
  const { id } = req.params;

  const sessionsRef = getUserSubcollection(userId, 'scheduleChatSessions');
  const sessionDoc = await sessionsRef.doc(id).get();

  if (!sessionDoc.exists) {
    throw NotFoundError('Session not found');
  }

  res.json({
    success: true,
    data: {
      id: sessionDoc.id,
      ...sessionDoc.data(),
    },
  });
}));

// DELETE /api/schedule-chat/sessions/:id - Delete session
router.delete('/sessions/:id', asyncHandler(async (req, res) => {
  const userId = req.user!.uid;
  const { id } = req.params;

  const sessionsRef = getUserSubcollection(userId, 'scheduleChatSessions');
  await sessionsRef.doc(id).delete();

  res.json({
    success: true,
    message: 'Session deleted',
  });
}));

export default router;
