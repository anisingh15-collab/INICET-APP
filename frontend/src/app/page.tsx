'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import { apiClient } from '@/lib/api';
import Link from 'next/link';
import Sidebar from '@/components/layout/Sidebar';
import {
  BookOpen,
  ClipboardList,
  CreditCard,
  MessageSquare,
  Target,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Clock,
  Flame,
  ArrowRight,
  BarChart3,
} from 'lucide-react';
import clsx from 'clsx';

// Types
interface Topic {
  id: string;
  name: string;
  subject: string;
  status: string;
  priority: string;
  stats: { totalQs: number; accuracy: number };
  checklist: Record<string, { done: boolean }>;
}

interface Session {
  id: string;
  questionCount: number;
  correctCount: number;
  sessionDate: string;
}

interface DashboardStats {
  todayQs: number;
  weekQs: number;
  accuracy: number;
  streak: number;
  openLoops: number;
}

// Week pattern configuration
const DEFAULT_WEEK_PATTERN: Record<string, 'build' | 'maintenance' | 'test'> = {
  sun: 'maintenance',
  mon: 'build',
  tue: 'build',
  wed: 'maintenance',
  thu: 'build',
  fri: 'build',
  sat: 'test',
};

const DAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

const DAY_TYPE_CONFIG = {
  build: {
    gradient: 'from-primary-600 to-primary-700',
    icon: '🔨',
    title: 'BUILD DAY',
    subtitle: 'New topics, QBank practice, Anki generation',
  },
  test: {
    gradient: 'from-purple-600 to-purple-700',
    icon: '📝',
    title: 'TEST DAY',
    subtitle: 'GTs, mock tests, weak area analysis',
  },
  maintenance: {
    gradient: 'from-accent-600 to-accent-700',
    icon: '🔄',
    title: 'MAINTENANCE DAY',
    subtitle: 'R2/R7 reviews, Anki revision, consolidation',
  },
};

// Loading skeleton components
function StatCardSkeleton() {
  return (
    <div className="stat-card">
      <div className="skeleton h-4 w-20 mb-2" />
      <div className="skeleton h-8 w-16" />
    </div>
  );
}

function TopicCardSkeleton() {
  return (
    <div className="card p-4">
      <div className="skeleton h-5 w-3/4 mb-2" />
      <div className="skeleton h-4 w-1/2" />
    </div>
  );
}

// Stat Card Component
function StatCard({
  label,
  value,
  icon: Icon,
  trend,
  color = 'primary',
}: {
  label: string;
  value: string | number;
  icon: React.ElementType;
  trend?: { value: number; positive: boolean };
  color?: 'primary' | 'accent' | 'warning' | 'danger';
}) {
  const colorClasses = {
    primary: 'text-primary-600 bg-primary-50',
    accent: 'text-accent-600 bg-accent-50',
    warning: 'text-warning-600 bg-warning-50',
    danger: 'text-danger-600 bg-danger-50',
  };

  return (
    <div className="stat-card">
      <div className="flex items-center justify-between mb-2">
        <span className="stat-label">{label}</span>
        <div className={clsx('p-2 rounded-lg', colorClasses[color])}>
          <Icon size={18} />
        </div>
      </div>
      <p className="stat-value">{value}</p>
      {trend && (
        <p
          className={clsx(
            'text-xs font-medium mt-1',
            trend.positive ? 'text-accent-600' : 'text-danger-600'
          )}
        >
          {trend.positive ? '↑' : '↓'} {Math.abs(trend.value)}% vs last week
        </p>
      )}
    </div>
  );
}

// Quick Action Button
function QuickAction({
  href,
  icon: Icon,
  label,
  description,
}: {
  href: string;
  icon: React.ElementType;
  label: string;
  description: string;
}) {
  return (
    <Link href={href} className="card-hover p-4 flex items-start gap-3 group">
      <div className="p-2 rounded-lg bg-primary-50 text-primary-600 group-hover:bg-primary-100 transition-colors">
        <Icon size={20} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-medium text-surface-900 group-hover:text-primary-600 transition-colors">
          {label}
        </p>
        <p className="text-sm text-surface-500 line-clamp-1">{description}</p>
      </div>
      <ArrowRight
        size={16}
        className="text-surface-300 group-hover:text-primary-500 transition-colors mt-1"
      />
    </Link>
  );
}

