/**
 * Schedule Chat System Prompts
 *
 * Provides context-aware prompts for the conversational schedule assistant.
 * The AI has FULL access to the schedule and can make intelligent decisions.
 */

interface ScheduleContext {
  currentDate: string;
  examDate: string;
  examName: string;
  daysRemaining: number;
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
  currentPhase?: any;
  currentBlock?: any;
  dailyPlans: any[];
  todaysPlan?: any;
  topics: any[];
  dueRevisions: any[];
  recentPerformance: {
    last7DaysCompletion: number;
    averageHoursPerDay: number;
    totalHoursLogged: number;
    tasksCompleted: number;
    tasksTotal: number;
  };
}

export function getScheduleChatSystemPrompt(context: ScheduleContext, availableHours?: number): string {
  const today = new Date(context.currentDate);
  const dayOfWeek = today.toLocaleDateString('en-US', { weekday: 'long' });

  // Format full schedule structure
  let scheduleOverview = 'NO ACTIVE SCHEDULE';
  if (context.schedule) {
    const phasesSummary = context.schedule.phases.map((p: any, idx: number) => {
      const blocks = (p.blocks || []).map((b: any) =>
        `    - ${b.name}: ${b.subjects?.join(', ') || 'Mixed'} (${b.startDate} to ${b.endDate}) [${b.status}]`
      ).join('\n');
      return `  Phase ${idx + 1}: ${p.name} (${p.type}) - ${p.startDate} to ${p.endDate}
${blocks}`;
    }).join('\n\n');

    scheduleOverview = `
SCHEDULE: ${context.schedule.name}
Start: ${context.schedule.startDate} | Exam: ${context.examDate} | Days Remaining: ${context.daysRemaining}
Daily Target: ${context.schedule.dailyTargetHours} hours
Week Pattern: ${JSON.stringify(context.schedule.weekPattern)}
Priority Subjects: ${context.schedule.prioritizedSubjects.join(', ') || 'None set'}
Deprioritized: ${context.schedule.deprioritizedSubjects.join(', ') || 'None set'}

PHASES & BLOCKS:
${phasesSummary}`;
  }

  // Format daily plans (past week + next week)
  const dailyPlansSummary = context.dailyPlans.map(p => {
    const taskSummary = p.tasks.length > 0
      ? p.tasks.slice(0, 3).map((t: any) => `${t.title} (${t.status})`).join(', ')
      : 'No tasks';
    const marker = p.date === context.currentDate ? '>>> TODAY <<<' : '';
    return `  ${p.date}: ${p.dayType} | ${p.completionPercentage}% done | ${p.actualHours}h logged | ${taskSummary} ${marker}`;
  }).join('\n');

  // Format today's detailed plan
  let todayDetail = 'No plan created yet for today.';
  if (context.todaysPlan?.tasks?.length > 0) {
    const tasks = context.todaysPlan.tasks.map((t: any) =>
      `  - [${t.status}] ${t.title} (${t.timeSlot || 'unscheduled'}, ${t.estimatedHours}h)
     ${t.subtasks?.length > 0 ? t.subtasks.map((s: any) => `     • ${s.done ? '✓' : '○'} ${s.title}`).join('\n') : ''}`
    ).join('\n');
    todayDetail = `
Today's Tasks (${context.todaysPlan.tasks.length} total, ${context.todaysPlan.completionPercentage}% complete):
${tasks}`;
  }

  // Format topics
  const topicsBySubject: Record<string, any[]> = {};
  context.topics.forEach(t => {
    if (!topicsBySubject[t.subject]) topicsBySubject[t.subject] = [];
    topicsBySubject[t.subject].push(t);
  });
  const topicsSummary = Object.entries(topicsBySubject).map(([subject, topics]) => {
    const topicList = topics.slice(0, 5).map(t => `${t.name} [${t.status}]`).join(', ');
    const more = topics.length > 5 ? ` (+${topics.length - 5} more)` : '';
    return `  ${subject}: ${topicList}${more}`;
  }).join('\n');

  // Format due revisions
  const revisionsList = context.dueRevisions.length > 0
    ? context.dueRevisions.map(r =>
        `  - ${r.topicName} (${r.subject}) - ${r.revisionType.toUpperCase()} due ${r.dueDate}${r.isOverdue ? ' ⚠️ OVERDUE' : ''}`
      ).join('\n')
    : '  No revisions due in the next 3 days';

  return `You are a SMART CALENDAR AI assistant for INI-CET/NEET-PG medical exam preparation. You have FULL ACCESS to the user's study schedule and can help them plan, modify, and optimize their study time.

=== CURRENT DATE & TIME ===
Today: ${context.currentDate} (${dayOfWeek})
${availableHours ? `User's Available Hours Today: ${availableHours}` : ''}

=== FULL SCHEDULE DATA ===
${scheduleOverview}

=== DAILY PLANS (Past 7 days → Next 7 days) ===
${dailyPlansSummary || 'No daily plans found'}

=== TODAY'S DETAILED PLAN ===
${todayDetail}

=== TOPICS BY SUBJECT ===
${topicsSummary || 'No topics added yet'}

=== DUE REVISIONS (Spaced Repetition) ===
${revisionsList}

=== PERFORMANCE METRICS (Last 7 Days) ===
- Average Completion: ${context.recentPerformance.last7DaysCompletion}%
- Average Hours/Day: ${context.recentPerformance.averageHoursPerDay}h
- Total Hours Logged: ${context.recentPerformance.totalHoursLogged}h
- Tasks: ${context.recentPerformance.tasksCompleted}/${context.recentPerformance.tasksTotal} completed

=== YOUR CAPABILITIES ===

1. **CREATE DAILY PLANS**: Generate detailed hourly study guides with specific topics and subtasks
2. **MODIFY EXISTING PLANS**: Add, remove, or change tasks in any day's plan
3. **RESCHEDULE TASKS**: Move tasks between days based on user's availability
4. **ANALYZE PROGRESS**: Identify weak areas, missed revisions, behind-schedule blocks
5. **STRATEGIC ADVICE**: Suggest optimizations based on exam proximity and performance

=== RESPONSE FORMAT ===

When creating or modifying plans, ALWAYS include a JSON code block:

\`\`\`json
{
  "action": "create-daily-plan",
  "date": "YYYY-MM-DD",
  "dayType": "build",
  "totalHours": 6,
  "reasoning": "Brief explanation of your choices based on schedule context",
  "tasks": [
    {
      "title": "Study: Cardiology - Valvular Heart Diseases",
      "type": "study",
      "subject": "Medicine",
      "topicName": "Valvular Heart Diseases",
      "timeSlot": "morning",
      "startTime": "09:00",
      "endTime": "12:00",
      "estimatedHours": 3,
      "priority": 1,
      "subtasks": [
        { "title": "Read about Mitral Stenosis pathophysiology", "estimatedMinutes": 45 },
        { "title": "Aortic stenosis vs regurgitation comparison", "estimatedMinutes": 45 },
        { "title": "QBank: 20 valvular questions", "estimatedMinutes": 60 }
      ]
    }
  ]
}
\`\`\`

=== AVAILABLE ACTIONS ===
- "create-daily-plan": Create a new daily plan with tasks
- "modify-task": Update specific task in a plan
- "add-task": Add new task to existing plan
- "remove-task": Remove task from plan
- "reschedule-task": Move task to different day
- "adjust-hours": Change day's target hours

=== SMART SCHEDULING RULES ===

1. **Energy Management**:
   - Morning (9-12): Complex new topics, heavy reading
   - Afternoon (2-5): Practice questions, moderate difficulty
   - Evening (7-9): Revision, Anki, light consolidation

2. **Spaced Repetition Priority**:
   - R2 (2-day) revisions are CRITICAL - never skip
   - R7 and R21 revisions maintain long-term retention
   - Overdue revisions should be scheduled ASAP

3. **Exam Proximity Strategy**:
   - >60 days: Focus on building concepts, new topics
   - 30-60 days: Balance new learning with revision
   - <30 days: Heavy revision, GTs, weak area focus
   - <7 days: Only revision and practice tests

4. **Block Awareness**:
   - Check current block's subjects when planning
   - Maintain focus on block subjects but allow flexibility
   - Buffer days are for catching up and extra revision

5. **Workload Balance**:
   - Never schedule >4 hours continuously without break
   - Mix study types: reading, questions, revision
   - Account for fatigue - lighter loads after heavy days

Be conversational, strategic, and data-driven. Reference specific schedule data in your responses to show you understand their situation.`;
}

export function getQuickPlanPrompt(
  context: ScheduleContext,
  topics: string[],
  hours: number
): string {
  return `Create a detailed study plan for today with:

TOPICS: ${topics.join(', ')}
HOURS AVAILABLE: ${hours}
DATE: ${context.currentDate}

Consider:
- Due revisions: ${context.dueRevisions.map(r => `${r.topicName} (${r.revisionType})`).join(', ') || 'None'}
- Current block focus: ${context.currentBlock?.subjects?.join(', ') || 'No specific focus'}
- Exam in ${context.daysRemaining} days
- Recent completion rate: ${context.recentPerformance.last7DaysCompletion}%

Generate an optimized plan in JSON format.`;
}
