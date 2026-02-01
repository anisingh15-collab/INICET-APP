import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

// Types
interface Topic {
  id: string;
  name: string;
  subject: string;
  system: string;
  status: 'backlog' | 'in-progress' | 'review' | 'closed';
  priority: 'critical' | 'high' | 'medium' | 'low';
  tags: string[];
  checklist: Record<string, { done: boolean }>;
  stats: {
    totalQs: number;
    accuracy: number;
    avgTimePerQ: number;
  };
}

interface Session {
  id: string;
  topicId: string;
  questionCount: number;
  correctCount: number;
  accuracy: number;
  sessionDate: string;
}

interface DashboardStats {
  todayQs: number;
  weekQs: number;
  accuracy: number;
  streak: number;
  openLoops: number;
}

interface UserPreferences {
  theme: 'light' | 'dark' | 'system';
  sidebarCollapsed: boolean;
  weekPattern: Record<string, 'build' | 'maintenance' | 'test'>;
  dailyGoal: number;
  llmProvider: 'openai' | 'anthropic' | 'gemini';
}

// Store state interface
interface AppState {
  // Topics
  topics: Topic[];
  topicsLoading: boolean;
  selectedTopicId: string | null;
  setTopics: (topics: Topic[]) => void;
  addTopic: (topic: Topic) => void;
  updateTopic: (id: string, updates: Partial<Topic>) => void;
  removeTopic: (id: string) => void;
  setSelectedTopic: (id: string | null) => void;
  setTopicsLoading: (loading: boolean) => void;

  // Sessions
  sessions: Session[];
  sessionsLoading: boolean;
  setSessions: (sessions: Session[]) => void;
  addSession: (session: Session) => void;
  setSessionsLoading: (loading: boolean) => void;

  // Dashboard stats
  dashboardStats: DashboardStats;
  setDashboardStats: (stats: Partial<DashboardStats>) => void;

  // UI state
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;

  // Global loading states
  globalLoading: boolean;
  setGlobalLoading: (loading: boolean) => void;

  // Notifications
  notifications: Array<{
    id: string;
    type: 'success' | 'error' | 'warning' | 'info';
    message: string;
    timestamp: number;
  }>;
  addNotification: (notification: Omit<AppState['notifications'][0], 'id' | 'timestamp'>) => void;
  removeNotification: (id: string) => void;
  clearNotifications: () => void;

  // User preferences (persisted)
  preferences: UserPreferences;
  setPreferences: (preferences: Partial<UserPreferences>) => void;

  // Reset store
  resetStore: () => void;
}

// Default values
const defaultDashboardStats: DashboardStats = {
  todayQs: 0,
  weekQs: 0,
  accuracy: 0,
  streak: 0,
  openLoops: 0,
};

const defaultPreferences: UserPreferences = {
  theme: 'system',
  sidebarCollapsed: false,
  weekPattern: {
    sun: 'maintenance',
    mon: 'build',
    tue: 'build',
    wed: 'maintenance',
    thu: 'build',
    fri: 'build',
    sat: 'test',
  },
  dailyGoal: 50,
  llmProvider: 'anthropic',
};

// Generate unique ID for notifications
const generateId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

// Create store with persistence for preferences
export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Topics
      topics: [],
      topicsLoading: false,
      selectedTopicId: null,
      setTopics: (topics) => set({ topics }),
      addTopic: (topic) => set((state) => ({ topics: [topic, ...state.topics] })),
      updateTopic: (id, updates) =>
        set((state) => ({
          topics: state.topics.map((t) => (t.id === id ? { ...t, ...updates } : t)),
        })),
      removeTopic: (id) =>
        set((state) => ({
          topics: state.topics.filter((t) => t.id !== id),
          selectedTopicId: state.selectedTopicId === id ? null : state.selectedTopicId,
        })),
      setSelectedTopic: (id) => set({ selectedTopicId: id }),
      setTopicsLoading: (loading) => set({ topicsLoading: loading }),

      // Sessions
      sessions: [],
      sessionsLoading: false,
      setSessions: (sessions) => set({ sessions }),
      addSession: (session) => set((state) => ({ sessions: [session, ...state.sessions] })),
      setSessionsLoading: (loading) => set({ sessionsLoading: loading }),

      // Dashboard stats
      dashboardStats: defaultDashboardStats,
      setDashboardStats: (stats) =>
        set((state) => ({
          dashboardStats: { ...state.dashboardStats, ...stats },
        })),

      // UI state
      sidebarOpen: true,
      toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
      setSidebarOpen: (open) => set({ sidebarOpen: open }),

      // Global loading
      globalLoading: false,
      setGlobalLoading: (loading) => set({ globalLoading: loading }),

      // Notifications
      notifications: [],
      addNotification: (notification) =>
        set((state) => ({
          notifications: [
            ...state.notifications,
            {
              ...notification,
              id: generateId(),
              timestamp: Date.now(),
            },
          ],
        })),
      removeNotification: (id) =>
        set((state) => ({
          notifications: state.notifications.filter((n) => n.id !== id),
        })),
      clearNotifications: () => set({ notifications: [] }),

      // User preferences
      preferences: defaultPreferences,
      setPreferences: (preferences) =>
        set((state) => ({
          preferences: { ...state.preferences, ...preferences },
        })),

      // Reset store
      resetStore: () =>
        set({
          topics: [],
          topicsLoading: false,
          selectedTopicId: null,
          sessions: [],
          sessionsLoading: false,
          dashboardStats: defaultDashboardStats,
          globalLoading: false,
          notifications: [],
        }),
    }),
    {
      name: 'inicet-app-storage',
      storage: createJSONStorage(() => localStorage),
      // Only persist preferences and sidebar state
      partialize: (state) => ({
        preferences: state.preferences,
        sidebarOpen: state.sidebarOpen,
      }),
    }
  )
);

// Selectors for common derived state
export const selectInProgressTopics = (state: AppState) =>
  state.topics.filter((t) => t.status === 'in-progress');

export const selectReviewTopics = (state: AppState) =>
  state.topics.filter((t) => t.status === 'review');

export const selectTopicById = (state: AppState, id: string) =>
  state.topics.find((t) => t.id === id);

export const selectTotalQuestions = (state: AppState) =>
  state.sessions.reduce((sum, s) => sum + (s.questionCount || 0), 0);

export const selectOverallAccuracy = (state: AppState) => {
  const totalQs = state.sessions.reduce((sum, s) => sum + (s.questionCount || 0), 0);
  const totalCorrect = state.sessions.reduce((sum, s) => sum + (s.correctCount || 0), 0);
  return totalQs > 0 ? Math.round((totalCorrect / totalQs) * 100) : 0;
};

export default useAppStore;
