'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import Sidebar from '@/components/layout/Sidebar';
import Calendar from '@/components/schedule/Calendar';
import apiClient from '@/lib/api';
import {
  Plus,
  Calendar as CalendarIcon,
  Target,
  Clock,
  TrendingUp,
  AlertTriangle,
  Sparkles,
  ChevronRight,
  CheckCircle,
  Circle,
  Play,
  FileText,
  RefreshCw,
  BookOpen,
  Trash2,
  ExternalLink,
  MessageSquare,
} from 'lucide-react';
import ScheduleChatPanel from '@/components/schedule/ScheduleChatPanel';
import Link from 'next/link';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { format, parseISO, differenceInDays } from 'date-fns';

interface ScheduleStats {
  totalDays: number;
  daysCompleted: number;
  daysRemaining: number;
  blocksCompleted: number;
  totalBlocks: number;
  overallProgress: number;
  blockProgress: number;
  averageHoursPerDay: number;
  onTrack: boolean;
  behindByDays?: number;
  examDate: string;
  examName: string;
}

interface DailyPlan {
  date: string;
  dayType: string;
  tasks: any[];
  targetHours: number;
  actualHours: number;
  completionPercentage: number;
  isTestDay: boolean;
  currentBlock?: { id: string; name: string };
  currentPhase?: { id: string; name: string };
  dueRevisions?: any[];
  examCountdown: number;
  aiBriefing?: any;
}

const TASK_TYPE_ICONS: Record<string, React.ReactNode> = {
  study: <BookOpen size={14} />,
  revision: <RefreshCw size={14} />,
  test: <FileText size={14} />,
  gt: <Target size={14} />,
  rest: <Circle size={14} />,
  analysis: <TrendingUp size={14} />,
};

