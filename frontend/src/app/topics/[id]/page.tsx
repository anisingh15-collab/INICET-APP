'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import Sidebar from '@/components/layout/Sidebar';
import apiClient from '@/lib/api';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Clock,
  Target,
  AlertTriangle,
  FileText,
  CreditCard,
  ClipboardList,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import clsx from 'clsx';

interface ChecklistItem {
  done: boolean;
  completedAt: string | null;
  sessionId?: string;
  exportId?: string;
  docId?: string;
  testId?: string;
  count?: number;
}

interface Topic {
  id: string;
  name: string;
  subject: string;
  system: string;
  status: string;
  priority: string;
  tags: string[];
  dueDate: string | null;
  checklist: Record<string, ChecklistItem>;
  closureRequirements: Record<string, boolean>;
  stats: {
    totalQs: number;
    accuracy: number;
    avgTimePerQ: number;
    conceptGaps: number;
    executionErrors: number;
  };
}

const checklistItems = [
  { key: 'notesPass', label: 'Notes Pass', icon: FileText, description: 'Complete first read-through' },
  { key: 'timedQs', label: 'Timed Questions', icon: Clock, description: 'Complete timed practice session' },
  { key: 'mistakeList', label: 'Mistake List', icon: AlertTriangle, description: 'Document all wrong/guessed answers' },
  { key: 'ankiExport', label: 'Anki Export', icon: CreditCard, description: 'Generate Anki cards from mistakes' },
  { key: 'microCrn', label: 'Micro-CRN', icon: Sparkles, description: 'Generate high-yield review notes' },
  { key: 'e1p', label: 'Emergency 1-Pager (Optional)', icon: FileText, description: 'Generate last-minute revision sheet' },
  { key: 'miniTest', label: '7-Day Mini Test', icon: Target, description: 'Complete retention test after 7 days' },
];

