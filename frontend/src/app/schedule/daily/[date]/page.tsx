'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import Sidebar from '@/components/layout/Sidebar';
import apiClient from '@/lib/api';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Clock,
  CheckCircle2,
  Circle,
  BookOpen,
  Brain,
  FileText,
  Coffee,
  Target,
  Sparkles,
  ChevronRight,
  ChevronDown,
  AlertTriangle,
  TrendingUp,
  Loader2,
  Moon,
  Sun,
  Sunrise,
  Award,
  RotateCcw,
  Check,
  Square,
} from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { format, parseISO, addDays, subDays, isToday, isFuture, isPast } from 'date-fns';

interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

interface DayTask {
  id: string;
  title: string;
  description?: string;
  type: string;
  subject?: string;
  system?: string;
  blockId?: string;
  estimatedHours: number;
  actualHours?: number;
  status: 'pending' | 'in-progress' | 'completed' | 'partial' | 'skipped';
  priority: number;
  notes?: string;
  linkedTopicId?: string;
  timeSlot?: string;
  subtasks?: Subtask[];
  isCarryover?: boolean;
  originalDate?: string;
  targetQuestions?: number;
  completedQuestions?: number;
}

interface DailyPlan {
  date: string;
  dayType: string;
  isBufferDay?: boolean;
  tasks: DayTask[];
  targetHours: number;
  totalEstimatedHours?: number;
  actualHours: number;
  completionPercentage: number;
  tasksCompleted?: number;
  totalTasks?: number;
  isTestDay: boolean;
  testType?: string;
  currentBlock?: { id: string; name: string; subjects?: string[] };
  currentPhase?: { id: string; name: string; type?: string };
  dueRevisions?: any[];
  carryoverCount?: number;
  examCountdown: number;
  aiBriefing?: any;
  endOfDaySummary?: any;
  dayEnded?: boolean;
}

const taskTypeIcons: Record<string, React.ElementType> = {
  study: BookOpen,
  revision: Brain,
  test: FileText,
  gt: Target,
  rest: Coffee,
  analysis: TrendingUp,
  practice: FileText,
  buffer: RotateCcw,
  consolidation: Moon,
};

const taskTypeColors: Record<string, string> = {
  study: 'bg-primary-100 text-primary-700 border-primary-200',
  revision: 'bg-amber-100 text-amber-700 border-amber-200',
  test: 'bg-danger-100 text-danger-700 border-danger-200',
  gt: 'bg-purple-100 text-purple-700 border-purple-200',
  rest: 'bg-surface-100 text-surface-700 border-surface-200',
  analysis: 'bg-cyan-100 text-cyan-700 border-cyan-200',
  practice: 'bg-accent-100 text-accent-700 border-accent-200',
  buffer: 'bg-orange-100 text-orange-700 border-orange-200',
  consolidation: 'bg-indigo-100 text-indigo-700 border-indigo-200',
};

const timeSlotIcons: Record<string, React.ElementType> = {
  morning: Sunrise,
  afternoon: Sun,
  evening: Moon,
};

