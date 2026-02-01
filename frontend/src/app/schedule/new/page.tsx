'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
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
  Clock,
  Target,
  BookOpen,
} from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';

const MEDICAL_SUBJECTS = [
  'Anatomy',
  'Physiology',
  'Biochemistry',
  'Pathology',
  'Pharmacology',
  'Microbiology',
  'Forensic Medicine',
  'Community Medicine',
  'Medicine',
  'Surgery',
  'Pediatrics',
  'OBG',
  'Ophthalmology',
  'ENT',
  'Psychiatry',
  'Dermatology',
  'Radiology',
  'Anesthesia',
  'Orthopedics',
];

export default function CreateSchedulePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [examName, setExamName] = useState('INI-CET May 2026');
  const [examDate, setExamDate] = useState('2026-05-17');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [dailyHours, setDailyHours] = useState(8);
  const [prioritySubjects, setPrioritySubjects] = useState<string[]>([]);
  const [deprioritizedSubjects, setDeprioritizedSubjects] = useState<string[]>([]);
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedSchedule, setGeneratedSchedule] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  function toggleSubject(subject: string, list: 'priority' | 'deprioritized') {
    if (list === 'priority') {
      if (prioritySubjects.includes(subject)) {
        setPrioritySubjects(prioritySubjects.filter(s => s !== subject));
      } else {
        setPrioritySubjects([...prioritySubjects, subject]);
        setDeprioritizedSubjects(deprioritizedSubjects.filter(s => s !== subject));
      }
    } else {
      if (deprioritizedSubjects.includes(subject)) {
        setDeprioritizedSubjects(deprioritizedSubjects.filter(s => s !== subject));
      } else {
        setDeprioritizedSubjects([...deprioritizedSubjects, subject]);
        setPrioritySubjects(prioritySubjects.filter(s => s !== subject));
      }
    }
  }

  async function handleGenerate() {
    if (!examDate || !startDate) {
      toast.error('Please set exam date and start date');
      return;
    }

    setIsGenerating(true);
    setError(null);

    // Build a schedule generation prompt
    const schedulePrompt = `Create a comprehensive study schedule for ${examName}.

EXAM DATE: ${examDate}
START DATE: ${startDate}
DAILY STUDY HOURS: ${dailyHours}

${prioritySubjects.length > 0 ? `PRIORITY SUBJECTS (allocate more time): ${prioritySubjects.join(', ')}` : ''}
${deprioritizedSubjects.length > 0 ? `DEPRIORITIZED SUBJECTS (allocate less time): ${deprioritizedSubjects.join(', ')}` : ''}

${additionalInfo ? `ADDITIONAL REQUIREMENTS:\n${additionalInfo}` : ''}

Create a phased study plan with:
- Phase 1: Foundation/Mechanism subjects (Pathology, Pharmacology, Microbiology, Biochemistry, Physiology)
- Phase 2: Clinical/System-based subjects
- Phase 3: Short/"Sniper" subjects (Ophtho, ENT, Forensic, Derm, Psychiatry)
- Phase 4: Revision and GT Practice

Include testing schedule with:
- Weekly SWT (Subject-wise tests)
- Bi-weekly Mini-GTs
- Monthly GTs

Follow spaced repetition: r2 (day 2), r7 (day 7), r21 (day 21) revisions.`;

    try {
      const res = await apiClient.schedule.import({
        rawScheduleText: schedulePrompt,
        examDate,
        examName: examName || 'Study Schedule',
        startDate,
      });

      if (res.success && res.data) {
        setGeneratedSchedule(res.data);
        toast.success('Schedule generated successfully!');
      } else {
        setError(res.error || 'Failed to generate schedule');
        toast.error('Failed to generate schedule');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to generate schedule');
      toast.error('Failed to generate schedule');
    } finally {
      setIsGenerating(false);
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
            <h1 className="text-2xl font-bold text-surface-900 flex items-center gap-2">
              <Sparkles className="text-primary-500" size={24} />
              Create Schedule with AI
            </h1>
            <p className="text-surface-500 mt-1">
              Let AI generate an optimized study schedule based on your preferences
            </p>
          </div>

          {!generatedSchedule ? (
            <div className="space-y-6">
              {/* Basic Info */}
              <div className="card p-6">
                <h2 className="font-semibold text-surface-900 mb-4 flex items-center gap-2">
                  <Calendar size={18} className="text-primary-500" />
                  Exam Details
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                      Start Date <span className="text-danger-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="input-field w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-surface-700 mb-1.5">
                      Daily Study Hours
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min="4"
                        max="14"
                        value={dailyHours}
                        onChange={(e) => setDailyHours(parseInt(e.target.value))}
                        className="flex-1"
                      />
                      <span className="text-lg font-semibold text-primary-600 w-12">
                        {dailyHours}h
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Subject Preferences */}
              <div className="card p-6">
                <h2 className="font-semibold text-surface-900 mb-4 flex items-center gap-2">
                  <BookOpen size={18} className="text-primary-500" />
                  Subject Preferences
                </h2>
                <p className="text-sm text-surface-500 mb-4">
                  Click once to prioritize (green), click again to deprioritize (yellow), click again to reset
                </p>
                <div className="flex flex-wrap gap-2">
                  {MEDICAL_SUBJECTS.map((subject) => {
                    const isPriority = prioritySubjects.includes(subject);
                    const isDeprioritized = deprioritizedSubjects.includes(subject);

                    return (
                      <button
                        key={subject}
                        onClick={() => {
                          if (isPriority) {
                            toggleSubject(subject, 'deprioritized');
                          } else if (isDeprioritized) {
                            setDeprioritizedSubjects(deprioritizedSubjects.filter(s => s !== subject));
                          } else {
                            toggleSubject(subject, 'priority');
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                          isPriority
                            ? 'bg-accent-100 text-accent-700 border-2 border-accent-500'
                            : isDeprioritized
                            ? 'bg-amber-100 text-amber-700 border-2 border-amber-500'
                            : 'bg-surface-100 text-surface-600 hover:bg-surface-200 border-2 border-transparent'
                        }`}
                      >
                        {subject}
                        {isPriority && ' ⬆'}
                        {isDeprioritized && ' ⬇'}
                      </button>
                    );
                  })}
                </div>

                {(prioritySubjects.length > 0 || deprioritizedSubjects.length > 0) && (
                  <div className="mt-4 grid grid-cols-2 gap-4">
                    {prioritySubjects.length > 0 && (
                      <div className="bg-accent-50 rounded-lg p-3">
                        <h4 className="text-sm font-medium text-accent-800 mb-2">Priority (more time)</h4>
                        <p className="text-xs text-accent-700">{prioritySubjects.join(', ')}</p>
                      </div>
                    )}
                    {deprioritizedSubjects.length > 0 && (
                      <div className="bg-amber-50 rounded-lg p-3">
                        <h4 className="text-sm font-medium text-amber-800 mb-2">Deprioritized (less time)</h4>
                        <p className="text-xs text-amber-700">{deprioritizedSubjects.join(', ')}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Additional Info */}
              <div className="card p-6">
                <h2 className="font-semibold text-surface-900 mb-4 flex items-center gap-2">
                  <Target size={18} className="text-primary-500" />
                  Additional Requirements (Optional)
                </h2>
                <textarea
                  value={additionalInfo}
                  onChange={(e) => setAdditionalInfo(e.target.value)}
                  className="input-field w-full h-32 resize-none"
                  placeholder="Any specific requirements? E.g.:
- I have classes on weekdays till 4 PM
- I want to focus on clinical subjects first
- Need extra time for weak areas in Pharmacology
- Include mini-breaks every 2 weeks"
                />
              </div>

              {error && (
                <div className="bg-danger-50 border border-danger-200 rounded-lg p-3 flex items-start gap-2">
                  <AlertCircle size={18} className="text-danger-500 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-danger-700">{error}</p>
                </div>
              )}

              {/* Generate Button */}
              <button
                onClick={handleGenerate}
                disabled={isGenerating || !examDate || !startDate}
                className="btn-primary w-full py-4 text-lg flex items-center justify-center gap-2"
              >
                {isGenerating ? (
                  <>
                    <RefreshCw size={20} className="animate-spin" />
                    AI is crafting your schedule...
                  </>
                ) : (
                  <>
                    <Sparkles size={20} />
                    Generate My Study Schedule
                  </>
                )}
              </button>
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
                      Schedule Created Successfully!
                    </h2>
                    <p className="text-surface-500">
                      {generatedSchedule.schedule.name} • Exam: {generatedSchedule.schedule.examDate}
                    </p>
                  </div>
                </div>

                {/* Summary Stats */}
                <div className="grid grid-cols-3 gap-4 mb-6">
                  <div className="bg-primary-50 rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-primary-600">
                      {generatedSchedule.schedule.phases?.length || 0}
                    </p>
                    <p className="text-sm text-primary-700">Phases</p>
                  </div>
                  <div className="bg-accent-50 rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-accent-600">
                      {generatedSchedule.schedule.phases?.reduce((sum: number, p: any) => sum + (p.blocks?.length || 0), 0) || 0}
                    </p>
                    <p className="text-sm text-accent-700">Blocks</p>
                  </div>
                  <div className="bg-amber-50 rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-amber-600">
                      {Math.ceil((new Date(examDate).getTime() - new Date(startDate).getTime()) / (1000 * 60 * 60 * 24))}
                    </p>
                    <p className="text-sm text-amber-700">Days</p>
                  </div>
                </div>

                {/* Phases Preview */}
                <div className="space-y-3 mb-6">
                  <h3 className="font-medium text-surface-900">Generated Phases</h3>
                  {generatedSchedule.schedule.phases?.map((phase: any, idx: number) => (
                    <div key={idx} className="bg-surface-50 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-medium text-surface-900">{phase.name}</h4>
                        <span className="text-sm text-surface-500">
                          {phase.startDate} → {phase.endDate}
                        </span>
                      </div>
                      {phase.goal && (
                        <p className="text-sm text-surface-600 mb-2">{phase.goal}</p>
                      )}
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

                <div className="flex gap-3">
                  <Link
                    href="/schedule"
                    className="btn-primary flex-1 py-3 flex items-center justify-center gap-2"
                  >
                    <Calendar size={18} />
                    View Schedule
                  </Link>
                  <button
                    onClick={() => {
                      setGeneratedSchedule(null);
                      setError(null);
                    }}
                    className="btn-secondary flex-1 py-3 flex items-center justify-center gap-2"
                  >
                    <RefreshCw size={18} />
                    Create Another
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
