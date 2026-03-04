'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import Sidebar from '@/components/layout/Sidebar';
import apiClient from '@/lib/api';
import {
  Send,
  CreditCard,
  Sparkles,
  FileText,
  Lightbulb,
  Plus,
  MessageSquare,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import toast from 'react-hot-toast';
import clsx from 'clsx';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string | Date;
  action?: string;
}

interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
}

const quickActions = [
  { key: 'generate-anki', label: 'Anki Cards', icon: CreditCard },
  { key: 'generate-micro-crn', label: 'Micro-CRN', icon: Sparkles },
  { key: 'generate-mnemonic', label: 'Mnemonic', icon: Lightbulb },
  { key: 'generate-e1p', label: 'E1P', icon: FileText },
];

export default function ChatPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedTopicId = searchParams.get('topicId');

  const [sessions, setSessions] = useState<Array<{ id: string; title: string }>>([]);
  const [currentSession, setCurrentSession] = useState<ChatSession | null>(null);
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user) {
      loadSessions();
    }
  }, [user]);

  useEffect(() => {
    scrollToBottom();
  }, [currentSession?.messages]);

  function scrollToBottom() {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }

  async function loadSessions() {
    setIsLoading(true);
    try {
      const res = await apiClient.getChatSessions();
      if (res.success && res.data) {
        setSessions(res.data);
        if (res.data.length > 0 && !currentSession) {
          loadSession(res.data[0].id);
        }
      }
    } catch (error) {
      console.error('Failed to load sessions:', error);
    } finally {
      setIsLoading(false);
    }
  }

  async function loadSession(sessionId: string) {
    try {
      const res = await apiClient.getChatSession(sessionId);
      if (res.success && res.data) {
        setCurrentSession(res.data);
      }
    } catch (error) {
      toast.error('Failed to load chat session');
    }
  }

  async function createNewSession() {
    try {
      const res = await apiClient.createChatSession({
        linkedTopicId: preselectedTopicId || undefined,
      });
      if (res.success && res.data) {
        setCurrentSession(res.data);
        setSessions([{ id: res.data.id, title: res.data.title }, ...sessions]);
      }
    } catch (error) {
      toast.error('Failed to create chat session');
    }
  }

  async function sendMessage(action?: string) {
    if (!message.trim() && !action) return;
    if (!currentSession) {
      await createNewSession();
      return;
    }

    setIsSending(true);

    try {
      const res = await apiClient.sendMessage(currentSession.id, {
        content: message || `Generate ${action?.replace('generate-', '')}`,
        action: action as any,
        context: preselectedTopicId ? { topicId: preselectedTopicId } : undefined,
      });

      if (res.success && res.data) {
        // Reload session to get updated messages
        loadSession(currentSession.id);
        setMessage('');
      } else {
        toast.error(res.error || 'Failed to send message');
      }
    } catch (error) {
      toast.error('Failed to send message');
    } finally {
      setIsSending(false);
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

      <div className="flex-1 flex">
        {/* Sessions Sidebar */}
        <div className="w-64 border-r border-surface-200 bg-white hidden lg:flex flex-col">
          <div className="p-4 border-b border-surface-200">
            <button
              onClick={createNewSession}
              className="btn-primary btn-md w-full flex items-center justify-center gap-2"
            >
              <Plus size={18} />
              New Chat
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {sessions.map((session) => (
              <button
                key={session.id}
                onClick={() => loadSession(session.id)}
                className={clsx(
                  'w-full text-left px-3 py-2 rounded-lg mb-1 transition-colors',
                  currentSession?.id === session.id
                    ? 'bg-primary-50 text-primary-700'
                    : 'hover:bg-surface-100 text-surface-700'
                )}
              >
                <div className="flex items-center gap-2">
                  <MessageSquare size={16} />
                  <span className="truncate text-sm">{session.title}</span>
                </div>
              </button>
            ))}

            {sessions.length === 0 && !isLoading && (
              <p className="text-center text-surface-500 text-sm py-4">
                No conversations yet
              </p>
            )}
          </div>
        </div>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-6">
            {!currentSession || currentSession.messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 rounded-2xl bg-primary-100 flex items-center justify-center mb-4">
                  <MessageSquare className="text-primary-600" size={32} />
                </div>
                <h2 className="text-xl font-semibold text-surface-900 mb-2">
                  AI Study Assistant
                </h2>
                <p className="text-surface-500 max-w-md mb-6">
                  I can help you analyze mistakes, generate Anki cards, create mnemonics,
                  and build high-yield review materials.
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                  {quickActions.map((action) => (
                    <button
                      key={action.key}
                      onClick={() => sendMessage(action.key)}
                      className="btn-secondary btn-md inline-flex items-center gap-2"
                    >
                      <action.icon size={16} />
                      {action.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="max-w-3xl mx-auto space-y-4">
                {currentSession.messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={clsx(
                      'flex',
                      msg.role === 'user' ? 'justify-end' : 'justify-start'
                    )}
                  >
                    <div
                      className={clsx(
                        'max-w-[80%] rounded-2xl px-4 py-3',
                        msg.role === 'user'
                          ? 'bg-primary-600 text-white'
                          : 'bg-white border border-surface-200'
                      )}
                    >
                      {msg.role === 'assistant' ? (
                        <div className="markdown-content prose prose-sm max-w-none">
                          <ReactMarkdown>{msg.content}</ReactMarkdown>
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Input Area */}
          <div className="border-t border-surface-200 bg-white p-4">
            <div className="max-w-3xl mx-auto">
              {/* Quick Actions */}
              <div className="flex gap-2 mb-3 overflow-x-auto pb-2">
                {quickActions.map((action) => (
                  <button
                    key={action.key}
                    onClick={() => sendMessage(action.key)}
                    disabled={isSending}
                    className="btn-ghost btn-sm inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <action.icon size={14} />
                    {action.label}
                  </button>
                ))}
              </div>

              {/* Input */}
              <div className="flex gap-3">
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="Type your message... (paste wrong questions, ask for explanations)"
                  className="textarea flex-1 min-h-[52px] max-h-32 resize-none"
                  rows={1}
                />
                <button
                  onClick={() => sendMessage()}
                  disabled={isSending || !message.trim()}
                  className="btn-primary h-[52px] w-[52px] flex items-center justify-center"
                >
                  {isSending ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Send size={20} />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
