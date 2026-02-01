'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import Sidebar from '@/components/layout/Sidebar';
import apiClient from '@/lib/api';
import {
  ArrowLeft,
  Upload,
  Sparkles,
  Calendar,
  RefreshCw,
  CheckCircle,
  AlertCircle,
} from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import clsx from 'clsx';

export default function ImportSchedulePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [examName, setExamName] = useState('INI-CET May 2026');
  const [examDate, setExamDate] = useState('2026-05-17');
  const [startDate, setStartDate] = useState('');
  const [scheduleText, setScheduleText] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [parsedResult, setParsedResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleImport() {
    if (!scheduleText.trim()) {
      toast.error('Please paste your schedule');
      return;
    }

    if (!examDate) {
      toast.error('Please set an exam date');
      return;
    }

    setIsImporting(true);
    setError(null);
    setParsedResult(null);

    try {
      const res = await apiClient.schedule.import({
        rawScheduleText: scheduleText,
        examDate,
        examName: examName || 'Study Schedule',
        startDate: startDate || undefined,
      });

      if (res.success && res.data) {
        setParsedResult(res.data);
        toast.success('Schedule imported successfully!');
      } else {
        setError(res.error || 'Failed to import schedule');
        toast.error('Failed to import schedule');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to import schedule');
      toast.error('Failed to import schedule');
    } finally {
      setIsImporting(false);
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
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="mb-6">
            <Link
              href="/schedule"
              className="inline-flex items-center gap-2 text-surface-500 hover:text-surface-700 mb-4"
            >
              <ArrowLeft size={18} />
              Back to Schedule
            </Link>
            <h1 className="text-2xl font-bold text-surface-900">Import Study Schedule</h1>
            <p className="text-surface-500 mt-1">
              Paste your study plan and AI will parse it into a structured schedule
            </p>
          </div>

          {!parsedResult ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Input Form */}
              <div className="card p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-surface-700 mb-1.5">
                    Exam Name
                  </label>
                  <input
                    type="text"
                    value={examName}
                    onChange={(e) => setExamName(e.target.value)}
                    className="input-field w-full"
                    placeholder="e.g., INI-CET May 2025"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-surface-700 mb-1.5">
                    Exam Date <span className="text-danger-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="input-field w-full"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-surface-700 mb-1.5">
                    Schedule Start Date (optional)
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="input-field w-full"
                  />
                  <p className="text-xs text-surface-500 mt-1">
                    Leave empty to use today's date
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-surface-700 mb-1.5">
                    Paste Your Schedule <span className="text-danger-500">*</span>
                  </label>
                  <textarea
                    value={scheduleText}
                    onChange={(e) => setScheduleText(e.target.value)}
                    className="input-field w-full h-64 font-mono text-sm resize-none"
                    placeholder={`Paste your study schedule here...

Example:
PHASE 1: THE MECHANISM (Dec 19 - Jan 31)
• Dec 19 - Dec 28: General Pathology & Hematology
• Dec 29 - Jan 07: Pharmacology (CNS, ANS, CVS)
...`}
                  />
                </div>

                {error && (
                  <div className="bg-danger-50 border border-danger-200 rounded-lg p-3 flex items-start gap-2">
                    <AlertCircle size={18} className="text-danger-500 flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-danger-700">{error}</p>
                  </div>
                )}

                <button
                  onClick={handleImport}
                  disabled={isImporting || !scheduleText.trim() || !examDate}
                  className="btn-primary w-full py-3 flex items-center justify-center gap-2"
                >
                  {isImporting ? (
                    <>
                      <RefreshCw size={18} className="animate-spin" />
                      AI is parsing your schedule...
                    </>
                  ) : (
                    <>
                      <Sparkles size={18} />
                      Import with AI
                    </>
                  )}
                </button>
              </div>

              {/* Tips Panel */}
              <div className="card p-6">
                <h3 className="font-semibold text-surface-900 mb-4">Tips for Best Results</h3>
                <div className="space-y-4 text-sm text-surface-600">
                  <div>
                    <h4 className="font-medium text-surface-800">Include Phases</h4>
                    <p>Organize your schedule into phases like "Foundation", "Clinical", "Revision", etc.</p>
                  </div>
                  <div>
                    <h4 className="font-medium text-surface-800">Specify Dates</h4>
                    <p>Include date ranges like "Dec 19 - Dec 28" for each study block.</p>
                  </div>
                  <div>
                    <h4 className="font-medium text-surface-800">List Subjects</h4>
                    <p>Mention which subjects/topics are covered in each block.</p>
                  </div>
                  <div>
                    <h4 className="font-medium text-surface-800">Include Testing</h4>
                    <p>Mention your testing schedule (SWT, GT, etc.) if you have one.</p>
                  </div>
                  <div className="bg-primary-50 rounded-lg p-3 mt-4">
                    <h4 className="font-medium text-primary-800">Supported Formats</h4>
                    <ul className="text-primary-700 text-xs mt-1 space-y-1">
                      <li>• Plain text with bullet points</li>
                      <li>• Markdown formatted schedules</li>
                      <li>• Copy-pasted from documents</li>
                      <li>• Custom formats (AI will adapt)</li>
                    </ul>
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
                      Schedule Imported Successfully!
                    </h2>
                    <p className="text-surface-500">
                      {parsedResult.schedule.name} • Exam: {parsedResult.schedule.examDate}
                    </p>
                  </div>
                </div>

                {/* Parsed Phases */}
                <div className="space-y-3 mb-6">
                  <h3 className="font-medium text-surface-900">Parsed Phases</h3>
                  {parsedResult.schedule.phases?.map((phase: any, idx: number) => (
                    <div key={idx} className="bg-surface-50 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-medium text-surface-900">{phase.name}</h4>
                        <span className="text-sm text-surface-500">
                          {phase.startDate} → {phase.endDate}
                        </span>
                      </div>
                      <p className="text-sm text-surface-600 mb-2">{phase.goal}</p>
                      <div className="flex flex-wrap gap-2">
                        {phase.blocks?.map((block: any, bIdx: number) => (
                          <span
                            key={bIdx}
                            className="text-xs px-2 py-1 bg-primary-100 text-primary-700 rounded"
                          >
                            {block.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Identified Settings */}
                <div className="grid grid-cols-2 gap-4 mb-6">
                  {parsedResult.schedule.prioritizedSubjects?.length > 0 && (
                    <div className="bg-accent-50 rounded-lg p-3">
                      <h4 className="text-sm font-medium text-accent-800 mb-2">Priority Subjects</h4>
                      <div className="flex flex-wrap gap-1">
                        {parsedResult.schedule.prioritizedSubjects.map((s: string, i: number) => (
                          <span key={i} className="text-xs bg-accent-100 text-accent-700 px-2 py-0.5 rounded">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {parsedResult.schedule.deprioritizedSubjects?.length > 0 && (
                    <div className="bg-amber-50 rounded-lg p-3">
                      <h4 className="text-sm font-medium text-amber-800 mb-2">Deprioritized</h4>
                      <div className="flex flex-wrap gap-1">
                        {parsedResult.schedule.deprioritizedSubjects.map((s: string, i: number) => (
                          <span key={i} className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-3">
                  <Link
                    href="/schedule"
                    className="btn-primary flex-1 py-3 flex items-center justify-center gap-2"
                  >
                    <Calendar size={18} />
                    View Schedule
                  </Link>
                  <Link
                    href={`/schedule/${parsedResult.schedule.id}/extend`}
                    className="btn-secondary flex-1 py-3 flex items-center justify-center gap-2"
                  >
                    <Sparkles size={18} />
                    Extend to New Date
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