// Topic List Item
function TopicListItem({ topic }: { topic: Topic }) {
  const completedCount = Object.values(topic.checklist).filter((item) => item.done).length;
  const progress = (completedCount / 7) * 100;

  return (
    <Link
      href={`/topics/${topic.id}`}
      className="flex items-center gap-3 p-3 rounded-lg hover:bg-surface-50 transition-colors group"
    >
      <div className="flex-1 min-w-0">
        <p className="font-medium text-surface-900 truncate group-hover:text-primary-600 transition-colors">
          {topic.name}
        </p>
        <p className="text-xs text-surface-500">{topic.subject}</p>
      </div>
      <div className="flex items-center gap-2">
        <div className="w-16 h-1.5 bg-surface-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-accent-500 rounded-full transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
        <span className="text-xs text-surface-500 w-8">{completedCount}/7</span>
      </div>
    </Link>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [topics, setTopics] = useState<Topic[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Get today's info
  const today = new Date();
  const dayName = DAY_NAMES[today.getDay()];
  const todayType = DEFAULT_WEEK_PATTERN[dayName];
  const dayConfig = DAY_TYPE_CONFIG[todayType];

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [authLoading, user, router]);

  // Fetch data
  useEffect(() => {
    async function fetchData() {
      if (!user) return;

      try {
        setError(null);
        const [topicsRes, sessionsRes] = await Promise.all([
          apiClient.getTopics(),
          apiClient.getQBankSessions(),
        ]);

        if (topicsRes.success && topicsRes.data) {
          setTopics(topicsRes.data.topics || []);
        }
        if (sessionsRes.success && sessionsRes.data) {
          setSessions(sessionsRes.data.sessions || []);
        }
      } catch (err) {
        setError('Failed to load dashboard data. Please try again.');
        console.error('Dashboard fetch error:', err);
      } finally {
        setIsLoading(false);
      }
    }

    if (user) {
      fetchData();
    }
  }, [user]);

  // Calculate stats
  const stats = useMemo<DashboardStats>(() => {
    const todayStr = today.toISOString().split('T')[0];
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);

    const todaySessions = sessions.filter(
      (s) => s.sessionDate?.split('T')[0] === todayStr
    );
    const weekSessions = sessions.filter(
      (s) => new Date(s.sessionDate) >= weekAgo
    );

    const todayQs = todaySessions.reduce((sum, s) => sum + (s.questionCount || 0), 0);
    const weekQs = weekSessions.reduce((sum, s) => sum + (s.questionCount || 0), 0);

    const totalQs = sessions.reduce((sum, s) => sum + (s.questionCount || 0), 0);
    const totalCorrect = sessions.reduce((sum, s) => sum + (s.correctCount || 0), 0);
    const accuracy = totalQs > 0 ? Math.round((totalCorrect / totalQs) * 100) : 0;

    const openLoops = topics.filter(
      (t) => t.status === 'in-progress' || t.status === 'review'
    ).length;

    return {
      todayQs,
      weekQs,
      accuracy,
      streak: 7, // TODO: Calculate actual streak
      openLoops,
    };
  }, [sessions, topics, today]);

  // Filter topics by status
  const inProgressTopics = useMemo(
    () => topics.filter((t) => t.status === 'in-progress'),
    [topics]
  );
  const reviewTopics = useMemo(
    () => topics.filter((t) => t.status === 'review'),
    [topics]
  );

  // Loading state
  if (authLoading || isLoading) {
    return (
      <div className="min-h-screen bg-surface-50 flex">
        <Sidebar />
        <main className="flex-1 p-6 lg:p-8">
          <div className="max-w-7xl mx-auto">
            {/* Header skeleton */}
            <div className="skeleton h-32 rounded-xl mb-6" />

            {/* Stats skeleton */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              {[1, 2, 3, 4].map((i) => (
                <StatCardSkeleton key={i} />
              ))}
            </div>

            {/* Content skeleton */}
            <div className="grid md:grid-cols-2 gap-6">
              <div className="card p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <TopicCardSkeleton key={i} />
                ))}
              </div>
              <div className="card p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <TopicCardSkeleton key={i} />
                ))}
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-screen bg-surface-50 flex">
        <Sidebar />
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="text-center">
            <AlertCircle className="mx-auto text-danger-500 mb-4" size={48} />
            <h2 className="text-lg font-semibold text-surface-900 mb-2">
              Something went wrong
            </h2>
            <p className="text-surface-500 mb-4">{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="btn-primary btn-md"
            >
              Try Again
            </button>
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
          {/* Day Type Banner */}
          <div
            className={clsx(
              'rounded-xl p-6 mb-6 bg-gradient-to-r text-white',
              dayConfig.gradient
            )}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm opacity-90 uppercase tracking-wide">
                  {today.toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                  })}
                </p>
                <h2 className="text-2xl font-bold mt-1 flex items-center gap-2">
                  <span>{dayConfig.icon}</span>
                  {dayConfig.title}
                </h2>
                <p className="mt-2 opacity-90">{dayConfig.subtitle}</p>
              </div>
              <div className="text-right hidden sm:block">
                <p className="text-4xl font-bold">{stats.todayQs}</p>
                <p className="text-sm opacity-90">Questions Today</p>
              </div>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <StatCard
              label="Today's Qs"
              value={stats.todayQs}
              icon={Target}
              color="primary"
            />
            <StatCard
              label="This Week"
              value={stats.weekQs}
              icon={BarChart3}
              color="accent"
            />
            <StatCard
              label="Accuracy"
              value={`${stats.accuracy}%`}
              icon={TrendingUp}
              color={stats.accuracy >= 70 ? 'accent' : stats.accuracy >= 50 ? 'warning' : 'danger'}
            />
            <StatCard
              label="Streak"
              value={`${stats.streak} days`}
              icon={Flame}
              color="warning"
            />
          </div>

          {/* Quick Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <QuickAction
              href="/topics"
              icon={BookOpen}
              label="Topics"
              description="Manage study topics"
            />
            <QuickAction
              href="/qbank/log"
              icon={ClipboardList}
              label="Log QBank"
              description="Record practice session"
            />
            <QuickAction
              href="/anki/generate"
              icon={CreditCard}
              label="Anki Cards"
              description="Generate flashcards"
            />
            <QuickAction
              href="/chat"
              icon={MessageSquare}
              label="AI Chat"
              description="Study assistant"
            />
          </div>

          {/* Topics Lists */}
          <div className="grid md:grid-cols-2 gap-6">
            {/* In Progress */}
            <div className="card">
              <div className="p-4 border-b border-surface-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock size={18} className="text-primary-600" />
                  <h3 className="font-semibold text-surface-900">
                    In Progress ({inProgressTopics.length})
                  </h3>
                </div>
                <Link
                  href="/topics?status=in-progress"
                  className="text-sm text-primary-600 hover:text-primary-700"
                >
                  View all
                </Link>
              </div>
              <div className="p-2">
                {inProgressTopics.length === 0 ? (
                  <div className="empty-state py-8">
                    <BookOpen className="empty-state-icon" />
                    <p className="empty-state-description">
                      No topics in progress. Start a new topic!
                    </p>
                    <Link href="/topics/new" className="btn-primary btn-sm mt-4">
                      Add Topic
                    </Link>
                  </div>
                ) : (
                  <div className="divide-y divide-surface-100">
                    {inProgressTopics.slice(0, 5).map((topic) => (
                      <TopicListItem key={topic.id} topic={topic} />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Review */}
            <div className="card">
              <div className="p-4 border-b border-surface-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={18} className="text-accent-600" />
                  <h3 className="font-semibold text-surface-900">
                    Review ({reviewTopics.length})
                  </h3>
                </div>
                <Link
                  href="/topics?status=review"
                  className="text-sm text-primary-600 hover:text-primary-700"
                >
                  View all
                </Link>
              </div>
              <div className="p-2">
                {reviewTopics.length === 0 ? (
                  <div className="empty-state py-8">
                    <CheckCircle2 className="empty-state-icon" />
                    <p className="empty-state-description">
                      No topics in review. Complete a topic to see it here.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-surface-100">
                    {reviewTopics.slice(0, 5).map((topic) => (
                      <TopicListItem key={topic.id} topic={topic} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Open Loops Alert */}
          {stats.openLoops > 0 && (
            <div className="mt-6 alert-warning">
              <AlertCircle size={20} className="flex-shrink-0" />
              <div>
                <p className="font-medium">
                  You have {stats.openLoops} open loop{stats.openLoops > 1 ? 's' : ''}
                </p>
                <p className="text-sm opacity-90 mt-1">
                  Complete your in-progress topics before starting new ones for better retention.
                </p>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
