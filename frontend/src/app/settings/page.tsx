'use client';

import { useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';

type DayType = 'build' | 'maintenance' | 'test';

interface WeekPattern {
  mon: DayType;
  tue: DayType;
  wed: DayType;
  thu: DayType;
  fri: DayType;
  sat: DayType;
  sun: DayType;
}

const DAY_LABELS: Record<keyof WeekPattern, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

const DAY_TYPE_INFO: Record<DayType, { emoji: string; label: string; description: string; color: string }> = {
  build: {
    emoji: '🔨',
    label: 'Build Day',
    description: 'New topics, QBank, Anki generation',
    color: 'bg-blue-100 text-blue-800 border-blue-300',
  },
  maintenance: {
    emoji: '🔄',
    label: 'Maintenance Day',
    description: 'R2/R7 reviews, Anki revision, consolidation',
    color: 'bg-green-100 text-green-800 border-green-300',
  },
  test: {
    emoji: '📝',
    label: 'Test Day',
    description: 'GTs, mock tests, weak area analysis',
    color: 'bg-purple-100 text-purple-800 border-purple-300',
  },
};

export default function SettingsPage() {
  const [weekPattern, setWeekPattern] = useState<WeekPattern>({
    mon: 'build',
    tue: 'build',
    wed: 'maintenance',
    thu: 'build',
    fri: 'build',
    sat: 'test',
    sun: 'maintenance',
  });

  const [dailyGoal, setDailyGoal] = useState(50);
  const [llmProvider, setLlmProvider] = useState('anthropic');

  const handleDayChange = (day: keyof WeekPattern, type: DayType) => {
    setWeekPattern(prev => ({ ...prev, [day]: type }));
  };

  const handleSave = () => {
    // In a real app, this would save to the backend
    localStorage.setItem('weekPattern', JSON.stringify(weekPattern));
    localStorage.setItem('dailyGoal', String(dailyGoal));
    localStorage.setItem('llmProvider', llmProvider);
    toast.success('Settings saved!');
  };

  const presets = {
    standard: { mon: 'build', tue: 'build', wed: 'maintenance', thu: 'build', fri: 'build', sat: 'test', sun: 'maintenance' },
    intensive: { mon: 'build', tue: 'build', wed: 'build', thu: 'build', fri: 'build', sat: 'test', sun: 'maintenance' },
    balanced: { mon: 'build', tue: 'maintenance', wed: 'build', thu: 'maintenance', fri: 'build', sat: 'test', sun: 'maintenance' },
    examWeek: { mon: 'test', tue: 'maintenance', wed: 'test', thu: 'maintenance', fri: 'test', sat: 'test', sun: 'maintenance' },
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-4 py-4">
          <div className="flex items-center gap-4">
            <Link href="/" className="text-gray-500 hover:text-gray-700">
              ← Back
            </Link>
            <h1 className="text-xl font-bold text-gray-900">Settings</h1>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6">
        {/* Week Pattern Section */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">Week Pattern</h2>
          <p className="text-sm text-gray-500 mb-4">
            Configure which days are for building new knowledge vs maintenance/review
          </p>

          {/* Presets */}
          <div className="mb-6">
            <p className="text-sm font-medium text-gray-700 mb-2">Quick Presets:</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setWeekPattern(presets.standard as WeekPattern)}
                className="px-3 py-1.5 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700"
              >
                Standard
              </button>
              <button
                onClick={() => setWeekPattern(presets.intensive as WeekPattern)}
                className="px-3 py-1.5 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700"
              >
                Intensive
              </button>
              <button
                onClick={() => setWeekPattern(presets.balanced as WeekPattern)}
                className="px-3 py-1.5 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700"
              >
                Balanced
              </button>
              <button
                onClick={() => setWeekPattern(presets.examWeek as WeekPattern)}
                className="px-3 py-1.5 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700"
              >
                Exam Week
              </button>
            </div>
          </div>

          {/* Day Configuration */}
          <div className="space-y-3">
            {(Object.keys(weekPattern) as Array<keyof WeekPattern>).map(day => (
              <div key={day} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <span className="font-medium text-gray-900 w-28">{DAY_LABELS[day]}</span>
                <div className="flex gap-2">
                  {(['build', 'maintenance', 'test'] as DayType[]).map(type => (
                    <button
                      key={type}
                      onClick={() => handleDayChange(day, type)}
                      className={`px-3 py-1.5 text-sm rounded-lg border transition-all ${
                        weekPattern[day] === type
                          ? DAY_TYPE_INFO[type].color + ' border-2'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      {DAY_TYPE_INFO[type].emoji} {DAY_TYPE_INFO[type].label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Legend */}
          <div className="mt-4 pt-4 border-t border-gray-200">
            <p className="text-sm font-medium text-gray-700 mb-2">Day Types:</p>
            <div className="grid gap-2">
              {(['build', 'maintenance', 'test'] as DayType[]).map(type => (
                <div key={type} className="flex items-center gap-2 text-sm">
                  <span className={`px-2 py-1 rounded ${DAY_TYPE_INFO[type].color}`}>
                    {DAY_TYPE_INFO[type].emoji} {DAY_TYPE_INFO[type].label}
                  </span>
                  <span className="text-gray-500">{DAY_TYPE_INFO[type].description}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Daily Goal Section */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">Daily Goal</h2>
          <p className="text-sm text-gray-500 mb-4">
            Target number of questions to complete each day
          </p>
          
          <div className="flex items-center gap-4">
            <input
              type="range"
              min="10"
              max="200"
              step="10"
              value={dailyGoal}
              onChange={e => setDailyGoal(Number(e.target.value))}
              className="flex-1"
            />
            <div className="w-20 text-center">
              <span className="text-2xl font-bold text-gray-900">{dailyGoal}</span>
              <p className="text-xs text-gray-500">questions</p>
            </div>
          </div>
          
          <div className="mt-3 flex gap-2">
            {[30, 50, 75, 100, 150].map(goal => (
              <button
                key={goal}
                onClick={() => setDailyGoal(goal)}
                className={`px-3 py-1 text-sm rounded-lg ${
                  dailyGoal === goal 
                    ? 'bg-blue-600 text-white' 
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {goal}
              </button>
            ))}
          </div>
        </div>

        {/* LLM Provider Section */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">AI Provider</h2>
          <p className="text-sm text-gray-500 mb-4">
            Choose which AI model to use for generating content
          </p>
          
          <div className="space-y-2">
            {[
              { value: 'anthropic', label: 'Claude (Anthropic)', desc: 'Recommended for medical content' },
              { value: 'openai', label: 'GPT-4 (OpenAI)', desc: 'Alternative option' },
              { value: 'gemini', label: 'Gemini (Google)', desc: 'Alternative option' },
            ].map(provider => (
              <label
                key={provider.value}
                className={`flex items-center p-3 rounded-lg border cursor-pointer transition-all ${
                  llmProvider === provider.value
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <input
                  type="radio"
                  name="llmProvider"
                  value={provider.value}
                  checked={llmProvider === provider.value}
                  onChange={e => setLlmProvider(e.target.value)}
                  className="mr-3"
                />
                <div>
                  <p className="font-medium text-gray-900">{provider.label}</p>
                  <p className="text-xs text-gray-500">{provider.desc}</p>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* API Keys Section */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">API Configuration</h2>
          <p className="text-sm text-gray-500 mb-4">
            API keys are configured in the backend .env file
          </p>
          
          <div className="p-4 bg-amber-50 rounded-lg border border-amber-200">
            <p className="text-sm text-amber-800">
              <strong>Note:</strong> To enable AI features (Anki generation, Chat, Micro-CRN), add your Anthropic API key to:
            </p>
            <code className="block mt-2 p-2 bg-white rounded text-xs text-gray-700">
              ~/Desktop/inicet-prep-app/.env
            </code>
            <p className="text-xs text-amber-700 mt-2">
              Add: ANTHROPIC_API_KEY=sk-ant-...
            </p>
          </div>
        </div>

        {/* Save Button */}
        <button
          onClick={handleSave}
          className="w-full bg-blue-600 text-white py-3 rounded-xl font-medium hover:bg-blue-700 transition-colors"
        >
          Save Settings
        </button>
      </main>
    </div>
  );
}
