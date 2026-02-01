'use client';

import { useState, useRef, useEffect } from 'react';
import {
  X,
  Send,
  Sparkles,
  Calendar,
  Clock,
  AlertCircle,
  Target,
  RefreshCw,
  Check,
  Loader2,
  ChevronDown,
  ChevronUp,
  Save,
  MessageSquare,
  Sunrise,
  Sun,
  Moon,
} from 'lucide-react';
import clsx from 'clsx';
import ReactMarkdown from 'react-markdown';
import apiClient from '@/lib/api';
import toast from 'react-hot-toast';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  proposedPlan?: any;
  savedPlan?: boolean;
}

interface ScheduleChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDate: string;
  onPlanSaved: (date: string, plan: any) => void;
}

const QUICK_ACTIONS = [
  {
    id: 'plan-day',
    label: 'Plan My Day',
    icon: Calendar,
    prompt: 'Help me create a study plan for today',
  },
  {
    id: 'whats-due',
    label: "What's Due?",
    icon: AlertCircle,
    prompt: 'What revisions and topics are due for me today based on spaced repetition?',
  },
  {
    id: 'focus-weak',
    label: 'Focus Weak Areas',
    icon: Target,
    prompt: 'Help me focus on my weak areas today. What should I prioritize?',
  },
  {
    id: 'reschedule',
    label: 'Reschedule Tasks',
    icon: RefreshCw,
    prompt: 'I need to reschedule some tasks. What do I have pending?',
  },
];

const timeSlotIcons: Record<string, React.ElementType> = {
  morning: Sunrise,
  afternoon: Sun,
  evening: Moon,
};