export default function SchedulePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [schedule, setSchedule] = useState<any>(null);
  const [stats, setStats] = useState<ScheduleStats | null>(null);
  const [todayPlan, setTodayPlan] = useState<DailyPlan | null>(null);
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [selectedDayPlan, setSelectedDayPlan] = useState<DailyPlan | null>(null);
  const [dailyPlans, setDailyPlans] = useState<Record<string, any>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isGeneratingBriefing, setIsGeneratingBriefing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user) {
      loadSchedule();
    }
  }, [user]);

  useEffect(() => {
    if (selectedDate && schedule) {
      loadDayPlan(selectedDate);
    }
  }, [selectedDate, schedule]);

  async function loadSchedule() {
    setIsLoading(true);
    try {
      const [scheduleRes, statsRes] = await Promise.all([
        apiClient.schedule.getActive(),
        apiClient.schedule.getStats(),
      ]);

      if (scheduleRes.success && scheduleRes.data) {
        setSchedule(scheduleRes.data);
      }

      if (statsRes.success && statsRes.data) {
        setStats(statsRes.data);
      }

      // Load today's plan
      const today = format(new Date(), 'yyyy-MM-dd');
      const todayRes = await apiClient.schedule.getDailyPlan(today);
      if (todayRes.success && todayRes.data) {
        setTodayPlan(todayRes.data);
        setDailyPlans(prev => ({ ...prev, [today]: todayRes.data }));
      }
    } catch (error) {
      console.error('Failed to load schedule:', error);
    } finally {
      setIsLoading(false);
    }
  }

  async function loadDayPlan(date: string) {
    try {
      const res = await apiClient.schedule.getDailyPlan(date);
      if (res.success && res.data) {
        setSelectedDayPlan(res.data);
        setDailyPlans(prev => ({ ...prev, [date]: res.data }));
      }
    } catch (error) {
      console.error('Failed to load day plan:', error);
    }
  }

  async function updateTaskStatus(taskId: string, status: string) {
    if (!selectedDayPlan) return;

    try {
      const res = await apiClient.schedule.updateTask(selectedDayPlan.date, {
        taskId,
        status,
      });

      if (res.success) {
        // Update local state
        setSelectedDayPlan(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            tasks: prev.tasks.map(t =>
              t.id === taskId ? { ...t, status } : t
            ),
            completionPercentage: res.data.completionPercentage,
            actualHours: res.data.actualHours,
          };
        });
        toast.success('Task updated');
      }
    } catch (error) {
      toast.error('Failed to update task');
    }
  }

  async function generateBriefing() {
    if (!selectedDayPlan) return;

    setIsGeneratingBriefing(true);
    try {
      const res = await apiClient.schedule.getDailyBriefing(selectedDayPlan.date);
      if (res.success && res.data) {
        setSelectedDayPlan(prev => prev ? { ...prev, aiBriefing: res.data.briefing } : prev);
        toast.success('Briefing generated!');
      }
    } catch (error) {
      toast.error('Failed to generate briefing');
    } finally {
      setIsGeneratingBriefing(false);
    }
  }

  async function handleDeleteSchedule() {
    if (!schedule) return;

    if (!confirm('Delete this schedule? This will remove all schedule data and allow you to create a new one. This action cannot be undone.')) {
      return;
    }

    setIsDeleting(true);
    try {
      const res = await apiClient.schedule.delete(schedule.id);
      if (res.success) {
        toast.success('Schedule deleted. You can now create a new one.');
        setSchedule(null);
        setStats(null);
        setTodayPlan(null);
        setSelectedDayPlan(null);
        setDailyPlans({});
      }
    } catch (error) {
      toast.error('Failed to delete schedule');
    } finally {
      setIsDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <div className="animate-pulse">Loading...</div>
      </div>
    );
  }

  if (!user) {
    router.push('/login');
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <div className="animate-pulse">Redirecting to login...</div>
      </div>
    );
  }

  // No schedule yet
  if (!isLoading && !schedule) {
    return (
      <div className="min-h-screen bg-surface-50 flex">
        <Sidebar />
        <main className="flex-1 p-6 lg:p-8 overflow-auto">
          <div className="max-w-2xl mx-auto">
            <div className="card p-8 text-center">
              <CalendarIcon size={48} className="mx-auto text-surface-300 mb-4" />
              <h2 className="text-xl font-semibold text-surface-900 mb-2">
                No Study Schedule Yet
              </h2>
              <p className="text-surface-500 mb-6">
                Create or import a study schedule to get started with AI-powered daily planning.
              </p>
              <div className="flex gap-3 justify-center">
                <Link
                  href="/schedule/import"
                  className="btn-primary btn-lg inline-flex items-center gap-2"
                >
                  <Plus size={18} />
                  Import Schedule
                </Link>
                <Link
                  href="/schedule/new"
                  className="btn-secondary btn-lg inline-flex items-center gap-2"
                >
                  <Sparkles size={18} />
                  Create with AI
                </Link>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-50 flex">
      <Sidebar />

      <main className="flex-1 p-6 lg:p-8 overflow-auto">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-bold text-surface-900">Study Schedule</h1>
              {stats && (
                <p className="text-surface-500 mt-1">
                  {stats.examName} • {stats.daysRemaining} days remaining
                </p>
              )}
            </div>
            <div className="flex items-center gap-3">
              {schedule && (
                <button
                  onClick={handleDeleteSchedule}
                  disabled={isDeleting}
                  className="btn-ghost btn-sm inline-flex items-center gap-1 text-danger-600 hover:bg-danger-50"
                  title="Delete schedule and start fresh"
                >
                  <Trash2 size={14} />
                  Reset
                </button>
              )}
              <Link
                href="/schedule/import"
                className="btn-secondary btn-sm inline-flex items-center gap-1"
              >
                <Plus size={14} />
                Import
              </Link>
              {schedule && (
                <Link
                  href={`/schedule/${schedule.id}/extend`}
                  className="btn-primary btn-sm inline-flex items-center gap-1"
                >
                  <Sparkles size={14} />
                  Extend with AI
                </Link>
              )}
            </div>
          </div>

          {/* Stats Cards */}
          {stats && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div className="card p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Target size={18} className="text-primary-500" />
                  <span className="text-sm text-surface-500">Exam Countdown</span>
                </div>
                <p className="text-2xl font-bold text-surface-900">{stats.daysRemaining}</p>
                <p className="text-xs text-surface-500">days to go</p>
              </div>

              <div className="card p-4">
                <div className="flex items-center gap-2 mb-2">
                  <TrendingUp size={18} className="text-accent-500" />
                  <span className="text-sm text-surface-500">Progress</span>
                </div>
                <p className="text-2xl font-bold text-surface-900">{stats.blockProgress}%</p>
                <p className="text-xs text-surface-500">
                  {stats.blocksCompleted}/{stats.totalBlocks} blocks
                </p>
              </div>

              <div className="card p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Clock size={18} className="text-amber-500" />
                  <span className="text-sm text-surface-500">Avg Hours/Day</span>
                </div>
                <p className="text-2xl font-bold text-surface-900">{stats.averageHoursPerDay}</p>
                <p className="text-xs text-surface-500">hours studied</p>
              </div>

              <div className="card p-4">
                <div className="flex items-center gap-2 mb-2">
                  {stats.onTrack ? (
                    <CheckCircle size={18} className="text-accent-500" />
                  ) : (
                    <AlertTriangle size={18} className="text-danger-500" />
                  )}
                  <span className="text-sm text-surface-500">Status</span>
                </div>
                <p className={clsx(
                  'text-lg font-bold',
                  stats.onTrack ? 'text-accent-600' : 'text-danger-600'
                )}>
                  {stats.onTrack ? 'On Track' : 'Behind'}
                </p>
                {stats.behindByDays && (
                  <p className="text-xs text-danger-500">by {stats.behindByDays} days</p>
                )}
              </div>
            </div>
          )}

          {/* Main Content */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Calendar */}
            <div className="lg:col-span-2">
              <Calendar
                schedule={schedule}
                dailyPlans={dailyPlans}
                onDayClick={setSelectedDate}
                selectedDate={selectedDate}
              />
            </div>

            {/* Day Detail Panel */}
            <div className="space-y-4">
              {/* Selected Day Header */}
              <div className="card p-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-surface-900">
                      {format(parseISO(selectedDate), 'EEEE, MMM d')}
                    </h3>
                    {selectedDayPlan?.currentBlock && (
                      <p className="text-sm text-surface-500">
                        {selectedDayPlan.currentBlock.name}
                      </p>
                    )}
                  </div>
                  {selectedDayPlan && (
                    <div className="text-right">
                      <p className="text-2xl font-bold text-surface-900">
                        {selectedDayPlan.completionPercentage}%
                      </p>
                      <p className="text-xs text-surface-500">complete</p>
                    </div>
                  )}
                </div>

                {/* Progress bar */}
                {selectedDayPlan && (
                  <div className="progress-bar h-2">
                    <div
                      className="progress-bar-fill bg-primary-500"
                      style={{ width: `${selectedDayPlan.completionPercentage}%` }}
                    />
                  </div>
                )}
              </div>

              {/* AI Briefing */}
              {selectedDayPlan && (
                <div className="card p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Sparkles size={16} className="text-primary-500" />
                      <h4 className="font-medium text-surface-900">AI Briefing</h4>
                    </div>
                    <button
                      onClick={generateBriefing}
                      disabled={isGeneratingBriefing}
                      className="btn-ghost btn-sm text-primary-600"
                    >
                      {isGeneratingBriefing ? (
                        <RefreshCw size={14} className="animate-spin" />
                      ) : (
                        'Generate'
                      )}
                    </button>
                  </div>

                  {selectedDayPlan.aiBriefing ? (
                    <div className="space-y-3 text-sm">
                      <p className="text-surface-700">{selectedDayPlan.aiBriefing.greeting}</p>
                      {selectedDayPlan.aiBriefing.motivationalMessage && (
                        <p className="text-primary-600 italic">
                          {selectedDayPlan.aiBriefing.motivationalMessage}
                        </p>
                      )}
                      {selectedDayPlan.aiBriefing.tips?.length > 0 && (
                        <div className="bg-surface-50 rounded-lg p-3">
                          <p className="font-medium text-surface-700 mb-1">Tips:</p>
                          <ul className="list-disc list-inside text-surface-600 space-y-1">
                            {selectedDayPlan.aiBriefing.tips.map((tip: string, i: number) => (
                              <li key={i}>{tip}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-surface-500">
                      Click Generate to get personalized study advice for this day.
                    </p>
                  )}
                </div>
              )}

              {/* Tasks */}
              {selectedDayPlan && (
                <div className="card">
                  <div className="p-4 border-b border-surface-200 flex items-center justify-between">
                    <h4 className="font-medium text-surface-900">Tasks</h4>
                    <Link
                      href={`/schedule/daily/${selectedDate}`}
                      className="text-xs text-primary-600 hover:text-primary-700 flex items-center gap-1"
                    >
                      View Details
                      <ExternalLink size={12} />
                    </Link>
                  </div>
                  <div className="divide-y divide-surface-100">
                    {selectedDayPlan.tasks.length === 0 ? (
                      <div className="p-4 text-center text-surface-500 text-sm">
                        No tasks scheduled
                      </div>
                    ) : (
                      selectedDayPlan.tasks.map(task => (
                        <div
                          key={task.id}
                          className="p-3 flex items-center gap-3 hover:bg-surface-50"
                        >
                          <button
                            onClick={() => updateTaskStatus(
                              task.id,
                              task.status === 'completed' ? 'pending' : 'completed'
                            )}
                            className={clsx(
                              'w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0',
                              task.status === 'completed'
                                ? 'bg-accent-500 border-accent-500 text-white'
                                : 'border-surface-300 hover:border-primary-500'
                            )}
                          >
                            {task.status === 'completed' && <CheckCircle size={12} />}
                          </button>
                          <div className="flex-1 min-w-0">
                            <p className={clsx(
                              'text-sm font-medium',
                              task.status === 'completed'
                                ? 'text-surface-400 line-through'
                                : 'text-surface-900'
                            )}>
                              {task.title}
                            </p>
                            <div className="flex items-center gap-2 text-xs text-surface-500">
                              {TASK_TYPE_ICONS[task.type]}
                              <span>{task.estimatedHours}h</span>
                            </div>
                          </div>
                          {task.status === 'in-progress' && (
                            <span className="badge-warning text-xs">In Progress</span>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Due Revisions */}
              {selectedDayPlan?.dueRevisions && selectedDayPlan.dueRevisions.length > 0 && (
                <div className="card p-4">
                  <h4 className="font-medium text-surface-900 mb-3 flex items-center gap-2">
                    <RefreshCw size={16} className="text-amber-500" />
                    Due Revisions
                  </h4>
                  <div className="space-y-2">
                    {selectedDayPlan.dueRevisions.map((rev: any) => (
                      <Link
                        key={rev.topicId}
                        href={`/topics/${rev.topicId}`}
                        className="block p-2 bg-amber-50 rounded-lg hover:bg-amber-100 transition-colors"
                      >
                        <p className="text-sm font-medium text-surface-900">{rev.topicName}</p>
                        <p className="text-xs text-amber-600">
                          {rev.revisionType.toUpperCase()} revision due
                        </p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Phases Overview */}
          {schedule?.phases && schedule.phases.length > 0 && (
            <div className="mt-6">
              <h3 className="text-lg font-semibold text-surface-900 mb-4">Study Phases</h3>
              <div className="space-y-3">
                {schedule.phases.map((phase: any) => {
                  const completedBlocks = phase.blocks?.filter((b: any) => b.status === 'completed').length || 0;
                  const totalBlocks = phase.blocks?.length || 0;
                  const progress = totalBlocks > 0 ? (completedBlocks / totalBlocks) * 100 : 0;

                  return (
                    <div key={phase.id} className="card p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <h4 className="font-medium text-surface-900">{phase.name}</h4>
                          <p className="text-sm text-surface-500">
                            {phase.startDate} → {phase.endDate}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-medium text-surface-700">
                            {completedBlocks}/{totalBlocks} blocks
                          </p>
                          <p className="text-xs text-surface-500">{Math.round(progress)}%</p>
                        </div>
                      </div>
                      <div className="progress-bar h-2 mb-3">
                        <div
                          className="progress-bar-fill bg-primary-500"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {phase.blocks?.map((block: any) => (
                          <span
                            key={block.id}
                            className={clsx(
                              'text-xs px-2 py-1 rounded',
                              block.status === 'completed'
                                ? 'bg-accent-100 text-accent-700'
                                : block.status === 'in-progress'
                                ? 'bg-primary-100 text-primary-700'
                                : 'bg-surface-100 text-surface-600'
                            )}
                          >
                            {block.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Floating Chat Button */}
        <button
          onClick={() => setIsChatOpen(true)}
          className="fixed bottom-6 right-6 btn-primary rounded-full p-4 shadow-lg hover:shadow-xl transition-all flex items-center gap-2 z-40"
        >
          <MessageSquare size={24} />
          <span className="hidden sm:inline">AI Assistant</span>
        </button>

        {/* Chat Panel */}
        <ScheduleChatPanel
          isOpen={isChatOpen}
          onClose={() => setIsChatOpen(false)}
          selectedDate={selectedDate}
          onPlanSaved={(date, plan) => {
            setDailyPlans(prev => ({ ...prev, [date]: plan }));
            if (date === selectedDate) {
              setSelectedDayPlan(plan);
            }
            loadDayPlan(date);
          }}
        />
      </main>
    </div>
  );
}
