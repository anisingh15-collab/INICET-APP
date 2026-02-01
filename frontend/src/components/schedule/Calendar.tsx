'use client';

import { useState, useMemo, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  BookOpen,
  RefreshCw,
  FileText,
  Trophy,
  Coffee,
} from 'lucide-react';
import clsx from 'clsx';
import {
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  format,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  startOfWeek,
  endOfWeek,
  isToday,
  parseISO,
} from 'date-fns';

interface ScheduleDay {
  date: string;
  dayType: string;
  tasks: Array<{
    id: string;
    title: string;
    type: string;
    status: string;
  }>;
  isTestDay: boolean;
  testType?: string;
  currentBlock?: { id: string; name: string };
  completionPercentage?: number;
}

interface StudyBlock {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  subjects: string[];
  status: string;
}

interface CalendarProps {
  schedule: {
    phases: Array<{
      id: string;
      name: string;
      blocks: StudyBlock[];
    }>;
    examDate: string;
    startDate: string;
  } | null;
  dailyPlans?: Record<string, ScheduleDay>;
  onDayClick?: (date: string) => void;
  selectedDate?: string;
}

const DAY_TYPE_COLORS: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
  build: { bg: 'bg-primary-100', text: 'text-primary-700', icon: <BookOpen size={12} /> },
  maintenance: { bg: 'bg-accent-100', text: 'text-accent-700', icon: <RefreshCw size={12} /> },
  half: { bg: 'bg-amber-100', text: 'text-amber-700', icon: <Coffee size={12} /> },
  test: { bg: 'bg-danger-100', text: 'text-danger-700', icon: <FileText size={12} /> },
  analysis: { bg: 'bg-purple-100', text: 'text-purple-700', icon: <Trophy size={12} /> },
};

const BLOCK_COLORS = [
  'bg-blue-500',
  'bg-emerald-500',
  'bg-purple-500',
  'bg-amber-500',
  'bg-pink-500',
  'bg-cyan-500',
  'bg-orange-500',
  'bg-indigo-500',
];