export default function DailySchedulePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const params = useParams();
  const dateParam = params.date as string;

  const [dailyPlan, setDailyPlan] = useState<DailyPlan | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isBriefingLoading, setIsBriefingLoading] = useState(false);
  const [isEndingDay, setIsEndingDay] = useState(false);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(new Set());
  const [endDaySummary, setEndDaySummary] = useState<any>(null);

  const currentDate = parseISO(dateParam);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user && dateParam) {
      loadDailyPlan();
    }
  }, [user, dateParam]);

  async function loadDailyPlan() {
    setIsLoading(true);
    try {
      const res = await apiClient.schedule.getDailyPlan(dateParam);
      if (res.success && res.data) {
        setDailyPlan(res.data);
        // Auto-expand first few tasks
        const firstTasks = res.data.tasks.slice(0, 2).map((t: DayTask) => t.id);
        setExpandedTasks(new Set(firstTasks));
      }
    } catch (error) {
      console.error('Failed to load daily plan:', error);
      toast.error('Failed to load daily plan');
    } finally {
      setIsLoading(false);
    }
  }

  async function generateBriefing() {
    setIsBriefingLoading(true);
    try {
      const res = await apiClient.schedule.getDailyBriefing(dateParam);
      if (res.success && res.data) {
        setDailyPlan(prev => prev ? { ...prev, aiBriefing: res.data.briefing } : prev);
        toast.success('AI briefing generated!');
      }
    } catch (error) {
      console.error('Failed to generate briefing:', error);
      toast.error('Failed to generate AI briefing');
    } finally {
      setIsBriefingLoading(false);
    }
  }

  async function updateTaskStatus(taskId: string, status: DayTask['status']) {
    setUpdatingTaskId(taskId);
    try {
      const res = await apiClient.schedule.updateTask(dateParam, { taskId, status });
      if (res.success) {
        setDailyPlan(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            tasks: prev.tasks.map(t => t.id === taskId ? { ...t, status } : t),
            completionPercentage: res.data.completionPercentage,
            actualHours: res.data.actualHours,
          };
        });
        toast.success('Task updated!');
      }
    } catch (error) {
      console.error('Failed to update task:', error);
      toast.error('Failed to update task');
    } finally {
      setUpdatingTaskId(null);
    }
  }

  async function updateSubtask(taskId: string, subtaskId: string, done: boolean) {
    try {
      const res = await apiClient.schedule.updateSubtask(dateParam, { taskId, subtaskId, done });
      if (res.success) {
        setDailyPlan(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            tasks: prev.tasks.map(t => t.id === taskId ? res.data.task : t),
            completionPercentage: res.data.completionPercentage,
          };
        });
      }
    } catch (error) {
      console.error('Failed to update subtask:', error);
      toast.error('Failed to update subtask');
    }
  }

  async function handleEndDay() {
    if (!confirm('End your study day? Incomplete tasks will be rescheduled.')) return;

    setIsEndingDay(true);
    try {
      const res = await apiClient.schedule.endDay(dateParam);
      if (res.success && res.data) {
        setEndDaySummary(res.data);
        setDailyPlan(prev => prev ? { ...prev, dayEnded: true, endOfDaySummary: res.data.summary } : prev);
        toast.success('Day ended! Check your summary.');
      }
    } catch (error) {
      console.error('Failed to end day:', error);
      toast.error('Failed to end day');
    } finally {
      setIsEndingDay(false);
    }
  }

  function toggleTaskExpansion(taskId: string) {
    setExpandedTasks(prev => {
      const next = new Set(prev);
      if (next.has(taskId)) {
        next.delete(taskId);
      } else {
        next.add(taskId);
      }
      return next;
    });
  }

  function navigateDay(direction: 'prev' | 'next') {
    const newDate = direction === 'prev' ? subDays(currentDate, 1) : addDays(currentDate, 1);
    router.push(`/schedule/daily/${format(newDate, 'yyyy-MM-dd')}`);
  }

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <div className="animate-pulse">Loading...</div>
      </div>
    );
  }

  // Group tasks by time slot
  const tasksBySlot = dailyPlan?.tasks.reduce((acc, task) => {
    const slot = task.timeSlot || 'unscheduled';
    if (!acc[slot]) acc[slot] = [];
    acc[slot].push(task);
    return acc;
  }, {} as Record<string, DayTask[]>) || {};

  const timeSlotOrder = ['morning', 'afternoon', 'evening', 'unscheduled'];

  return (
    <div className="min-h-screen bg-surface-50 flex">
      <Sidebar />

      <main className="flex-1 p-6 lg:p-8 overflow-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <Link href="/schedule" className="btn-ghost btn-sm inline-flex items-center gap-1">
              <ArrowLeft size={16} />
              Schedule
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={() => navigateDay('prev')} className="btn-ghost btn-sm p-2">
              <ArrowLeft size={18} />
            </button>

            <div className="flex items-center gap-2 px-4 py-2 bg-white rounded-lg border border-surface-200">
              <Calendar size={18} className="text-primary-600" />
              <span className="font-semibold text-surface-900">
                {format(currentDate, 'EEEE, MMMM d, yyyy')}
              </span>
              {isToday(currentDate) && <span className="badge-primary text-xs">Today</span>}
            </div>

            <button onClick={() => navigateDay('next')} className="btn-ghost btn-sm p-2">
              <ArrowRight size={18} />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {isToday(currentDate) && dailyPlan && !dailyPlan.dayEnded && (
              <button
                onClick={handleEndDay}
                disabled={isEndingDay}
                className="btn-secondary btn-md inline-flex items-center gap-2"
              >
                {isEndingDay ? <Loader2 size={18} className="animate-spin" /> : <Moon size={18} />}
                End Day
              </button>
            )}
            <button
              onClick={generateBriefing}
              disabled={isBriefingLoading}
              className="btn-primary btn-md inline-flex items-center gap-2"
            >
              {isBriefingLoading ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
              AI Briefing
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 size={32} className="animate-spin text-primary-600" />
          </div>
        ) : !dailyPlan ? (
          <div className="card p-8 text-center">
            <Calendar size={48} className="mx-auto text-surface-300 mb-4" />
            <h3 className="text-lg font-semibold text-surface-900 mb-2">No schedule for this day</h3>
            <p className="text-surface-500">This date is not part of your current study schedule.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main Content - Tasks */}
            <div className="lg:col-span-2 space-y-6">
              {/* Day Summary Card */}
              <div className="card p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold text-surface-900 capitalize">
                        {dailyPlan.dayType} Day
                      </h2>
                      {dailyPlan.isBufferDay && (
                        <span className="badge-warning text-xs">Buffer Day</span>
                      )}
                      {dailyPlan.carryoverCount && dailyPlan.carryoverCount > 0 && (
                        <span className="badge-danger text-xs">
                          {dailyPlan.carryoverCount} carryover
                        </span>
                      )}
                    </div>
                    {dailyPlan.currentBlock && (
                      <p className="text-surface-500 mt-1">
                        {dailyPlan.currentBlock.name}
                        {dailyPlan.currentBlock.subjects && ` • ${dailyPlan.currentBlock.subjects.join(', ')}`}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-3xl font-bold text-primary-600">{dailyPlan.completionPercentage}%</p>
                    <p className="text-sm text-surface-500">
                      {dailyPlan.tasks.filter(t => t.status === 'completed').length} / {dailyPlan.tasks.length} tasks
                    </p>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full bg-surface-200 rounded-full h-4 mb-4">
                  <div
                    className={clsx(
                      'h-4 rounded-full transition-all duration-500',
                      dailyPlan.completionPercentage >= 80 ? 'bg-accent-500' :
                      dailyPlan.completionPercentage >= 50 ? 'bg-primary-500' : 'bg-warning-500'
                    )}
                    style={{ width: `${Math.min(dailyPlan.completionPercentage, 100)}%` }}
                  />
                </div>

                {/* Quick Stats */}
                <div className="grid grid-cols-3 gap-4">
                  <div className="text-center p-3 bg-surface-50 rounded-lg">
                    <p className="text-2xl font-bold text-surface-900">{dailyPlan.examCountdown}</p>
                    <p className="text-xs text-surface-500">Days to Exam</p>
                  </div>
                  <div className="text-center p-3 bg-surface-50 rounded-lg">
                    <p className="text-2xl font-bold text-surface-900">
                      {dailyPlan.actualHours.toFixed(1)}h
                    </p>
                    <p className="text-xs text-surface-500">of {dailyPlan.targetHours}h target</p>
                  </div>
                  <div className="text-center p-3 bg-surface-50 rounded-lg">
                    <p className="text-2xl font-bold text-surface-900">
                      {dailyPlan.dueRevisions?.length || 0}
                    </p>
                    <p className="text-xs text-surface-500">Revisions Due</p>
                  </div>
                </div>
              </div>

              {/* End of Day Summary */}
              {(endDaySummary || dailyPlan.endOfDaySummary) && (
                <div className="card p-6 bg-gradient-to-br from-primary-50 to-accent-50 border-primary-200">
                  <div className="flex items-center gap-2 mb-4">
                    <Award className="text-primary-600" size={24} />
                    <h3 className="font-semibold text-surface-900 text-lg">Day Complete!</h3>
                  </div>

                  {(() => {
                    const summary = endDaySummary?.summary || dailyPlan.endOfDaySummary;
                    return (
                      <>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                          <div className="bg-white/70 rounded-lg p-3 text-center">
                            <p className="text-2xl font-bold text-accent-600">{summary.completionRate}%</p>
                            <p className="text-xs text-surface-600">Completion</p>
                          </div>
                          <div className="bg-white/70 rounded-lg p-3 text-center">
                            <p className="text-2xl font-bold text-primary-600">{summary.productivityScore}</p>
                            <p className="text-xs text-surface-600">Productivity</p>
                          </div>
                          <div className="bg-white/70 rounded-lg p-3 text-center">
                            <p className="text-2xl font-bold text-surface-900">{summary.actualHours?.toFixed(1)}h</p>
                            <p className="text-xs text-surface-600">Hours Logged</p>
                          </div>
                          <div className="bg-white/70 rounded-lg p-3 text-center">
                            <p className="text-2xl font-bold text-surface-900">{summary.completedCount}</p>
                            <p className="text-xs text-surface-600">Tasks Done</p>
                          </div>
                        </div>

                        {summary.achievements?.length > 0 && (
                          <div className="mb-4">
                            <p className="font-medium text-surface-700 mb-2">Achievements</p>
                            <div className="flex flex-wrap gap-2">
                              {summary.achievements.map((a: string, i: number) => (
                                <span key={i} className="text-sm bg-white/80 px-3 py-1 rounded-full">
                                  {a}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {endDaySummary?.rescheduled?.count > 0 && (
                          <div className="bg-warning-50 rounded-lg p-3">
                            <p className="text-sm text-warning-800">
                              <strong>{endDaySummary.rescheduled.count} tasks</strong> rescheduled to{' '}
                              <strong>{endDaySummary.rescheduled.date}</strong>
                            </p>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}

              {/* Tasks by Time Slot */}
              {timeSlotOrder.map(slot => {
                const tasks = tasksBySlot[slot];
                if (!tasks || tasks.length === 0) return null;

                const SlotIcon = timeSlotIcons[slot] || Clock;
                const slotLabel = slot === 'unscheduled' ? 'Other Tasks' : `${slot.charAt(0).toUpperCase() + slot.slice(1)} Session`;

                return (
                  <div key={slot} className="card">
                    <div className="p-4 border-b border-surface-200 flex items-center gap-2">
                      <SlotIcon size={18} className="text-primary-500" />
                      <h3 className="font-semibold text-surface-900">{slotLabel}</h3>
                      <span className="text-sm text-surface-500 ml-auto">
                        {tasks.filter(t => t.status === 'completed').length}/{tasks.length} done
                      </span>
                    </div>

                    <div className="divide-y divide-surface-100">
                      {tasks.map(task => {
                        const TaskIcon = taskTypeIcons[task.type] || BookOpen;
                        const isExpanded = expandedTasks.has(task.id);
                        const isUpdating = updatingTaskId === task.id;
                        const subtasksDone = task.subtasks?.filter(s => s.done).length || 0;
                        const totalSubtasks = task.subtasks?.length || 0;

                        return (
                          <div
                            key={task.id}
                            className={clsx(
                              'transition-colors',
                              task.status === 'completed' && 'bg-accent-50/50',
                              task.isCarryover && 'bg-warning-50/50'
                            )}
                          >
                            {/* Task Header */}
                            <div
                              className="p-4 flex items-start gap-3 cursor-pointer hover:bg-surface-50"
                              onClick={() => toggleTaskExpansion(task.id)}
                            >
                              {/* Status Toggle */}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const nextStatus: Record<string, DayTask['status']> = {
                                    pending: 'in-progress',
                                    'in-progress': 'completed',
                                    completed: 'pending',
                                    partial: 'completed',
                                    skipped: 'pending',
                                  };
                                  updateTaskStatus(task.id, nextStatus[task.status]);
                                }}
                                disabled={isUpdating}
                                className="mt-0.5 flex-shrink-0"
                              >
                                {isUpdating ? (
                                  <Loader2 size={22} className="animate-spin text-primary-500" />
                                ) : task.status === 'completed' ? (
                                  <CheckCircle2 size={22} className="text-accent-600" />
                                ) : task.status === 'in-progress' ? (
                                  <div className="w-[22px] h-[22px] rounded-full border-2 border-primary-500 flex items-center justify-center">
                                    <div className="w-3 h-3 rounded-full bg-primary-500" />
                                  </div>
                                ) : (
                                  <Circle size={22} className="text-surface-400" />
                                )}
                              </button>

                              {/* Task Content */}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1 flex-wrap">
                                  <span className={clsx(
                                    'inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium border',
                                    taskTypeColors[task.type] || taskTypeColors.study
                                  )}>
                                    <TaskIcon size={12} />
                                    {task.type}
                                  </span>
                                  {task.isCarryover && (
                                    <span className="badge-warning text-xs">Carryover</span>
                                  )}
                                  {task.priority <= 2 && (
                                    <span className="badge-danger text-xs">Priority</span>
                                  )}
                                </div>

                                <h4 className={clsx(
                                  'font-medium',
                                  task.status === 'completed' ? 'text-surface-500 line-through' : 'text-surface-900'
                                )}>
                                  {task.title}
                                </h4>

                                {task.description && (
                                  <p className="text-sm text-surface-500 mt-0.5">{task.description}</p>
                                )}

                                {totalSubtasks > 0 && (
                                  <div className="flex items-center gap-2 mt-2">
                                    <div className="flex-1 bg-surface-200 rounded-full h-1.5">
                                      <div
                                        className="bg-accent-500 h-1.5 rounded-full transition-all"
                                        style={{ width: `${(subtasksDone / totalSubtasks) * 100}%` }}
                                      />
                                    </div>
                                    <span className="text-xs text-surface-500">
                                      {subtasksDone}/{totalSubtasks}
                                    </span>
                                  </div>
                                )}
                              </div>

                              {/* Time & Expand */}
                              <div className="flex items-center gap-3 flex-shrink-0">
                                <div className="text-right">
                                  <div className="flex items-center gap-1 text-surface-500">
                                    <Clock size={14} />
                                    <span className="text-sm">{task.estimatedHours}h</span>
                                  </div>
                                </div>
                                {totalSubtasks > 0 && (
                                  <ChevronDown
                                    size={18}
                                    className={clsx(
                                      'text-surface-400 transition-transform',
                                      isExpanded && 'rotate-180'
                                    )}
                                  />
                                )}
                              </div>
                            </div>

                            {/* Expanded Subtasks */}
                            {isExpanded && task.subtasks && task.subtasks.length > 0 && (
                              <div className="px-4 pb-4 pl-12 space-y-2">
                                {task.subtasks.map(subtask => (
                                  <button
                                    key={subtask.id}
                                    onClick={() => updateSubtask(task.id, subtask.id, !subtask.done)}
                                    className={clsx(
                                      'w-full flex items-center gap-3 p-2 rounded-lg text-left transition-colors',
                                      subtask.done ? 'bg-accent-50' : 'bg-surface-50 hover:bg-surface-100'
                                    )}
                                  >
                                    {subtask.done ? (
                                      <Check size={16} className="text-accent-600 flex-shrink-0" />
                                    ) : (
                                      <Square size={16} className="text-surface-400 flex-shrink-0" />
                                    )}
                                    <span className={clsx(
                                      'text-sm',
                                      subtask.done ? 'text-surface-500 line-through' : 'text-surface-700'
                                    )}>
                                      {subtask.title}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sidebar */}
            <div className="space-y-6">
              {/* AI Briefing */}
              {dailyPlan.aiBriefing ? (
                <div className="card p-6 bg-gradient-to-br from-primary-50 to-accent-50 border-primary-200">
                  <div className="flex items-center gap-2 mb-4">
                    <Sparkles className="text-primary-600" size={20} />
                    <h3 className="font-semibold text-surface-900">AI Briefing</h3>
                  </div>

                  <p className="text-surface-700 mb-4">{dailyPlan.aiBriefing.greeting}</p>

                  {dailyPlan.aiBriefing.todaysFocus?.length > 0 && (
                    <div className="mb-4">
                      <h4 className="font-medium text-surface-900 mb-2">Today's Focus</h4>
                      <ul className="space-y-1">
                        {dailyPlan.aiBriefing.todaysFocus.map((focus: string, i: number) => (
                          <li key={i} className="text-sm text-surface-700 flex items-start gap-2">
                            <Target size={14} className="text-primary-500 mt-0.5 flex-shrink-0" />
                            {focus}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {dailyPlan.aiBriefing.warnings?.length > 0 && (
                    <div className="mb-4 bg-warning-50 rounded-lg p-3">
                      <h4 className="font-medium text-warning-700 mb-2 flex items-center gap-1">
                        <AlertTriangle size={14} />
                        Heads Up
                      </h4>
                      <ul className="space-y-1">
                        {dailyPlan.aiBriefing.warnings.map((warning: string, i: number) => (
                          <li key={i} className="text-sm text-warning-700">{warning}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="border-t border-primary-200 pt-4">
                    <p className="text-sm text-primary-700 italic">
                      "{dailyPlan.aiBriefing.motivationalMessage}"
                    </p>
                  </div>

                  {dailyPlan.aiBriefing.tips?.length > 0 && (
                    <div className="mt-4">
                      <h4 className="font-medium text-surface-900 mb-2">Pro Tips</h4>
                      <ul className="space-y-1">
                        {dailyPlan.aiBriefing.tips.map((tip: string, i: number) => (
                          <li key={i} className="text-xs text-surface-600 flex items-start gap-2">
                            <span className="text-accent-500">•</span>
                            {tip}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="card p-6 text-center">
                  <Sparkles size={32} className="mx-auto text-surface-300 mb-3" />
                  <h3 className="font-medium text-surface-900 mb-2">AI Study Coach</h3>
                  <p className="text-sm text-surface-500 mb-4">
                    Get personalized guidance for today's study session.
                  </p>
                  <button
                    onClick={generateBriefing}
                    disabled={isBriefingLoading}
                    className="btn-primary btn-md w-full inline-flex items-center justify-center gap-2"
                  >
                    {isBriefingLoading ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
                    Generate Briefing
                  </button>
                </div>
              )}

              {/* Due Revisions */}
              {dailyPlan.dueRevisions && dailyPlan.dueRevisions.length > 0 && (
                <div className="card p-4">
                  <h3 className="font-semibold text-surface-900 mb-3 flex items-center gap-2">
                    <Brain size={16} className="text-amber-500" />
                    Due Revisions ({dailyPlan.dueRevisions.length})
                  </h3>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {dailyPlan.dueRevisions.map((rev: any) => (
                      <Link
                        key={rev.topicId}
                        href={`/topics/${rev.topicId}`}
                        className="block p-2 bg-amber-50 rounded-lg hover:bg-amber-100 transition-colors"
                      >
                        <p className="text-sm font-medium text-surface-900">{rev.topicName}</p>
                        <p className="text-xs text-amber-600">
                          {rev.revisionType?.toUpperCase()} • {rev.subject}
                        </p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Phase Info */}
              {dailyPlan.currentPhase && (
                <div className="card p-4">
                  <h3 className="font-semibold text-surface-900 mb-2">Current Phase</h3>
                  <p className="text-primary-600 font-medium">{dailyPlan.currentPhase.name}</p>
                  {dailyPlan.currentPhase.type && (
                    <p className="text-sm text-surface-500 capitalize">{dailyPlan.currentPhase.type}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
