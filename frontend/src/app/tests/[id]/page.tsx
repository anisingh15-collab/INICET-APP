'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  FileText,
  RefreshCw,
  Target,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Sidebar from '@/components/layout/Sidebar';
import apiClient from '@/lib/api';
import { useAuth } from '@/lib/hooks/useAuth';
import { cn, formatDate } from '@/lib/utils';
import type { Test } from '@inicet/shared/types';

function accuracyForTest(test: Test) {
  return test.totalQuestions > 0 ? Math.round((test.correct / test.totalQuestions) * 100) : 0;
}

function patchActionLabel(action: string) {
  switch (action) {
    case 'redo-qs':
      return 'Redo Questions';
    case 'anki-export':
      return 'Generate Anki';
    default:
      return 'Review';
  }
}

export default function TestDetailPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const params = useParams();
  const testId = params.id as string;

  const [test, setTest] = useState<Test | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [updatingTaskIndex, setUpdatingTaskIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [loading, router, user]);

  useEffect(() => {
    if (user && testId) {
      loadTest();
    }
  }, [testId, user]);

  async function loadTest() {
    setIsLoading(true);
    try {
      const res = await apiClient.getTest(testId);
      if (res.success && res.data) {
        setTest(res.data);
      }
    } catch (error) {
      toast.error('Failed to load test');
    } finally {
      setIsLoading(false);
    }
  }

  async function togglePatchTask(taskIndex: number) {
    if (!test) return;

    const currentTask = test.patchTasks[taskIndex];
    const nextStatus = currentTask.status === 'done' ? 'pending' : 'done';
    setUpdatingTaskIndex(taskIndex);

    try {
      const res = await apiClient.updatePatchTask(test.id, { taskIndex, status: nextStatus });
      if (res.success && res.data) {
        setTest(res.data);
      }
    } catch (error) {
      toast.error('Failed to update patch task');
    } finally {
      setUpdatingTaskIndex(null);
    }
  }

  async function generatePatchTasks() {
    if (!test) return;

    setIsGenerating(true);
    try {
      const res = await apiClient.generatePatchTasks(test.id);
      if (res.success) {
        await loadTest();
        toast.success(res.data?.message || 'Patch tasks generated');
      }
    } catch (error) {
      toast.error('Failed to generate patch tasks');
    } finally {
      setIsGenerating(false);
    }
  }

  async function deleteTest() {
    if (!test || !confirm('Delete this test entry?')) {
      return;
    }

    setIsDeleting(true);
    try {
      const res = await apiClient.deleteTest(test.id);
      if (res.success) {
        toast.success('Test deleted');
        router.push('/tests');
      }
    } catch (error) {
      toast.error('Failed to delete test');
    } finally {
      setIsDeleting(false);
    }
  }

  if (loading || !user || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <div className="animate-pulse">Loading...</div>
      </div>
    );
  }

  if (!test) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <p>Test not found</p>
      </div>
    );
  }

  const accuracy = accuracyForTest(test);
  const pendingPatches = test.patchTasks.filter((task) => task.status === 'pending').length;

  return (
    <div className="min-h-screen bg-surface-50 flex">
      <Sidebar />

      <main className="flex-1 p-6 lg:p-8 overflow-auto">
        <div className="max-w-5xl mx-auto">
          <div className="mb-6">
            <Link
              href="/tests"
              className="inline-flex items-center gap-2 text-surface-500 hover:text-surface-700 mb-4"
            >
              <ArrowLeft size={18} />
              Back to Tests
            </Link>

            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-surface-900">{test.testName}</h1>
                <p className="text-surface-500 mt-1">
                  {test.source} · {formatDate(test.testDate)}
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  <span className="badge-neutral">{test.testType}</span>
                  {test.linkedTopicId && (
                    <Link href={`/topics/${test.linkedTopicId}`} className="badge">
                      Linked Topic
                    </Link>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  onClick={generatePatchTasks}
                  disabled={isGenerating}
                  className="btn-secondary btn-md inline-flex items-center gap-2"
                >
                  <RefreshCw size={16} className={cn(isGenerating && 'animate-spin')} />
                  {isGenerating ? 'Generating...' : 'Regenerate Patches'}
                </button>
                <button
                  onClick={deleteTest}
                  disabled={isDeleting}
                  className="btn-secondary btn-md inline-flex items-center gap-2 text-danger-600 border-danger-200 hover:bg-danger-50"
                >
                  <Trash2 size={16} />
                  {isDeleting ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div className="card p-4">
              <p className="text-sm text-surface-500">Score</p>
              <p className={cn(
                'text-2xl font-bold mt-1',
                accuracy >= 70 ? 'text-accent-600' : accuracy >= 50 ? 'text-warning-600' : 'text-danger-600'
              )}>
                {accuracy}%
              </p>
              <p className="text-sm text-surface-500 mt-1">
                {test.correct}/{test.totalQuestions} correct
              </p>
            </div>

            <div className="card p-4">
              <p className="text-sm text-surface-500">Attempted</p>
              <p className="text-2xl font-bold text-surface-900 mt-1">{test.attempted}</p>
              <p className="text-sm text-surface-500 mt-1">{test.unattempted} unattempted</p>
            </div>

            <div className="card p-4">
              <p className="text-sm text-surface-500">Weak Areas</p>
              <p className="text-2xl font-bold text-surface-900 mt-1">{test.weakAreas.length}</p>
              <p className="text-sm text-surface-500 mt-1">
                {test.weakAreas.slice(0, 2).join(', ') || 'None'}
              </p>
            </div>

            <div className="card p-4">
              <p className="text-sm text-surface-500">Patch Tasks</p>
              <p className="text-2xl font-bold text-surface-900 mt-1">{pendingPatches}</p>
              <p className="text-sm text-surface-500 mt-1">pending</p>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_0.8fr] gap-6">
            <section className="card p-6">
              <div className="flex items-center gap-2 mb-4">
                <Target size={18} className="text-primary-600" />
                <h2 className="text-lg font-semibold text-surface-900">Subject Breakdown</h2>
              </div>

              {test.subjectScores.length === 0 ? (
                <p className="text-sm text-surface-500">No subject breakdown recorded for this test.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-surface-500 border-b border-surface-200">
                        <th className="py-2 pr-3 font-medium">Subject</th>
                        <th className="py-2 pr-3 font-medium">Correct</th>
                        <th className="py-2 pr-3 font-medium">Total</th>
                        <th className="py-2 font-medium">Accuracy</th>
                      </tr>
                    </thead>
                    <tbody>
                      {test.subjectScores.map((score) => (
                        <tr key={score.subject} className="border-b border-surface-100 last:border-b-0">
                          <td className="py-3 pr-3 text-surface-900">{score.subject}</td>
                          <td className="py-3 pr-3 text-surface-700">{score.correct}</td>
                          <td className="py-3 pr-3 text-surface-700">{score.total}</td>
                          <td
                            className={cn(
                              'py-3 font-medium',
                              score.accuracy >= 70
                                ? 'text-accent-600'
                                : score.accuracy >= 50
                                  ? 'text-warning-600'
                                  : 'text-danger-600'
                            )}
                          >
                            {score.accuracy}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="mt-6 rounded-xl bg-surface-50 border border-surface-200 p-4">
                <div className="flex items-center gap-2 mb-2">
                  <FileText size={16} className="text-surface-500" />
                  <p className="text-sm font-medium text-surface-900">Computed Totals</p>
                </div>
                <div className="grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <p className="text-surface-500">Correct</p>
                    <p className="font-medium text-surface-900">{test.correct}</p>
                  </div>
                  <div>
                    <p className="text-surface-500">Incorrect</p>
                    <p className="font-medium text-surface-900">{test.incorrect}</p>
                  </div>
                  <div>
                    <p className="text-surface-500">Unattempted</p>
                    <p className="font-medium text-surface-900">{test.unattempted}</p>
                  </div>
                </div>
              </div>
            </section>

            <section className="card p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="text-lg font-semibold text-surface-900">Patch Tasks</h2>
                <span className="text-sm text-surface-500">{pendingPatches} pending</span>
              </div>

              {test.patchTasks.length === 0 ? (
                <p className="text-sm text-surface-500">
                  No patch tasks yet. Use regenerate if you added a subject breakdown later.
                </p>
              ) : (
                <div className="space-y-3">
                  {test.patchTasks.map((task, index) => {
                    const done = task.status === 'done';
                    return (
                      <button
                        key={`${task.topic}-${task.action}-${index}`}
                        onClick={() => togglePatchTask(index)}
                        disabled={updatingTaskIndex === index}
                        className={cn(
                          'w-full rounded-xl border p-4 text-left transition-colors',
                          done
                            ? 'border-accent-200 bg-accent-50'
                            : 'border-surface-200 bg-white hover:bg-surface-50'
                        )}
                      >
                        <div className="flex items-start gap-3">
                          {done ? (
                            <CheckCircle2 size={20} className="mt-0.5 text-accent-600" />
                          ) : (
                            <Circle size={20} className="mt-0.5 text-surface-300" />
                          )}
                          <div className="flex-1">
                            <p className="font-medium text-surface-900">{task.topic}</p>
                            <p className="text-sm text-surface-500">{patchActionLabel(task.action)}</p>
                          </div>
                          <span
                            className={cn(
                              'text-xs font-medium px-2 py-1 rounded-full',
                              done ? 'bg-accent-100 text-accent-700' : 'bg-warning-100 text-warning-700'
                            )}
                          >
                            {task.status}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {test.weakAreas.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-sm font-medium text-surface-900 mb-2">Weak Areas</h3>
                  <div className="flex flex-wrap gap-2">
                    {test.weakAreas.map((area) => (
                      <span key={area} className="badge-neutral">
                        {area}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