export default function Calendar({
  schedule,
  dailyPlans = {},
  onDayClick,
  selectedDate,
}: CalendarProps) {
  // Default to selected date's month or current date
  const [currentMonth, setCurrentMonth] = useState(() => {
    if (selectedDate) {
      return parseISO(selectedDate);
    }
    return new Date();
  });

  // Update month when selected date changes to a different month
  useEffect(() => {
    if (selectedDate) {
      const selectedMonth = parseISO(selectedDate);
      if (!isSameMonth(selectedMonth, currentMonth)) {
        setCurrentMonth(selectedMonth);
      }
    }
  }, [selectedDate]);

  // Get all blocks with colors
  const blocksWithColors = useMemo(() => {
    if (!schedule) return [];
    let colorIdx = 0;
    return schedule.phases.flatMap(phase =>
      phase.blocks.map(block => ({
        ...block,
        phaseName: phase.name,
        color: BLOCK_COLORS[colorIdx++ % BLOCK_COLORS.length],
      }))
    );
  }, [schedule]);

  // Get days for the calendar grid
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const calendarStart = startOfWeek(monthStart);
    const calendarEnd = endOfWeek(monthEnd);

    return eachDayOfInterval({ start: calendarStart, end: calendarEnd });
  }, [currentMonth]);

  // Get block for a specific date
  const getBlockForDate = (dateStr: string) => {
    return blocksWithColors.find(
      block => block.startDate <= dateStr && block.endDate >= dateStr
    );
  };

  // Check if date is exam day
  const isExamDay = (dateStr: string) => {
    return schedule?.examDate === dateStr;
  };

  return (
    <div className="card">
      {/* Calendar Header */}
      <div className="p-4 border-b border-surface-200 flex items-center justify-between">
        <button
          onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
          className="p-2 hover:bg-surface-100 rounded-lg transition-colors"
        >
          <ChevronLeft size={20} />
        </button>
        <h2 className="text-lg font-semibold text-surface-900">
          {format(currentMonth, 'MMMM yyyy')}
        </h2>
        <button
          onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
          className="p-2 hover:bg-surface-100 rounded-lg transition-colors"
        >
          <ChevronRight size={20} />
        </button>
      </div>

      {/* Day Headers */}
      <div className="grid grid-cols-7 border-b border-surface-200">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
          <div
            key={day}
            className="p-2 text-center text-xs font-medium text-surface-500 uppercase"
          >
            {day}
          </div>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7">
        {calendarDays.map(day => {
          const dateStr = format(day, 'yyyy-MM-dd');
          const isCurrentMonth = isSameMonth(day, currentMonth);
          const isSelected = selectedDate === dateStr;
          const dayPlan = dailyPlans[dateStr];
          const block = getBlockForDate(dateStr);
          const examDay = isExamDay(dateStr);
          const todayCheck = isToday(day);

          return (
            <div
              key={dateStr}
              onClick={() => isCurrentMonth && onDayClick?.(dateStr)}
              className={clsx(
                'min-h-[80px] p-1 border-b border-r border-surface-100 transition-colors',
                isCurrentMonth ? 'cursor-pointer hover:bg-surface-50' : 'bg-surface-50 opacity-50',
                isSelected && 'ring-2 ring-primary-500 ring-inset',
                examDay && 'bg-danger-50'
              )}
            >
              {/* Date Number */}
              <div className="flex items-center justify-between mb-1">
                <span
                  className={clsx(
                    'text-sm font-medium w-6 h-6 flex items-center justify-center rounded-full',
                    todayCheck && 'bg-primary-500 text-white',
                    examDay && !todayCheck && 'bg-danger-500 text-white',
                    !todayCheck && !examDay && (isCurrentMonth ? 'text-surface-900' : 'text-surface-400')
                  )}
                >
                  {format(day, 'd')}
                </span>
                {dayPlan?.completionPercentage !== undefined && dayPlan.completionPercentage > 0 && (
                  <span
                    className={clsx(
                      'text-xs font-medium px-1.5 rounded',
                      dayPlan.completionPercentage === 100
                        ? 'bg-accent-100 text-accent-700'
                        : 'bg-surface-100 text-surface-600'
                    )}
                  >
                    {dayPlan.completionPercentage}%
                  </span>
                )}
              </div>

              {/* Block indicator */}
              {block && isCurrentMonth && (
                <div
                  className={clsx(
                    'text-xs px-1 py-0.5 rounded truncate text-white mb-1',
                    block.color
                  )}
                  title={block.name}
                >
                  {block.subjects?.[0] || block.name.slice(0, 10)}
                </div>
              )}

              {/* Day type indicator */}
              {dayPlan?.dayType && isCurrentMonth && (
                <div
                  className={clsx(
                    'flex items-center gap-1 text-xs px-1 py-0.5 rounded',
                    DAY_TYPE_COLORS[dayPlan.dayType]?.bg,
                    DAY_TYPE_COLORS[dayPlan.dayType]?.text
                  )}
                >
                  {DAY_TYPE_COLORS[dayPlan.dayType]?.icon}
                  <span className="capitalize truncate">{dayPlan.dayType}</span>
                </div>
              )}

              {/* Test indicator */}
              {dayPlan?.isTestDay && isCurrentMonth && (
                <div className="text-xs text-danger-600 font-medium mt-0.5">
                  {dayPlan.testType?.toUpperCase() || 'TEST'}
                </div>
              )}

              {/* Exam day label */}
              {examDay && isCurrentMonth && (
                <div className="text-xs font-bold text-danger-600 mt-1">
                  EXAM DAY
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="p-4 border-t border-surface-200">
        <div className="flex flex-wrap gap-3 text-xs">
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 rounded bg-primary-500"></div>
            <span className="text-surface-600">Today</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 rounded bg-danger-500"></div>
            <span className="text-surface-600">Exam</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 rounded bg-accent-500"></div>
            <span className="text-surface-600">100%</span>
          </div>
          {Object.entries(DAY_TYPE_COLORS).slice(0, 3).map(([type, config]) => (
            <div key={type} className="flex items-center gap-1">
              <div className={clsx('w-3 h-3 rounded', config.bg)}></div>
              <span className="text-surface-600 capitalize">{type}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
