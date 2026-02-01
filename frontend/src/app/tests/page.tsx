'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import Sidebar from '@/components/layout/Sidebar';
import apiClient from '@/lib/api';
import { Plus, FileText, TrendingUp, CheckSquare } from 'lucide-react';
import Link from 'next/link';
import clsx from 'clsx';

interface Test {
  id: string;
  testType: string;
  testName: string;
  testDate: string;
  source: string;
  totalQuestions: number;
  correct: number;
  attempted: number;
  patchTasks: Array<{ topic: string; action: string; status: string }>;
}

export default function TestsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [tests, setTests] = useState<Test[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user) {
      loadTests();
    }
  }, [user]);

  async function loadTests() {
    setIsLoading(true);
    try {
      const res = await apiClient.getTests();
      if (res.success && res.data) {
        setTests(res.data);
      }
    } catch (error) {
      console.error('Failed to load tests:', error);
    } finally {
      setIsLoading(false);
    }
  }

  const avgAccuracy = tests.length > 0
    ? Math.round(tests.reduce((sum, t) => sum + (t.correct / t.totalQuestions * 100), 0) / tests.length)
    : 0;

  const pendingPatches = tests.reduce(
    (sum, t) => sum + t.patchTasks.filter(p => p.status === 'pending').length,
    0
  );

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <div className="animate-pulse">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-50 flex">
      <Sidebar />

      <main className="flex-1 p-6 lg:p-8 overflow-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-surface-900">Tests & GTs</h1>
            <p className="text-surface-500 mt-1">
              Track your Grand Tests and analyze weak areas
            </p>
          </div>
          <Link
            href="/tests/new"
            className="btn-primary btn-md inline-flex items-center gap-2"
          >
            <Plus size={18} />
            Log Test
          </Link>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary-100 flex items-center justify-center">
                <FileText className="text-primary-600" size={20} />
              </div>
              <div>
                <p className="text-2xl font-bold text-surface-900">{tests.length}</p>
                <p className="text-sm text-surface-500">Total Tests</p>
              </div>
            </div>
          </div>

          <div className="card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-accent-100 flex items-center justify-center">
                <TrendingUp className="text-accent-600" size={20} />
              </div>
              <div>
                <p className="text-2xl font-bold text-surface-900">{avgAccuracy}%</p>
                <p className="text-sm text-surface-500">Avg Accuracy</p>
              </div>
            </div>
          </div>

          <div className="card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-warning-100 flex items-center justify-center">
                <CheckSquare className="text-warning-600" size={20} />
              </div>
              <div>
                <p className="text-2xl font-bold text-surface-900">{pendingPatches}</p>
                <p className="text-sm text-surface-500">Pending Patches</p>
              </div>
            </div>
          </div>
        </div>

        {/* Tests List */}
        <div className="card">
          <div className="p-4 border-b border-surface-200">
            <h2 className="font-semibold text-surface-900">Test History</h2>
          </div>

          {isLoading ? (
            <div className="p-8 text-center">
              <div className="animate-pulse">Loading tests...</div>
            </div>
          ) : tests.length === 0 ? (
            <div className="p-8 text-center">
              <FileText size={48} className="mx-auto text-surface-300 mb-4" />
              <p className="text-surface-500">No tests logged yet</p>
              <Link
                href="/tests/new"
                className="btn-primary btn-md mt-4 inline-flex items-center gap-2"
              >
                <Plus size={18} />
                Log your first test
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-surface-200">
              {tests.map((test) => {
                const accuracy = Math.round((test.correct / test.totalQuestions) * 100);
                const pendingCount = test.patchTasks.filter(p => p.status === 'pending').length;

                return (
                  <Link
                    key={test.id}
                    href={`/tests/${test.id}`}
                    className="p-4 hover:bg-surface-50 transition-colors flex items-center justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-3 mb-1">
                        <span className="font-medium text-surface-900">
                          {test.testName}
                        </span>
                        <span className="badge-neutral text-xs">
                          {test.testType.toUpperCase()}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-sm text-surface-500">
                        <span>{test.source}</span>
                        <span>{test.totalQuestions} questions</span>
                        <span>{new Date(test.testDate).toLocaleDateString()}</span>
                        {pendingCount > 0 && (
                          <span className="text-warning-600">
                            {pendingCount} patches pending
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right">
                      <p className={clsx(
                        'text-lg font-semibold',
                        accuracy >= 70 ? 'text-accent-600' :
                        accuracy >= 50 ? 'text-warning-600' : 'text-danger-600'
                      )}>
                        {accuracy}%
                      </p>
                      <p className="text-sm text-surface-500">
                        {test.correct}/{test.totalQuestions}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
