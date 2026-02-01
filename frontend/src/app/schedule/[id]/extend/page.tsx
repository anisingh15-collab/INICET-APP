'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import Sidebar from '@/components/layout/Sidebar';
import apiClient from '@/lib/api';
import {
  ArrowLeft,
  Sparkles,
  Calendar,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  Target,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { format, parseISO, differenceInDays } from 'date-fns';

export default function ExtendSchedulePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const params = useParams();
  const scheduleId = params.id as string;

  const [schedule, setSchedule] = useState<any>(null);
  const [newExamDate, setNewExamDate] = useState('2025-05-17');
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [isExtending, setIsExtending] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user && scheduleId) {
      loadSchedule();
    }
  }, [user, scheduleId]);

  async function loadSchedule() {
    setIsLoading(true);
    try {
      const res = await apiClient.schedule.get(scheduleId);
      if (res.success && res.data) {
        setSchedule(res.data);
        // Set default new date if exam is before May 17
        if (res.data.examDate < '2025-05-17') {
          setNewExamDate('2025-05-17');
        }
      }
    } catch (error) {
      toast.error('Failed to load schedule');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleExtend() {
    if (!newExamDate) {
      toast.error('Please select a new exam date');
      return;
    }

    if (newExamDate <= schedule.examDate) {
      toast.error('New date must be after current exam date');
      return;
    }

    setIsExtending(true);
    setError(null);
    setResult(null);

    try {
      const res = await apiClient.schedule.extend(scheduleId, {
        newExamDate,
        additionalInstructions: additionalInstructions || undefined,
      });

      if (res.success && res.data) {
        setResult(res.data);
        toast.success('Schedule extended successfully!');
      } else {
        setError('Failed to extend schedule');
        toast.error('Failed to extend schedule');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to extend schedule');
      toast.error('Failed to extend schedule');
    } finally {
      setIsExtending(false);
    }
  }

  if (loading || !user || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <div className="animate-pulse">Loading...</div>
      </div>
    );
  }

  if (!schedule) {
    return (
      <div className="min-h-screen bg-surface-50 flex">
        <Sidebar />
        <main className="flex-1 p-6 lg:p-8 overflow-auto">
          <div className="text-center py-12">
            <AlertCircle size={48} className="mx-auto text-surface-300 mb-4" />
            <p className="text-surface-500">Schedule not found</p>
            <Link href="/schedule" className="btn-primary mt-4">
              Back to Schedule
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const daysToAdd = differenceInDays(parseISO(newExamDate), parseISO(schedule.examDate));

  return (
    <div className="min-h-screen bg-surface-50 flex">
      <Sidebar />

      <main className="flex-1 p-6 lg:p-8 overflow-auto">
        <div className="max-w-3xl mx-auto">
          {/* Header */}
          <div className="mb-6">
            <Link
              href="/schedule"
              className="inline-flex items-center gap-2 text-surface-500 hover:text-surface-700 mb-4"
            >
              <ArrowLeft size={18} />
              Back to Schedule
            </Link>
            <h1 className="text-2xl font-bold text-surface-900">Extend Schedule with AI</h1>
            <p className="text-surface-500 mt-1">
              Extend your study plan to a new exam date with AI-powered phase planning
            </p>
          </div>

          {!result ? (
            <div className="space-y-6">
              {/* Current Schedule Info */}
              <div className="card p-6">
                <h3 className="font-semibold text-surface-900 mb-4">Current Schedule</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-surface-500">Exam Name</p>
                    <p className="font-medium text-surface-900">{schedule.examName}</p>
                  </div>
                  <div>
                    <p className="text-sm text-surface-500">Current Exam Date</p>
                    <p className="font-medium text-surface-900">
                      {format(parseISO(schedule.examDate), 'MMMM d, yyyy')}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-surface-500">Total Phases</p>
                    <p className="font-medium text-surface-900">{schedule.phases?.length || 0}</p>
                  </div>
                  <div>
                    <p className="text-sm text-surface-500">Total Blocks</p>
                    <p className="font-medium text-surface-900">
                      {schedule.phases?.reduce((sum: number, p: any) => sum + (p.blocks?.length || 0), 0) || 0}
                    </p>
                  </div>
                </div>
              </div>

              {/* Extension Form */}
              <div className="card p-6 space-y-4">
                <h3 className="font-semibold text-surface-900">Extension Settings</h3>

                <div>
                  <label className="block text-sm font-medium text-surface-700 mb-1.5">
                    New Exam Date <span className="text-danger-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={newExamDate}
                    onChange={(e) => setNewExamDate(e.target.value)}
                    min={schedule.examDate}
                    className="input-field w-full"
                  />
                  {daysToAdd > 0 && (
                    <p className="text-sm text-accent-600 mt-1">
                      +{daysToAdd} additional days for preparation
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-surface-700 mb-1.5">
                    Additional Instructions (optional)
                  </label>
                  <textarea
                    value={additionalInstructions}
                    onChange={(e) => setAdditionalInstructions(e.target.value)}
                    className="input-field w-full h-32 resize-none"
                    placeholder={`Examples:
• Focus more on weak areas like Pharmacology
• Add 2 GTs per week in the final month
• Include more revision time for first-year subjects
• Schedule analysis days after each GT`}
                  />
                </div>

                {error && (
                  <div className="bg-danger-50 border border-danger-200 rounded-lg p-3 flex items-start gap-2">
                    <AlertCircle size={18} className="text-danger-500 flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-danger-700">{error}</p>
                  </div>
                )}

                <button
                  onClick={handleExtend}
                  disabled={isExtending || !newExamDate || daysToAdd <= 0}
                  className="btn-primary w-full py-3 flex items-center justify-center gap-2"
                >
                  {isExtending ? (
                    <>
                      <RefreshCw size={18} className="animate-spin" />
                      AI is generating extension plan...
                    </>
                  ) : (
                    <>
                      <Sparkles size={18} />
                      Extend Schedule to {format(parseISO(newExamDate), 'MMM d, yyyy')}
                    </>
                  )}
                </button>
              </div>

              {/* What AI Will Do */}
              <div className="card p-6">
                <h3 className="font-semibold text-surface-900 mb-4">What AI Will Generate</h3>
                <div className="space-y-3 text-sm text-surface-600">
                  <div className="flex items-start gap-3">
                    <Target size={18} className="text-primary-500 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-surface-800">Revision Phase</p>
                      <p>Systematic revision of all covered topics with spaced repetition</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <TrendingUp size={18} className="text-accent-500 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-surface-800">GT Phase</p>
                      <p>Intensive grand tests (2 per week) with dedicated analysis days</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Sparkles size={18} className="text-amber-500 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-surface-800">Final Sprint</p>
                      <p>Last 2 weeks strategy with high-yield focus and exam-day prep</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            // Success View
            <div className="space-y-6">
              <div className="card p-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 rounded-full bg-accent-100 flex items-center justify-center">
                    <CheckCircle size={24} className="text-accent-600" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-surface-900">
                      Schedule Extended Successfully!
                    </h2>
                    <p className="text-surface-500">
                      New exam date: {format(parseISO(newExamDate), 'MMMM d, yyyy')}
                    </p>
                  </div>
                </div>

                {/* New Phases */}
                <div className="space-y-3 mb-6">
                  <h3 className="font-medium text-surface-900">Added Phases</h3>
                  {result.extendedPhases?.map((phase: any, idx: number) => (
                    <div key={idx} className="bg-surface-50 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-medium text-surface-900">{phase.name}</h4>
                        <span className="text-sm text-surface-500">
                          {phase.startDate} → {phase.endDate}
                        </span>
                      </div>
                      <p className="text-sm text-surface-600 mb-2">{phase.goal || phase.description}</p>
                      {phase.blocks?.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {phase.blocks.map((block: any, bIdx: number) => (
                            <span
                              key={bIdx}
                              className="text-xs px-2 py-1 bg-accent-100 text-accent-700 rounded"
                            >
                              {block.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Recommendations */}
                {result.recommendations?.length > 0 && (
                  <div className="bg-primary-50 rounded-lg p-4 mb-6">
                    <h4 className="font-medium text-primary-800 mb-2">AI Recommendations</h4>
                    <ul className="space-y-1">
                      {result.recommendations.map((rec: string, i: number) => (
                        <li key={i} className="text-sm text-primary-700 flex items-start gap-2">
                          <span>•</span>
                          <span>{rec}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <Link
                  href="/schedule"
                  className="btn-primary w-full py-3 flex items-center justify-center gap-2"
                >
                  <Calendar size={18} />
                  View Updated Schedule
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
