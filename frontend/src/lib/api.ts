import type {
  Topic,
  CreateTopicInput,
  UpdateTopicInput,
  ChecklistUpdateInput,
  QBankSession,
  CreateSessionInput,
  AnkiExport,
  GenerateAnkiInput,
  AnkiValidationResult,
  ChatSession,
  SendMessageInput,
  Test,
  CreateTestInput,
  DashboardAnalytics,
  ApiResponse,
} from '@inicet/shared/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

// API Error class for better error handling
export class ApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

// Token management
let authToken: string | null = null;
let tokenGetter: (() => Promise<string>) | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function setTokenGetter(getter: () => Promise<string>) {
  tokenGetter = getter;
}

export async function getAuthToken(): Promise<string | null> {
  if (tokenGetter) {
    try {
      const token = await tokenGetter();
      console.log('[API] Got token from getter:', token ? `${token.substring(0, 20)}...` : 'empty');
      return token;
    } catch (err) {
      console.error('[API] Token getter error:', err);
      return authToken;
    }
  }
  console.log('[API] No token getter, using static token:', authToken ? 'present' : 'null');
  return authToken;
}

// Core API function with proper typing and error handling
async function api<T>(endpoint: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
  const { method = 'GET', body, headers = {}, signal } = options;

  // Get fresh token for each request
  const token = await getAuthToken();

  // Build headers - only add Authorization if we have a valid token
  const requestHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...headers,
  };

  // Only add token if it exists and is not empty
  if (token && token.length > 0) {
    requestHeaders['Authorization'] = `Bearer ${token}`;
  }

  const config: RequestInit = {
    method,
    headers: requestHeaders,
    signal,
  };

  if (body && method !== 'GET') {
    config.body = JSON.stringify(body);
  }

  try {
    console.log(`[API] Fetching ${method} ${API_URL}${endpoint}`);
    const response = await fetch(`${API_URL}${endpoint}`, config);
    const data = await response.json();
    console.log(`[API] Response from ${endpoint}:`, response.status, data.success ? 'success' : data.error);

    if (!response.ok) {
      throw new ApiError(
        data.error || `Request failed with status ${response.status}`,
        response.status,
        data.details
      );
    }

    return data as ApiResponse<T>;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof Error) {
      if (error.name === 'AbortError') {
        throw new ApiError('Request was cancelled', 0);
      }
      throw new ApiError(error.message, 0);
    }
    throw new ApiError('An unexpected error occurred', 0);
  }
}

// Helper to handle API responses and return data or throw
async function apiWithData<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const response = await api<T>(endpoint, options);
  if (!response.success) {
    throw new ApiError(response.error || 'Request failed', 0);
  }
  return response.data as T;
}

// Topics API
interface TopicsListResponse {
  topics: Topic[];
  stats: {
    total: number;
    closed: number;
    inProgress: number;
    openLoops: number;
  };
}

// Sessions API
interface SessionsListResponse {
  sessions: QBankSession[];
  stats: {
    totalQs: number;
    totalCorrect: number;
    avgAccuracy: number;
  };
}

// Anki Generation Response
interface AnkiGenerateResponse {
  preview: Array<{ front: string; back: string; extra: string; tags: string }>;
  validationResult: AnkiValidationResult;
  export: {
    id: string;
    csvContent: string;
  } | null;
}