export default function TopicWorkspacePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const params = useParams();
  const topicId = params.id as string;
  
  const [topic, setTopic] = useState<Topic | null>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user && topicId) {
      loadTopic();
    }
  }, [user, topicId]);

  async function loadTopic() {
    setIsLoading(true);
    try {
      const [topicRes, sessionsRes] = await Promise.all([
        apiClient.getTopic(topicId),
        apiClient.getSessions({ topicId }),
      ]);

      if (topicRes.success && topicRes.data) {
        setTopic(topicRes.data);
      }
      if (sessionsRes.success && sessionsRes.data) {
        setSessions(sessionsRes.data.sessions.slice(0, 5));
      }
    } catch (error) {
      toast.error('Failed to load topic');
    } finally {
      setIsLoading(false);
    }
  }

  async function toggleChecklist(key: string) {
    if (!topic) return;
    
    const currentValue = topic.checklist[key]?.done || false;
    setIsUpdating(key);

    try {
      const res = await apiClient.updateChecklist(topicId, {
        item: key,
        done: !currentValue,
      });

      if (res.success) {
        // Reload topic to get updated state
        loadTopic();
        toast.success(!currentValue ? 'Marked as complete!' : 'Marked as incomplete');
      }
    } catch (error) {
      toast.error('Failed to update checklist');
    } finally {
      setIsUpdating(null);
    }
  }

  async function updateStatus(newStatus: string) {
    if (!topic) return;

    try {
      const res = await apiClient.updateTopic(topicId, { status: newStatus });
      if (res.success) {
        setTopic({ ...topic, status: newStatus });
        toast.success('Status updated');
      }
    } catch (error) {
      toast.error('Failed to update status');
    }
  }

  if (loading || !user || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <div className="animate-pulse">Loading...</div>
      </div>
    );
  }

  if (!topic) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <p>Topic not found</p>
      </div>
    );
  }

  const completedCount = Object.values(topic.checklist).filter(item => item.done).length;
  const canClose = Object.values(topic.closureRequirements).filter(Boolean).length >= 4; // At least 4 requirements

  return (
    <div className="min-h-screen bg-surface-50 flex">
      <Sidebar />

      <main className="flex-1 p-6 lg:p-8 overflow-auto">
        {/* Header */}
        <div className="mb-6">
          <Link
            href="/topics"
            className="inline-flex items-center gap-2 text-surface-500 hover:text-surface-700 mb-4"
          >
            <ArrowLeft size={18} />
            Back to Topics
          </Link>

          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-surface-900">{topic.name}</h1>
              <p className="text-surface-500 mt-1">
                {topic.subject} · {topic.system}
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                {topic.tags.map((tag) => (
                  <span key={tag} className="badge-neutral">
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <select
                value={topic.status}
                onChange={(e) => updateStatus(e.target.value)}
                className="select"
              >
                <option value="backlog">Backlog</option>
                <option value="in-progress">In Progress</option>
                <option value="review">Review</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Checklist */}
          <div className="lg:col-span-2">
            <div className="card p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-surface-900">
                  Completion Checklist
                </h2>
                <span className="text-sm text-surface-500">
                  {completedCount}/7 complete
                </span>
              </div>

              <div className="space-y-3">
                {checklistItems.map((item) => {
                  const isComplete = topic.checklist[item.key]?.done || false;
                  const isUpdatingThis = isUpdating === item.key;

                  return (
                    <button
                      key={item.key}
                      onClick={() => toggleChecklist(item.key)}
                      disabled={isUpdatingThis}
                      className={clsx(
                        'w-full flex items-center gap-4 p-4 rounded-lg border transition-colors text-left',
                        isComplete
                          ? 'bg-accent-50 border-accent-200'
                          : 'bg-white border-surface-200 hover:bg-surface-50'
                      )}
                    >
                      {isComplete ? (
                        <CheckCircle2 className="text-accent-600 flex-shrink-0" size={22} />
                      ) : (
                        <Circle className="text-surface-300 flex-shrink-0" size={22} />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className={clsx(
                          'font-medium',
                          isComplete ? 'text-accent-700' : 'text-surface-900'
                        )}>
                          {item.label}
                        </p>
                        <p className="text-sm text-surface-500">{item.description}</p>
                      </div>
                      <item.icon
                        size={20}
                        className={clsx(
                          'flex-shrink-0',
                          isComplete ? 'text-accent-500' : 'text-surface-400'
                        )}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Closure Status */}
              <div className="mt-6 p-4 rounded-lg bg-surface-100">
                <p className="text-sm font-medium text-surface-700 mb-2">
                  Closure Requirements
                </p>
                {canClose ? (
                  <p className="text-sm text-accent-600">
                    ✅ Topic can be closed! All requirements met.
                  </p>
                ) : (
                  <p className="text-sm text-warning-600">
                    ⚠️ Missing:{' '}
                    {Object.entries(topic.closureRequirements)
                      .filter(([_, done]) => !done)
                      .map(([key]) => key.replace(/([A-Z])/g, ' $1').trim())
                      .join(', ')}
                  </p>
                )}
              </div>
            </div>

            {/* Quick Actions */}
            <div className="card p-6 mt-6">
              <h2 className="text-lg font-semibold text-surface-900 mb-4">
                Quick Actions
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Link
                  href={`/qbank/log?topicId=${topicId}`}
                  className="btn-secondary btn-md flex flex-col items-center gap-2 h-auto py-4"
                >
                  <ClipboardList size={20} />
                  <span className="text-xs">Log QBank</span>
                </Link>
                <Link
                  href={`/anki/generate?topicId=${topicId}`}
                  className="btn-secondary btn-md flex flex-col items-center gap-2 h-auto py-4"
                >
                  <CreditCard size={20} />
                  <span className="text-xs">Generate Anki</span>
                </Link>
                <Link
                  href={`/chat?topicId=${topicId}`}
                  className="btn-secondary btn-md flex flex-col items-center gap-2 h-auto py-4"
                >
                  <Sparkles size={20} />
                  <span className="text-xs">Micro-CRN</span>
                </Link>
                <Link
                  href={`/tests/new?topicId=${topicId}&type=mini-test`}
                  className="btn-secondary btn-md flex flex-col items-center gap-2 h-auto py-4"
                >
                  <Target size={20} />
                  <span className="text-xs">Mini Test</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Stats & Sessions */}
          <div className="space-y-6">
            {/* Stats */}
            <div className="card p-6">
              <h2 className="text-lg font-semibold text-surface-900 mb-4">
                Topic Stats
              </h2>
              <div className="space-y-4">
                <div className="flex justify-between">
                  <span className="text-surface-500">Total Questions</span>
                  <span className="font-semibold">{topic.stats.totalQs}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-surface-500">Accuracy</span>
                  <span className={clsx(
                    'font-semibold',
                    topic.stats.accuracy >= 70 ? 'text-accent-600' :
                    topic.stats.accuracy >= 50 ? 'text-warning-600' : 'text-danger-600'
                  )}>
                    {topic.stats.accuracy}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-surface-500">Avg Time/Q</span>
                  <span className="font-semibold">{topic.stats.avgTimePerQ}s</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-surface-500">Concept Gaps</span>
                  <span className="font-semibold text-danger-600">{topic.stats.conceptGaps}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-surface-500">Execution Errors</span>
                  <span className="font-semibold text-warning-600">{topic.stats.executionErrors}</span>
                </div>
              </div>
            </div>

            {/* Recent Sessions */}
            <div className="card p-6">
              <h2 className="text-lg font-semibold text-surface-900 mb-4">
                Recent Sessions
              </h2>
              {sessions.length === 0 ? (
                <p className="text-center text-surface-500 py-4">
                  No sessions yet
                </p>
              ) : (
                <div className="space-y-3">
                  {sessions.map((session) => (
                    <div
                      key={session.id}
                      className="flex items-center justify-between p-3 rounded-lg bg-surface-50"
                    >
                      <div>
                        <p className="text-sm font-medium text-surface-900">
                          {session.questionCount} Qs
                        </p>
                        <p className="text-xs text-surface-500">
                          {new Date(session.sessionDate).toLocaleDateString()}
                        </p>
                      </div>
                      <span className={clsx(
                        'text-sm font-semibold',
                        session.accuracy >= 70 ? 'text-accent-600' :
                        session.accuracy >= 50 ? 'text-warning-600' : 'text-danger-600'
                      )}>
                        {session.accuracy}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <Link
                href={`/qbank?topicId=${topicId}`}
                className="btn-ghost btn-sm w-full mt-4"
              >
                View All Sessions
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