export default function ScheduleChatPanel({
  isOpen,
  onClose,
  selectedDate,
  onPlanSaved,
}: ScheduleChatPanelProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [availableHours, setAvailableHours] = useState<number>(6);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [showHoursSelector, setShowHoursSelector] = useState(false);
  const [expandedPlan, setExpandedPlan] = useState<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Reset session when date changes
  useEffect(() => {
    setSessionId(null);
    setMessages([]);
  }, [selectedDate]);

  async function sendMessage(content: string) {
    if (!content.trim() || isLoading) return;

    const userMessage: Message = {
      role: 'user',
      content: content.trim(),
      timestamp: new Date().toISOString(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const res = await apiClient.scheduleChat.sendMessage({
        content: content.trim(),
        date: selectedDate,
        availableHours,
        sessionId: sessionId || undefined,
      });

      if (res.success && res.data) {
        if (res.data.sessionId) {
          setSessionId(res.data.sessionId);
        }

        const assistantMessage: Message = {
          role: 'assistant',
          content: res.data.message,
          timestamp: new Date().toISOString(),
          proposedPlan: res.data.proposedPlan,
        };

        setMessages(prev => [...prev, assistantMessage]);

        // Auto-expand the plan if one was proposed
        if (res.data.proposedPlan) {
          setExpandedPlan(messages.length + 1);
        }
      }
    } catch (error) {
      console.error('Failed to send message:', error);
      toast.error('Failed to send message');

      // Remove the user message on error
      setMessages(prev => prev.slice(0, -1));
    } finally {
      setIsLoading(false);
    }
  }

  async function savePlan(plan: any, messageIndex: number) {
    setIsSaving(true);
    try {
      const userPrompt = messages
        .filter(m => m.role === 'user')
        .map(m => m.content)
        .join(' | ')
        .slice(0, 200);

      const res = await apiClient.scheduleChat.savePlan({
        date: selectedDate,
        plan,
        userPrompt,
      });

      if (res.success && res.data) {
        // Mark the message as saved
        setMessages(prev => prev.map((m, i) =>
          i === messageIndex ? { ...m, savedPlan: true } : m
        ));

        // Notify parent to update schedule view
        onPlanSaved(selectedDate, res.data.plan);

        toast.success('Plan saved! Check your daily view.');
      }
    } catch (error) {
      console.error('Failed to save plan:', error);
      toast.error('Failed to save plan');
    } finally {
      setIsSaving(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  }

  function handleQuickAction(prompt: string) {
    sendMessage(prompt);
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-y-0 right-0 w-full sm:w-[450px] bg-white shadow-2xl z-50 flex flex-col border-l border-surface-200">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-surface-200 bg-gradient-to-r from-primary-50 to-accent-50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center">
            <Sparkles className="text-primary-600" size={20} />
          </div>
          <div>
            <h2 className="font-semibold text-surface-900">Schedule Assistant</h2>
            <p className="text-xs text-surface-500">
              {new Date(selectedDate).toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              })}
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-2 hover:bg-surface-100 rounded-lg transition-colors"
        >
          <X size={20} />
        </button>
      </div>

      {/* Hours Selector */}
      <div className="px-4 py-3 border-b border-surface-100 bg-surface-50">
        <button
          onClick={() => setShowHoursSelector(!showHoursSelector)}
          className="flex items-center justify-between w-full text-sm"
        >
          <span className="flex items-center gap-2 text-surface-600">
            <Clock size={16} />
            Available today: <strong className="text-primary-600">{availableHours} hours</strong>
          </span>
          {showHoursSelector ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {showHoursSelector && (
          <div className="mt-3 flex gap-2 flex-wrap">
            {[2, 4, 6, 8, 10, 12].map(h => (
              <button
                key={h}
                onClick={() => {
                  setAvailableHours(h);
                  setShowHoursSelector(false);
                }}
                className={clsx(
                  'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                  availableHours === h
                    ? 'bg-primary-500 text-white'
                    : 'bg-white border border-surface-200 hover:border-primary-300'
                )}
              >
                {h}h
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="text-center py-8">
            <MessageSquare size={48} className="mx-auto text-surface-300 mb-4" />
            <h3 className="font-medium text-surface-700 mb-2">
              How can I help with your schedule?
            </h3>
            <p className="text-sm text-surface-500 mb-6">
              Tell me what topics you want to study and how many hours you have.
              I'll create a personalized hourly plan for you.
            </p>

            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-2">
              {QUICK_ACTIONS.map(action => (
                <button
                  key={action.id}
                  onClick={() => handleQuickAction(action.prompt)}
                  className="flex items-center gap-2 p-3 bg-surface-50 hover:bg-surface-100 rounded-lg text-left transition-colors"
                >
                  <action.icon size={16} className="text-primary-500 flex-shrink-0" />
                  <span className="text-sm text-surface-700">{action.label}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message, index) => (
            <div
              key={index}
              className={clsx(
                'flex',
                message.role === 'user' ? 'justify-end' : 'justify-start'
              )}
            >
              <div
                className={clsx(
                  'max-w-[85%] rounded-2xl px-4 py-3',
                  message.role === 'user'
                    ? 'bg-primary-500 text-white'
                    : 'bg-surface-100 text-surface-900'
                )}
              >
                {message.role === 'assistant' ? (
                  <div className="prose prose-sm max-w-none">
                    <ReactMarkdown>{message.content}</ReactMarkdown>
                  </div>
                ) : (
                  <p className="text-sm">{message.content}</p>
                )}

                {/* Proposed Plan */}
                {message.proposedPlan && (
                  <div className="mt-3 pt-3 border-t border-surface-200">
                    <button
                      onClick={() => setExpandedPlan(expandedPlan === index ? null : index)}
                      className="flex items-center justify-between w-full text-sm font-medium text-surface-700 mb-2"
                    >
                      <span className="flex items-center gap-2">
                        <Calendar size={16} className="text-primary-500" />
                        Proposed Plan ({message.proposedPlan.tasks?.length || 0} tasks)
                      </span>
                      {expandedPlan === index ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>

                    {expandedPlan === index && (
                      <div className="space-y-2 mb-3">
                        {message.proposedPlan.tasks?.map((task: any, tIdx: number) => {
                          const SlotIcon = timeSlotIcons[task.timeSlot] || Clock;
                          return (
                            <div
                              key={tIdx}
                              className="bg-white rounded-lg p-3 border border-surface-200"
                            >
                              <div className="flex items-start gap-2">
                                <SlotIcon size={16} className="text-primary-500 mt-0.5" />
                                <div className="flex-1">
                                  <p className="font-medium text-sm text-surface-900">
                                    {task.title}
                                  </p>
                                  <p className="text-xs text-surface-500">
                                    {task.startTime && task.endTime
                                      ? `${task.startTime} - ${task.endTime}`
                                      : task.timeSlot} • {task.estimatedHours || task.hours}h
                                  </p>
                                  {task.subtasks?.length > 0 && (
                                    <ul className="mt-2 space-y-1">
                                      {task.subtasks.map((st: any, stIdx: number) => (
                                        <li
                                          key={stIdx}
                                          className="text-xs text-surface-600 flex items-center gap-1"
                                        >
                                          <span className="w-1 h-1 rounded-full bg-surface-400" />
                                          {st.title}
                                          {st.estimatedMinutes && (
                                            <span className="text-surface-400">
                                              ({st.estimatedMinutes}m)
                                            </span>
                                          )}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Save Button */}
                    {!message.savedPlan ? (
                      <button
                        onClick={() => savePlan(message.proposedPlan, index)}
                        disabled={isSaving}
                        className="w-full btn-primary btn-sm flex items-center justify-center gap-2"
                      >
                        {isSaving ? (
                          <>
                            <Loader2 size={16} className="animate-spin" />
                            Saving...
                          </>
                        ) : (
                          <>
                            <Save size={16} />
                            Save This Plan
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="flex items-center justify-center gap-2 text-sm text-accent-600 bg-accent-50 rounded-lg py-2">
                        <Check size={16} />
                        Plan Saved!
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-surface-100 rounded-2xl px-4 py-3">
              <div className="flex items-center gap-2 text-surface-500">
                <Loader2 size={16} className="animate-spin" />
                <span className="text-sm">Thinking...</span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-4 border-t border-surface-200 bg-white">
        {messages.length > 0 && (
          <div className="flex gap-2 mb-3 overflow-x-auto pb-2">
            {QUICK_ACTIONS.slice(0, 3).map(action => (
              <button
                key={action.id}
                onClick={() => handleQuickAction(action.prompt)}
                disabled={isLoading}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-50 hover:bg-surface-100 rounded-full text-xs text-surface-600 whitespace-nowrap transition-colors"
              >
                <action.icon size={12} />
                {action.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="e.g., I have 5 hours. Want to study Cardiology and revise Pharmacology..."
            className="flex-1 resize-none rounded-xl border border-surface-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            rows={2}
            disabled={isLoading}
          />
          <button
            onClick={() => sendMessage(input)}
            disabled={!input.trim() || isLoading}
            className={clsx(
              'p-3 rounded-xl transition-colors',
              input.trim() && !isLoading
                ? 'bg-primary-500 text-white hover:bg-primary-600'
                : 'bg-surface-100 text-surface-400'
            )}
          >
            <Send size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}
