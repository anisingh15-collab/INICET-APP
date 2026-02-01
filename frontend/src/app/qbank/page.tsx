'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import Sidebar from '@/components/layout/Sidebar';
import apiClient from '@/lib/api';
import { Plus, Calendar, Target, Clock } from 'lucide-react';
import Link from 'next/link';
import clsx from 'clsx';

interface Session {
  id: string;
  topicId: string;
  topicName: string;
  questionCount: number;
  correctCount: number;
  accuracy: number;
  timeSpent: number;
  sessionDate: string;
  sessionType: string;
  source: string;
}

export default function QBankPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const topicIdFilter = searchParams.get('topicId');

  const [sessions, setSessions] = useState<Session[]>([]);
  const [aggregates, setAggregates] = useState({ totalQs: 0, avgAccuracy: 0, totalTime: 0 });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user) {
      loadSessions();
    }
  }, [user, topicIdFilter]);

  async function loadSessions() {
    setIsLoading(true);
    try {
      const res = await apiClient.getSessions(topicIdFilter ? { topicId: topicIdFilter } : undefined);
      if (res.success && res.data) {
        setSessions(res.data.sessions);
        setAggregates(res.data.aggregates);
      }
    } catch (error) {
      console.error('Failed to load sessions:', error);
    } finally {
      setIsLoading(false);
    }
  }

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
            <h1 className="text-2xl font-bold text-surface-900">QBank Sessions</h1>
            <p className="text-surface-500 mt-1">
              Track your question bank practice
            </p>
          </div>
          <Link
            href="/qbank/log"
            className="btn-primary btn-md inline-flex items-center gap-2"
          >
            <Plus size={18} />
            Log Session
          </Link>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary-100 flex items-center justify-center">
                <Target className="text-primary-600" size={20} />
              </div>
              <div>
                <p className="text-2xl font-bold text-surface-900">{aggregates.totalQs}</p>
                <p className="text-sm text-surface-500">Total Questions</p>
              </div>
            </div>
          </div>

          <div className="card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-accent-100 flex items-center justify-center">
                <Target className="text-accent-600" size={20} />
              </div>
              <div>
                <p className="text-2xl font-bold text-surface-900">{aggregates.avgAccuracy}%</p>
                <p className="text-sm text-surface-500">Avg Accuracy</p>
              </div>
            </div>
          </div>

          <div className="card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-warning-100 flex items-center justify-center">
                <Clock className="text-warning-600" size={20} />
              </div>
              <div>
                <p className="text-2xl font-bold text-surface-900">
                  {Math.round(aggregates.totalTime / 60)}m
                </p>
                <p className="text-sm text-surface-500">Total Time</p>
              </div>
            </div>
          </div>
        </div>

        {/* Sessions List */}
        <div className="card">
          <div className="p-4 border-b border-surface-200">
            <h2 className="font-semibold text-surface-900">Recent Sessions</h2>
          </div>

          {isLoading ? (
            <div className="p-8 text-center">
              <div className="animate-pulse">Loading sessions...</div>
            </div>
          ) : sessions.length === 0 ? (
            <div className="p-8 text-center">
              <Calendar size={48} className="mx-auto text-surface-300 mb-4" />
              <p className="text-surface-500">No sessions logged yet</p>
              <Link
                href="/qbank/log"
                className="btn-primary btn-md mt-4 inline-flex items-center gap-2"
              >
                <Plus size={18} />
                Log your first session
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-surface-200">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className="p-4 hover:bg-surface-50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-1">
                        <Link
                          href={`/topics/${session.topicId}`}
                          className="font-medium text-surface-900 hover:text-primary-600 truncate"
                        >
                          {session.topicName}
                        </Link>
                        <span className="badge-neutral text-xs">
                          {session.sessionType}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-sm text-surface-500">
                        <span>{session.questionCount} questions</span>
                        <span>{session.source}</span>
                        <span>
                          {new Date(session.sessionDate).toLocaleDateString()}
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className={clsx(
                        'text-lg font-semibold',
                        session.accuracy >= 70 ? 'text-accent-600' :
                        session.accuracy >= 50 ? 'text-warning-600' : 'text-danger-600'
                      )}>
                        {session.accuracy}%
                      </p>
                      <p className="text-sm text-surface-500">
                        {session.correctCount}/{session.questionCount}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
