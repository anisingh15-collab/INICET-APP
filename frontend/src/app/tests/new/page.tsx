'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import Sidebar from '@/components/layout/Sidebar';
import apiClient from '@/lib/api';
import { useAuth } from '@/lib/hooks/useAuth';
import { cn } from '@/lib/utils';
import type { CreateTestInput, TestType } from '@inicet/shared/types';

interface TopicOption {
  id: string;
  name: string;
  subject: string;
}

interface SubjectScoreRow {
  subject: string;
  total: string;
  correct: string;
}

const TEST_TYPES: Array<{ value: TestType; label: string }> = [
  { value: 'gt', label: 'Grand Test' },
  { value: 'subject-test', label: 'Subject Test' },
  { value: 'mini-test', label: 'Mini Test' },
  { value: 'fmge-mock', label: 'FMGE Mock' },
];

const SUBJECTS = [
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
  'Obstetrics & Gynecology',
  'Pediatrics',
  'Ophthalmology',
  'ENT',
  'Dermatology',
  'Psychiatry',
  'Orthopedics',
  'Radiology',
  'Anesthesia',
];

function todayIsoDate() {
  return new Date().toISOString().split('T')[0];
}

export default function NewTestPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTopicId = searchParams.get('topicId') || '';
  const initialType = (searchParams.get('type') as TestType | null) || 'gt';

  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [isLoadingTopics, setIsLoadingTopics] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    testType: initialType,
    testName: '',
    testDate: todayIsoDate(),
    source: '',
    totalQuestions: '',
    attempted: '',
    correct: '',
    linkedTopicId: initialTopicId,
  });
  const [subjectScores, setSubjectScores] = useState<SubjectScoreRow[]>([]);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [loading, router, user]);

  useEffect(() => {
    if (!user) return;

    async function loadTopics() {
      try {
        const res = await apiClient.getTopics();
        if (res.success && res.data) {
          setTopics(
            res.data.topics.map((topic) => ({
              id: topic.id,
              name: topic.name,
              subject: topic.subject,
            }))
          );
        }
      } catch (error) {
        toast.error('Failed to load topics');
      } finally {
        setIsLoadingTopics(false);
      }
    }

    loadTopics();
  }, [user]);

  const accuracyPreview =
    Number(formData.attempted) > 0
      ? Math.round((Number(formData.correct) / Number(formData.attempted)) * 100)
      : 0;

  function updateSubjectScore(index: number, field: keyof SubjectScoreRow, value: string) {
    setSubjectScores((current) =>
      current.map((row, rowIndex) => (rowIndex === index ? { ...row, [field]: value } : row))
    );
  }

  function addSubjectRow() {
    setSubjectScores((current) => [...current, { subject: '', total: '', correct: '' }]);
  }

  function removeSubjectRow(index: number) {
    setSubjectScores((current) => current.filter((_, rowIndex) => rowIndex !== index));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const totalQuestions = Number(formData.totalQuestions);
    const attempted = Number(formData.attempted);
    const correct = Number(formData.correct);

    if (!formData.testName || !formData.testDate || !formData.source) {
      toast.error('Fill in the required fields');
      return;
    }

    if (!Number.isFinite(totalQuestions) || !Number.isFinite(attempted) || !Number.isFinite(correct)) {
      toast.error('Enter valid numeric scores');
      return;
    }

    const parsedSubjectScores = subjectScores
      .filter((row) => row.subject && row.total && row.correct)
      .map((row) => ({
        subject: row.subject,
        total: Number(row.total),
        correct: Number(row.correct),
        accuracy: 0,
      }));

    if (parsedSubjectScores.some((row) => row.correct > row.total)) {
      toast.error('Subject correct count cannot exceed subject total');
      return;
    }

    const payload: CreateTestInput = {
      testType: formData.testType,
      testName: formData.testName.trim(),
      testDate: formData.testDate,
      source: formData.source.trim(),
      totalQuestions,
      attempted,
      correct,
      ...(parsedSubjectScores.length > 0 ? { subjectScores: parsedSubjectScores } : {}),
      ...(formData.linkedTopicId ? { linkedTopicId: formData.linkedTopicId } : {}),
    };

    setIsSubmitting(true);
    try {
      const res = await apiClient.createTest(payload);
      if (res.success && res.data) {
        toast.success('Test logged');
        router.push(`/tests/${res.data.id}`);
      }
    } catch (error: any) {
      toast.error(error?.message || 'Failed to log test');
    } finally {
      setIsSubmitting(false);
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
        <div className="max-w-3xl mx-auto">
          <div className="mb-6">
            <Link
              href="/tests"
              className="inline-flex items-center gap-2 text-surface-500 hover:text-surface-700 mb-4"
            >
              <ArrowLeft size={18} />
              Back to Tests
            </Link>
            <h1 className="text-2xl font-bold text-surface-900">Log Test</h1>
            <p className="text-surface-500 mt-1">
              Capture one test properly so patch tasks and topic links stay usable.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="card p-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1.5">
                  Test Type
                </label>
                <select
                  value={formData.testType}
                  onChange={(e) => setFormData((current) => ({ ...current, testType: e.target.value as TestType }))}
                  className="select"
                >
                  {TEST_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1.5">
                  Test Date
                </label>
                <input
                  type="date"
                  value={formData.testDate}
                  onChange={(e) => setFormData((current) => ({ ...current, testDate: e.target.value }))}
                  className="input"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1.5">
                  Test Name
                </label>
                <input
                  type="text"
                  value={formData.testName}
                  onChange={(e) => setFormData((current) => ({ ...current, testName: e.target.value }))}
                  className="input"
                  placeholder="e.g., GT 07, CVS mini test, Surgery revision test"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1.5">
                  Source
                </label>
                <input
                  type="text"
                  value={formData.source}
                  onChange={(e) => setFormData((current) => ({ ...current, source: e.target.value }))}
                  className="input"
                  placeholder="e.g., Marrow, Cerebellum, Self-made"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-surface-700 mb-1.5">
                Linked Topic
              </label>
              <select
                value={formData.linkedTopicId}
                onChange={(e) => setFormData((current) => ({ ...current, linkedTopicId: e.target.value }))}
                className="select"
                disabled={isLoadingTopics}
              >
                <option value="">None</option>
                {topics.map((topic) => (
                  <option key={topic.id} value={topic.id}>
                    {topic.name} ({topic.subject})
                  </option>
                ))}
              </select>
              <p className="text-xs text-surface-500 mt-1">
                Link mini-tests to a topic to update that topic’s checklist automatically.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1.5">
                  Total Questions
                </label>
                <input
                  type="number"
                  min="1"
                  value={formData.totalQuestions}
                  onChange={(e) => setFormData((current) => ({ ...current, totalQuestions: e.target.value }))}
                  className="input"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1.5">
                  Attempted
                </label>
                <input
                  type="number"
                  min="0"
                  value={formData.attempted}
                  onChange={(e) => setFormData((current) => ({ ...current, attempted: e.target.value }))}
                  className="input"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1.5">
                  Correct
                </label>
                <input
                  type="number"
                  min="0"
                  value={formData.correct}
                  onChange={(e) => setFormData((current) => ({ ...current, correct: e.target.value }))}
                  className="input"
                  required
                />
              </div>
            </div>

            <div className="rounded-xl border border-surface-200 bg-surface-50 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-surface-900">Score Preview</p>
                  <p className="text-xs text-surface-500">
                    Incorrect and unattempted are calculated on save.
                  </p>
                </div>
                <div
                  className={cn(
                    'text-lg font-semibold',
                    accuracyPreview >= 70
                      ? 'text-accent-600'
                      : accuracyPreview >= 50
                        ? 'text-warning-600'
                        : 'text-danger-600'
                  )}
                >
                  {accuracyPreview || 0}%
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <h2 className="text-lg font-semibold text-surface-900">Subject Breakdown</h2>
                  <p className="text-sm text-surface-500">
                    Optional, but worth entering because this drives patch tasks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addSubjectRow}
                  className="btn-secondary btn-sm inline-flex items-center gap-2"
                >
                  <Plus size={16} />
                  Add Subject
                </button>
              </div>

              <div className="space-y-3">
                {subjectScores.length === 0 && (
                  <div className="rounded-xl border border-dashed border-surface-300 px-4 py-6 text-sm text-surface-500">
                    No subject rows added yet.
                  </div>
                )}

                {subjectScores.map((row, index) => (
                  <div key={index} className="grid grid-cols-1 sm:grid-cols-[1.4fr_0.7fr_0.7fr_auto] gap-3">
                    <select
                      value={row.subject}
                      onChange={(e) => updateSubjectScore(index, 'subject', e.target.value)}
                      className="select"
                    >
                      <option value="">Select subject...</option>
                      {SUBJECTS.map((subject) => (
                        <option key={subject} value={subject}>
                          {subject}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="0"
                      value={row.total}
                      onChange={(e) => updateSubjectScore(index, 'total', e.target.value)}
                      className="input"
                      placeholder="Total"
                    />
                    <input
                      type="number"
                      min="0"
                      value={row.correct}
                      onChange={(e) => updateSubjectScore(index, 'correct', e.target.value)}
                      className="input"
                      placeholder="Correct"
                    />
                    <button
                      type="button"
                      onClick={() => removeSubjectRow(index)}
                      className="inline-flex items-center justify-center rounded-lg border border-surface-200 px-3 text-surface-500 hover:bg-danger-50 hover:text-danger-600 hover:border-danger-200"
                      aria-label="Remove subject row"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-end">
              <Link href="/tests" className="btn-secondary btn-md text-center">
                Cancel
              </Link>
              <button type="submit" disabled={isSubmitting} className="btn-primary btn-md">
                {isSubmitting ? 'Saving...' : 'Save Test'}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
