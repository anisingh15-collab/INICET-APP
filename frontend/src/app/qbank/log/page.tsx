'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import Sidebar from '@/components/layout/Sidebar';
import apiClient from '@/lib/api';
import {
  ArrowLeft,
  AlertCircle,
  CheckCircle,
  Clock,
  Target,
  Brain,
  Zap,
  AlertTriangle,
  Timer,
  Crosshair,
  Info,
} from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { cn, calculateAccuracy, formatTime, getAccuracyColor } from '@/lib/utils';

// Constants
const SOURCES = ['Marrow', 'PrepLadder', 'DAMS', 'Bhatia', 'DBMCI', 'Custom'];

const SESSION_TYPES = [
  { value: 'timed', label: 'Timed', icon: Clock, description: 'Standard timed practice' },
  { value: 'practice', label: 'Practice', icon: Target, description: 'Untimed practice mode' },
  { value: 'review', label: 'Review', icon: CheckCircle, description: 'Review session' },
];

const ERROR_TYPES = [
  {
    key: 'conceptGap',
    label: 'Concept Gap',
    description: "Didn't know the underlying concept",
    icon: Brain,
    color: 'text-danger-600',
  },
  {
    key: 'executionError',
    label: 'Execution Error',
    description: 'Knew the concept but made a mistake applying it',
    icon: Crosshair,
    color: 'text-warning-600',
  },
  {
    key: 'careless',
    label: 'Careless',
    description: 'Silly mistake or misread the question',
    icon: AlertTriangle,
    color: 'text-warning-500',
  },
  {
    key: 'timing',
    label: 'Timing',
    description: 'Ran out of time or rushed',
    icon: Timer,
    color: 'text-primary-600',
  },
  {
    key: 'trapFell',
    label: 'Fell for Trap',
    description: 'Distractor tricked me',
    icon: Zap,
    color: 'text-purple-600',
  },
];

// Types
interface FormData {
  topicId: string;
  questionCount: string;
  correctCount: string;
  timeSpent: string;
  sessionType: string;
  source: string;
  errorTypes: {
    conceptGap: number;
    executionError: number;
    careless: number;
    timing: number;
    trapFell: number;
  };
  wrongNotes: string;
  guessedNotes: string;
}

interface ValidationErrors {
  topicId?: string;
  questionCount?: string;
  correctCount?: string;
  timeSpent?: string;
  errorTypes?: string;
}

// Counter Component
function Counter({
  value,
  onChange,
  min = 0,
  max = 100,
  disabled = false,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={disabled || value <= min}
        className="w-8 h-8 rounded-lg border border-surface-200 hover:bg-surface-100 flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        -
      </button>
      <span className="w-8 text-center font-medium tabular-nums">{value}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={disabled || value >= max}
        className="w-8 h-8 rounded-lg border border-surface-200 hover:bg-surface-100 flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        +
      </button>
    </div>
  );
}