export const apiClient = {
  // Topics
  getTopics: () => api<TopicsListResponse>('/api/topics'),
  getTopic: (id: string) => api<Topic>(`/api/topics/${encodeURIComponent(id)}`),
  createTopic: (data: CreateTopicInput) =>
    api<Topic>('/api/topics', { method: 'POST', body: data }),
  updateTopic: (id: string, data: UpdateTopicInput) =>
    api<Topic>(`/api/topics/${encodeURIComponent(id)}`, { method: 'PATCH', body: data }),
  deleteTopic: (id: string) =>
    api<void>(`/api/topics/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  updateChecklist: (topicId: string, data: ChecklistUpdateInput) =>
    api<{ closureStatus: Record<string, boolean>; canClose: boolean }>(
      `/api/topics/${encodeURIComponent(topicId)}/checklist`,
      { method: 'PATCH', body: data }
    ),

  // QBank Sessions
  getQBankSessions: (params?: { topicId?: string; limit?: number }) => {
    const searchParams = new URLSearchParams();
    if (params?.topicId) searchParams.set('topicId', params.topicId);
    if (params?.limit) searchParams.set('limit', params.limit.toString());
    const queryString = searchParams.toString();
    return api<SessionsListResponse>(`/api/qbank${queryString ? `?${queryString}` : ''}`);
  },
  getSessions: (params?: { topicId?: string }) => {
    const searchParams = new URLSearchParams();
    if (params?.topicId) searchParams.set('topicId', params.topicId);
    const queryString = searchParams.toString();
    return api<SessionsListResponse>(`/api/qbank${queryString ? `?${queryString}` : ''}`);
  },
  createSession: (data: CreateSessionInput) =>
    api<QBankSession>('/api/qbank', { method: 'POST', body: data }),

  // Anki
  getAnkiExports: (topicId?: string) => {
    const queryString = topicId ? `?topicId=${encodeURIComponent(topicId)}` : '';
    return api<AnkiExport[]>(`/api/anki/exports${queryString}`);
  },
  getAnkiExport: (exportId: string) =>
    api<AnkiExport & { csvContent: string }>(`/api/anki/exports/${encodeURIComponent(exportId)}`),
  generateAnki: (data: GenerateAnkiInput) =>
    api<AnkiGenerateResponse>('/api/anki/generate', { method: 'POST', body: data }),
  validateAnki: (csvContent: string) =>
    api<AnkiValidationResult>('/api/anki/validate', { method: 'POST', body: { csvContent } }),
  refineAnki: (data: {
    currentCards: string;
    userRequest: string;
    topic?: string;
    subject?: string;
    system?: string;
  }) =>
    api<{ response: string; tokenCount: number }>('/api/anki/refine', { method: 'POST', body: data }),

  // Tests
  getTests: () => api<Test[]>('/api/tests'),
  getTest: (id: string) => api<Test>(`/api/tests/${encodeURIComponent(id)}`),
  createTest: (data: CreateTestInput) =>
    api<Test>('/api/tests', { method: 'POST', body: data }),
  updatePatchTask: (id: string, data: { taskIndex: number; status: 'pending' | 'done' }) =>
    api<Test>(`/api/tests/${encodeURIComponent(id)}/patch-tasks`, { method: 'PATCH', body: data }),
  generatePatchTasks: (id: string) =>
    api<{ patchTasks: Array<{ topic: string; action: string; status: string }>; message: string }>(
      `/api/tests/${encodeURIComponent(id)}/generate-patches`,
      { method: 'POST' }
    ),
  deleteTest: (id: string) => api<void>(`/api/tests/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Chat
  getChatSessions: () => api<Array<{ id: string; title: string }>>('/api/chat/sessions'),
  getChatSession: (id: string) => api<ChatSession>(`/api/chat/sessions/${encodeURIComponent(id)}`),
  createChatSession: (data: { title?: string; linkedTopicId?: string }) =>
    api<ChatSession>('/api/chat/sessions', { method: 'POST', body: data }),
  sendMessage: (sessionId: string, data: SendMessageInput) =>
    api<{ message: { role: 'assistant'; content: string } }>(
      `/api/chat/sessions/${encodeURIComponent(sessionId)}/message`,
      { method: 'POST', body: data }
    ),

  // Analytics
  getDashboard: () => api<DashboardAnalytics>('/api/analytics/dashboard'),

  // Micro-CRN
  getMicroCrns: (topicId?: string) => {
    const queryString = topicId ? `?topicId=${encodeURIComponent(topicId)}` : '';
    return api<unknown[]>(`/api/micro-crn${queryString}`);
  },
  generateMicroCrn: (data: { topicId: string; sourceType: string; sourceContent?: string }) =>
    api<unknown>('/api/micro-crn/generate', { method: 'POST', body: data }),

  // E1P (Emergency One-Pager)
  getE1ps: () => api<unknown[]>('/api/e1p'),
  generateE1p: (data: { system: string; topicIds: string[] }) =>
    api<unknown>('/api/e1p/generate', { method: 'POST', body: data }),

  // AnkiConnect Integration
  ankiConnect: {
    getStatus: () => api<{
      connected: boolean;
      version: number | null;
      error?: string;
    }>('/api/anki-connect/status'),

    getDecks: () => api<{
      decks: string[];
      deckStats: Record<string, { new: number; learning: number; due: number; total: number }>;
    }>('/api/anki-connect/decks'),

    pushToAnki: (data: { exportId: string; deckName: string }) =>
      api<{
        success: number;
        failed: number;
        duplicates: number;
        noteIds: number[];
        deckName: string;
      }>('/api/anki-connect/push', { method: 'POST', body: data }),

    syncWithAnkiWeb: () => api<{ message: string }>('/api/anki-connect/sync', { method: 'POST' }),

    browseInAnki: (query: string) =>
      api<{ cardCount: number }>('/api/anki-connect/browse', { method: 'POST', body: { query } }),

    startReview: (deckName: string) =>
      api<{ started: boolean }>('/api/anki-connect/review', { method: 'POST', body: { deckName } }),
  },

  // Schedule
  schedule: {
    getActive: () => api<any>('/api/schedule'),
    getAll: () => api<any[]>('/api/schedule/all'),
    get: (id: string) => api<any>(`/api/schedule/${encodeURIComponent(id)}`),
    create: (data: {
      name: string;
      examDate: string;
      examName: string;
      startDate?: string;
      dailyTargetHours?: number;
      weekPattern?: any;
      revisionIntervals?: number[];
      deprioritizedSubjects?: string[];
      prioritizedSubjects?: string[];
    }) => api<any>('/api/schedule', { method: 'POST', body: data }),

    import: (data: {
      rawScheduleText: string;
      examDate: string;
      examName: string;
      startDate?: string;
    }) => api<{ schedule: any; parsed: any; tokenCount: number }>('/api/schedule/import', { method: 'POST', body: data }),

    extend: (id: string, data: { newExamDate: string; additionalInstructions?: string }) =>
      api<{ extendedPhases: any[]; recommendations: string[]; tokenCount: number }>(
        `/api/schedule/${encodeURIComponent(id)}/extend`,
        { method: 'POST', body: data }
      ),

    delete: (id: string) => api<void>(`/api/schedule/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    getStats: () => api<{
      totalDays: number;
      daysCompleted: number;
      daysRemaining: number;
      blocksCompleted: number;
      totalBlocks: number;
      overallProgress: number;
      blockProgress: number;
      averageHoursPerDay: number;
      onTrack: boolean;
      behindByDays?: number;
      examDate: string;
      examName: string;
    }>('/api/schedule/stats'),

    // Daily plans
    getDailyPlan: (date: string) => api<any>(`/api/schedule/daily/${date}`),
    updateTask: (date: string, data: { taskId: string; status?: string; actualHours?: number; notes?: string }) =>
      api<{ task: any; completionPercentage: number; actualHours: number }>(
        `/api/schedule/daily/${date}/task`,
        { method: 'PATCH', body: data }
      ),
    updateSubtask: (date: string, data: { taskId: string; subtaskId: string; done: boolean }) =>
      api<{ task: any; completionPercentage: number }>(
        `/api/schedule/daily/${date}/subtask`,
        { method: 'PATCH', body: data }
      ),
    getDailyBriefing: (date: string) =>
      api<{ briefing: any; tokenCount: number }>(`/api/schedule/daily/${date}/briefing`, { method: 'POST' }),
    endDay: (date: string) =>
      api<{
        summary: {
          date: string;
          totalTasks: number;
          completedCount: number;
          incompleteCount: number;
          completionRate: number;
          actualHours: number;
          productivityScore: number;
          achievements: string[];
        };
        rescheduled: {
          date: string | null;
          tasks: Array<{ id: string; title: string }>;
          count: number;
        };
      }>(`/api/schedule/daily/${date}/end-day`, { method: 'POST' }),
    getWeeklySummary: () =>
      api<{
        period: { start: string; end: string };
        stats: {
          totalHours: number;
          avgHoursPerDay: number;
          totalTasks: number;
          completedTasks: number;
          avgCompletionRate: number;
        };
        bestDay: { date: string; completionRate: number; hours: number } | null;
        worstDay: { date: string; completionRate: number; hours: number } | null;
        subjectBreakdown: Array<{ subject: string; hours: number }>;
        dailyBreakdown: Array<{ date: string; completionRate: number; hours: number; tasksCompleted: number }>;
      }>('/api/schedule/weekly-summary'),
  },

  // Schedule Chat API
  scheduleChat: {
    sendMessage: (data: {
      content: string;
      date?: string;
      availableHours?: number;
      sessionId?: string;
    }) =>
      api<{
        sessionId: string;
        message: string;
        proposedPlan?: any;
        context: {
          daysRemaining: number;
          dueRevisions: number;
          todayHasplan: boolean;
        };
      }>('/api/schedule-chat/message', { method: 'POST', body: data }),

    savePlan: (data: { date: string; plan: any; userPrompt?: string }) =>
      api<{ date: string; plan: any }>('/api/schedule-chat/save-plan', { method: 'POST', body: data }),

    getContext: (date?: string) =>
      api<any>(`/api/schedule-chat/context${date ? `?date=${date}` : ''}`),

    getSessions: () =>
      api<Array<{
        id: string;
        title: string;
        focusDate: string;
        messageCount: number;
        updatedAt: string;
      }>>('/api/schedule-chat/sessions'),

    getSession: (id: string) =>
      api<any>(`/api/schedule-chat/sessions/${encodeURIComponent(id)}`),

    deleteSession: (id: string) =>
      api<void>(`/api/schedule-chat/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
};

export default apiClient;