// Session Type Selector
function SessionTypeSelector({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {SESSION_TYPES.map((type) => {
        const Icon = type.icon;
        const isSelected = value === type.value;
        return (
          <button
            key={type.value}
            type="button"
            onClick={() => onChange(type.value)}
            className={cn(
              'flex flex-col items-center p-3 rounded-lg border transition-all',
              isSelected
                ? 'border-primary-500 bg-primary-50 text-primary-700'
                : 'border-surface-200 hover:bg-surface-50 text-surface-600'
            )}
          >
            <Icon size={20} className={isSelected ? 'text-primary-600' : ''} />
            <span className="text-sm font-medium mt-1">{type.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// Stats Preview Card
function StatsPreview({
  questionCount,
  correctCount,
  timeSpent,
}: {
  questionCount: number;
  correctCount: number;
  timeSpent: number;
}) {
  const accuracy = calculateAccuracy(correctCount, questionCount);
  const wrongCount = Math.max(0, questionCount - correctCount);
  const avgTimePerQ = questionCount > 0 && timeSpent > 0
    ? Math.round(timeSpent / questionCount)
    : 0;

  if (!questionCount && !correctCount) {
    return null;
  }

  return (
    <div className="p-4 rounded-lg bg-surface-100 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-surface-600">Accuracy</span>
        <span className={cn('text-xl font-bold', getAccuracyColor(accuracy))}>
          {accuracy}%
        </span>
      </div>
      <div className="grid grid-cols-3 gap-4 text-center">
        <div>
          <p className="text-2xl font-bold text-accent-600">{correctCount}</p>
          <p className="text-xs text-surface-500">Correct</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-danger-600">{wrongCount}</p>
          <p className="text-xs text-surface-500">Wrong</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-surface-700">
            {avgTimePerQ > 0 ? `${avgTimePerQ}s` : '-'}
          </p>
          <p className="text-xs text-surface-500">Avg/Q</p>
        </div>
      </div>
    </div>
  );
}

export default function LogQBankPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedTopicId = searchParams.get('topicId');

  const [topics, setTopics] = useState<Array<{ id: string; name: string }>>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const [formData, setFormData] = useState<FormData>({
    topicId: preselectedTopicId || '',
    questionCount: '',
    correctCount: '',
    timeSpent: '',
    sessionType: 'timed',
    source: 'Marrow',
    errorTypes: {
      conceptGap: 0,
      executionError: 0,
      careless: 0,
      timing: 0,
      trapFell: 0,
    },
    wrongNotes: '',
    guessedNotes: '',
  });

  // Derived values
  const questionCount = parseInt(formData.questionCount) || 0;
  const correctCount = parseInt(formData.correctCount) || 0;
  const timeSpentSeconds = (parseInt(formData.timeSpent) || 0) * 60;
  const wrongCount = Math.max(0, questionCount - correctCount);
  const totalErrorTypes = Object.values(formData.errorTypes).reduce((a, b) => a + b, 0);

  // Redirect if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [user, authLoading, router]);

  // Load topics
  useEffect(() => {
    if (user) {
      loadTopics();
    }
  }, [user]);

  async function loadTopics() {
    try {
      const res = await apiClient.getTopics();
      if (res.success && res.data) {
        setTopics(res.data.topics.map((t: { id: string; name: string }) => ({ id: t.id, name: t.name })));
      }
    } catch (error) {
      toast.error('Failed to load topics');
    }
  }

  // Validation
  const validate = (): boolean => {
    const newErrors: ValidationErrors = {};

    if (!formData.topicId) {
      newErrors.topicId = 'Please select a topic';
    }

    if (!formData.questionCount || parseInt(formData.questionCount) < 1) {
      newErrors.questionCount = 'Enter at least 1 question';
    } else if (parseInt(formData.questionCount) > 500) {
      newErrors.questionCount = 'Maximum 500 questions';
    }

    if (!formData.correctCount && formData.correctCount !== '0') {
      newErrors.correctCount = 'Enter number of correct answers';
    } else if (parseInt(formData.correctCount) > parseInt(formData.questionCount || '0')) {
      newErrors.correctCount = 'Cannot exceed total questions';
    }

    if (wrongCount > 0 && totalErrorTypes !== wrongCount) {
      newErrors.errorTypes = `Error breakdown should total ${wrongCount} (currently ${totalErrorTypes})`;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Handle field blur
  const handleBlur = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  // Update error type
  function updateErrorType(key: keyof typeof formData.errorTypes, value: number) {
    setFormData((prev) => ({
      ...prev,
      errorTypes: {
        ...prev.errorTypes,
        [key]: Math.max(0, Math.min(wrongCount, value)),
      },
    }));
  }

  // Distribute errors evenly
  function distributeErrors() {
    if (wrongCount === 0) return;

    const base = Math.floor(wrongCount / 5);
    const remainder = wrongCount % 5;

    setFormData((prev) => ({
      ...prev,
      errorTypes: {
        conceptGap: base + (remainder > 0 ? 1 : 0),
        executionError: base + (remainder > 1 ? 1 : 0),
        careless: base + (remainder > 2 ? 1 : 0),
        timing: base + (remainder > 3 ? 1 : 0),
        trapFell: base + (remainder > 4 ? 1 : 0),
      },
    }));
  }

  // Handle submit
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    // Mark all fields as touched
    setTouched({
      topicId: true,
      questionCount: true,
      correctCount: true,
      errorTypes: true,
    });

    if (!validate()) {
      toast.error('Please fix the errors before submitting');
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = {
        topicId: formData.topicId,
        questionCount,
        correctCount,
        timeSpent: timeSpentSeconds,
        sessionType: formData.sessionType,
        source: formData.source,
        errorTypes: formData.errorTypes,
        wrongNotes: formData.wrongNotes ? formData.wrongNotes.split('\n').filter(Boolean) : [],
        guessedNotes: formData.guessedNotes ? formData.guessedNotes.split('\n').filter(Boolean) : [],
      };

      const res = await apiClient.createSession(payload);

      if (res.success) {
        toast.success('Session logged successfully!');
        router.push(`/topics/${formData.topicId}`);
      } else {
        toast.error(res.error || 'Failed to log session');
      }
    } catch (error) {
      toast.error('Failed to log session');
    } finally {
      setIsSubmitting(false);
    }
  }

  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-surface-50 flex items-center justify-center">
        <div className="spinner spinner-lg text-primary-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-50 flex">
      <Sidebar />

      <main className="flex-1 p-6 lg:p-8 overflow-auto">
        <div className="max-w-2xl mx-auto">
          {/* Header */}
          <div className="mb-6">
            <Link
              href="/qbank"
              className="inline-flex items-center gap-2 text-surface-500 hover:text-surface-700 mb-4"
            >
              <ArrowLeft size={18} />
              Back to QBank
            </Link>
            <h1 className="text-2xl font-bold text-surface-900">Log QBank Session</h1>
            <p className="text-surface-500 mt-1">
              Record your practice session results and error analysis
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Topic & Source */}
            <div className="card p-6 space-y-4">
              <h3 className="font-semibold text-surface-900">Session Details</h3>

              <div>
                <label className="label">
                  Topic <span className="text-danger-500">*</span>
                </label>
                <select
                  value={formData.topicId}
                  onChange={(e) => setFormData({ ...formData, topicId: e.target.value })}
                  onBlur={() => handleBlur('topicId')}
                  className={cn('select', touched.topicId && errors.topicId && 'border-danger-500')}
                >
                  <option value="">Select topic...</option>
                  {topics.map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.name}
                    </option>
                  ))}
                </select>
                {touched.topicId && errors.topicId && (
                  <p className="form-error">{errors.topicId}</p>
                )}
              </div>

              <div>
                <label className="label">Session Type</label>
                <SessionTypeSelector
                  value={formData.sessionType}
                  onChange={(value) => setFormData({ ...formData, sessionType: value })}
                />
              </div>

              <div>
                <label className="label">Source</label>
                <select
                  value={formData.source}
                  onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                  className="select"
                >
                  {SOURCES.map((source) => (
                    <option key={source} value={source}>
                      {source}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Results */}
            <div className="card p-6 space-y-4">
              <h3 className="font-semibold text-surface-900">Session Results</h3>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="label">
                    Questions <span className="text-danger-500">*</span>
                  </label>
                  <input
                    type="number"
                    value={formData.questionCount}
                    onChange={(e) => setFormData({ ...formData, questionCount: e.target.value })}
                    onBlur={() => handleBlur('questionCount')}
                    className={cn('input', touched.questionCount && errors.questionCount && 'border-danger-500')}
                    placeholder="30"
                    min="1"
                    max="500"
                  />
                  {touched.questionCount && errors.questionCount && (
                    <p className="form-error">{errors.questionCount}</p>
                  )}
                </div>

                <div>
                  <label className="label">
                    Correct <span className="text-danger-500">*</span>
                  </label>
                  <input
                    type="number"
                    value={formData.correctCount}
                    onChange={(e) => setFormData({ ...formData, correctCount: e.target.value })}
                    onBlur={() => handleBlur('correctCount')}
                    className={cn('input', touched.correctCount && errors.correctCount && 'border-danger-500')}
                    placeholder="22"
                    min="0"
                    max={questionCount || 500}
                  />
                  {touched.correctCount && errors.correctCount && (
                    <p className="form-error">{errors.correctCount}</p>
                  )}
                </div>

                <div>
                  <label className="label">Time (min)</label>
                  <input
                    type="number"
                    value={formData.timeSpent}
                    onChange={(e) => setFormData({ ...formData, timeSpent: e.target.value })}
                    className="input"
                    placeholder="45"
                    min="1"
                    max="600"
                  />
                </div>
              </div>

              <StatsPreview
                questionCount={questionCount}
                correctCount={correctCount}
                timeSpent={timeSpentSeconds}
              />
            </div>

            {/* Error Breakdown */}
            <div className="card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-surface-900">Error Breakdown</h3>
                  <p className="text-sm text-surface-500 mt-1">
                    Categorize your {wrongCount} wrong answer{wrongCount !== 1 ? 's' : ''}
                  </p>
                </div>
                {wrongCount > 0 && (
                  <button
                    type="button"
                    onClick={distributeErrors}
                    className="btn-ghost btn-sm"
                  >
                    Auto-distribute
                  </button>
                )}
              </div>

              {wrongCount > 0 && totalErrorTypes !== wrongCount && (
                <div className="alert-warning">
                  <Info size={18} />
                  <span>
                    {totalErrorTypes < wrongCount
                      ? `${wrongCount - totalErrorTypes} error${wrongCount - totalErrorTypes !== 1 ? 's' : ''} remaining to categorize`
                      : `${totalErrorTypes - wrongCount} too many errors categorized`}
                  </span>
                </div>
              )}

              <div className="space-y-3">
                {ERROR_TYPES.map((error) => {
                  const Icon = error.icon;
                  return (
                    <div
                      key={error.key}
                      className={cn(
                        'flex items-center justify-between p-3 rounded-lg border transition-colors',
                        formData.errorTypes[error.key as keyof typeof formData.errorTypes] > 0
                          ? 'border-surface-300 bg-surface-50'
                          : 'border-surface-200'
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <Icon size={20} className={error.color} />
                        <div>
                          <p className="text-sm font-medium text-surface-700">{error.label}</p>
                          <p className="text-xs text-surface-500">{error.description}</p>
                        </div>
                      </div>
                      <Counter
                        value={formData.errorTypes[error.key as keyof typeof formData.errorTypes]}
                        onChange={(value) =>
                          updateErrorType(error.key as keyof typeof formData.errorTypes, value)
                        }
                        min={0}
                        max={wrongCount}
                        disabled={wrongCount === 0}
                      />
                    </div>
                  );
                })}
              </div>

              {touched.errorTypes && errors.errorTypes && (
                <p className="form-error">{errors.errorTypes}</p>
              )}
            </div>

            {/* Notes */}
            <div className="card p-6 space-y-4">
              <h3 className="font-semibold text-surface-900">Notes (Optional)</h3>
              <p className="text-sm text-surface-500">
                Document specific questions or concepts to review later
              </p>

              <div>
                <label className="label">Wrong Questions Notes</label>
                <textarea
                  value={formData.wrongNotes}
                  onChange={(e) => setFormData({ ...formData, wrongNotes: e.target.value })}
                  className="textarea h-32"
                  placeholder="One note per line:&#10;1. Confused Li-Fraumeni vs MEN syndrome&#10;2. Forgot cutoff for staging..."
                />
                <p className="form-hint">
                  These notes can be used to generate Anki cards later
                </p>
              </div>

              <div>
                <label className="label">Guessed Questions Notes</label>
                <textarea
                  value={formData.guessedNotes}
                  onChange={(e) => setFormData({ ...formData, guessedNotes: e.target.value })}
                  className="textarea h-24"
                  placeholder="Questions you guessed correctly but weren't sure about..."
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <Link href="/qbank" className="btn-secondary btn-md flex-1">
                Cancel
              </Link>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary btn-md flex-1"
              >
                {isSubmitting ? (
                  <>
                    <span className="spinner spinner-sm" />
                    Saving...
                  </>
                ) : (
                  'Save Session'
                )}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
