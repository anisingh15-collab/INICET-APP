'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import { useDebounce } from '@/lib/hooks/useDebounce';
import Sidebar from '@/components/layout/Sidebar';
import apiClient from '@/lib/api';
import {
  Plus,
  Search,
  Filter,
  BookOpen,
  ChevronRight,
  X,
  SlidersHorizontal,
  LayoutGrid,
  List,
  AlertCircle,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { cn, getStatusColor, getPriorityColor } from '@/lib/utils';

// Types
interface Topic {
  id: string;
  name: string;
  subject: string;
  system: string;
  status: 'backlog' | 'in-progress' | 'review' | 'closed';
  priority: 'critical' | 'high' | 'medium' | 'low';
  tags: string[];
  stats: {
    totalQs: number;
    accuracy: number;
  };
  checklist: Record<string, { done: boolean }>;
}

interface TopicsStats {
  total: number;
  closed: number;
  inProgress: number;
  openLoops: number;
}

type ViewMode = 'grid' | 'list';
type SortField = 'name' | 'status' | 'priority' | 'updatedAt';
type SortDirection = 'asc' | 'desc';

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'backlog', label: 'Backlog' },
  { value: 'in-progress', label: 'In Progress' },
  { value: 'review', label: 'Review' },
  { value: 'closed', label: 'Closed' },
];

const PRIORITY_OPTIONS = [
  { value: '', label: 'All Priorities' },
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

const SORT_OPTIONS = [
  { value: 'name', label: 'Name' },
  { value: 'status', label: 'Status' },
  { value: 'priority', label: 'Priority' },
  { value: 'updatedAt', label: 'Last Updated' },
];

// Skeleton components
function TopicCardSkeleton() {
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1">
          <div className="skeleton h-5 w-3/4 mb-2" />
          <div className="skeleton h-4 w-1/2" />
        </div>
      </div>
      <div className="flex items-center gap-2 mb-3">
        <div className="skeleton h-5 w-16 rounded-full" />
        <div className="skeleton h-4 w-12" />
      </div>
      <div className="skeleton h-2 w-full rounded-full" />
    </div>
  );
}

function TopicListItemSkeleton() {
  return (
    <div className="flex items-center gap-4 p-4 border-b border-surface-100">
      <div className="flex-1">
        <div className="skeleton h-5 w-1/2 mb-1" />
        <div className="skeleton h-4 w-1/4" />
      </div>
      <div className="skeleton h-5 w-20 rounded-full" />
      <div className="skeleton h-4 w-16" />
    </div>
  );
}

// Topic Card Component
function TopicCard({ topic, onDelete }: { topic: Topic; onDelete: (topic: Topic) => void }) {
  const completedCount = Object.values(topic.checklist || {}).filter((item) => item.done).length;
  const progress = (completedCount / 7) * 100;

  return (
    <div className="card-hover p-4 group relative">
      <button
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onDelete(topic);
        }}
        className="absolute top-2 right-2 p-1.5 rounded-md text-surface-400 hover:text-danger-600 hover:bg-danger-50 opacity-0 group-hover:opacity-100 transition-all z-10"
        title="Delete topic"
      >
        <Trash2 size={14} />
      </button>
      <Link href={`/topics/${topic.id}`} className="block">
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-surface-900 truncate group-hover:text-primary-600 transition-colors">
              {topic.name}
            </h3>
            <p className="text-sm text-surface-500 mt-0.5">
              {topic.subject} · {topic.system}
            </p>
          </div>
          <ChevronRight
            size={18}
            className="text-surface-300 group-hover:text-primary-600 transition-colors flex-shrink-0 ml-2"
          />
        </div>

        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <span className={cn('badge', getStatusColor(topic.status))}>
            {topic.status.replace('-', ' ')}
          </span>
          <span className={cn('text-xs font-medium', getPriorityColor(topic.priority))}>
            {topic.priority}
          </span>
          {topic.tags?.slice(0, 2).map((tag) => (
            <span key={tag} className="badge-neutral text-xs">
              {tag}
            </span>
          ))}
        </div>

        <div className="progress-bar mb-2">
          <div
            className="progress-bar-fill bg-accent-500"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="flex justify-between text-xs text-surface-500">
          <span>{completedCount}/7 checklist</span>
          <span>
            {topic.stats?.totalQs || 0} Qs · {topic.stats?.accuracy || 0}% acc
          </span>
        </div>
      </Link>
    </div>
  );
}

// Topic List Item Component
function TopicListItem({ topic, onDelete }: { topic: Topic; onDelete: (topic: Topic) => void }) {
  const completedCount = Object.values(topic.checklist || {}).filter((item) => item.done).length;

  return (
    <div className="flex items-center gap-4 p-4 hover:bg-surface-50 transition-colors group">
      <Link
        href={`/topics/${topic.id}`}
        className="flex-1 min-w-0"
      >
        <h3 className="font-medium text-surface-900 truncate group-hover:text-primary-600 transition-colors">
          {topic.name}
        </h3>
        <p className="text-sm text-surface-500">
          {topic.subject} · {topic.system}
        </p>
      </Link>
      <span className={cn('badge', getStatusColor(topic.status))}>
        {topic.status.replace('-', ' ')}
      </span>
      <span className={cn('text-sm font-medium hidden sm:block', getPriorityColor(topic.priority))}>
        {topic.priority}
      </span>
      <div className="hidden md:flex items-center gap-2 text-sm text-surface-500">
        <span>{completedCount}/7</span>
        <span>·</span>
        <span>{topic.stats?.accuracy || 0}%</span>
      </div>
      <button
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onDelete(topic);
        }}
        className="p-1.5 rounded-md text-surface-400 hover:text-danger-600 hover:bg-danger-50 opacity-0 group-hover:opacity-100 transition-all"
        title="Delete topic"
      >
        <Trash2 size={14} />
      </button>
      <Link href={`/topics/${topic.id}`}>
        <ChevronRight size={18} className="text-surface-300" />
      </Link>
    </div>
  );
}

// Filter Bar Component
function FilterBar({
  searchQuery,
  setSearchQuery,
  filterStatus,
  setFilterStatus,
  filterPriority,
  setFilterPriority,
  sortField,
  setSortField,
  sortDirection,
  setSortDirection,
  viewMode,
  setViewMode,
  activeFiltersCount,
  onClearFilters,
}: {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  filterStatus: string;
  setFilterStatus: (status: string) => void;
  filterPriority: string;
  setFilterPriority: (priority: string) => void;
  sortField: SortField;
  setSortField: (field: SortField) => void;
  sortDirection: SortDirection;
  setSortDirection: (direction: SortDirection) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  activeFiltersCount: number;
  onClearFilters: () => void;
}) {
  const [showFilters, setShowFilters] = useState(false);

  return (
    <div className="space-y-4">
      {/* Search and View Toggle */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1 max-w-md">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-400"
          />
          <input
            type="text"
            placeholder="Search topics..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input pl-10"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-surface-400 hover:text-surface-600"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={cn(
              'btn-secondary btn-md relative',
              showFilters && 'bg-primary-50 border-primary-200'
            )}
          >
            <SlidersHorizontal size={18} />
            <span className="hidden sm:inline">Filters</span>
            {activeFiltersCount > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-primary-600 text-white text-xs rounded-full flex items-center justify-center">
                {activeFiltersCount}
              </span>
            )}
          </button>

          <div className="hidden sm:flex items-center border border-surface-200 rounded-lg">
            <button
              onClick={() => setViewMode('grid')}
              className={cn(
                'p-2 transition-colors',
                viewMode === 'grid'
                  ? 'bg-primary-50 text-primary-600'
                  : 'text-surface-500 hover:text-surface-700'
              )}
              title="Grid view"
            >
              <LayoutGrid size={18} />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={cn(
                'p-2 transition-colors',
                viewMode === 'list'
                  ? 'bg-primary-50 text-primary-600'
                  : 'text-surface-500 hover:text-surface-700'
              )}
              title="List view"
            >
              <List size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* Filter Panel */}
      {showFilters && (
        <div className="card p-4 animate-fade-in">
          <div className="flex flex-wrap gap-4">
            <div className="min-w-[140px]">
              <label className="label">Status</label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="select"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[140px]">
              <label className="label">Priority</label>
              <select
                value={filterPriority}
                onChange={(e) => setFilterPriority(e.target.value)}
                className="select"
              >
                {PRIORITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[140px]">
              <label className="label">Sort by</label>
              <select
                value={sortField}
                onChange={(e) => setSortField(e.target.value as SortField)}
                className="select"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[100px]">
              <label className="label">Order</label>
              <select
                value={sortDirection}
                onChange={(e) => setSortDirection(e.target.value as SortDirection)}
                className="select"
              >
                <option value="asc">Ascending</option>
                <option value="desc">Descending</option>
              </select>
            </div>

            {activeFiltersCount > 0 && (
              <div className="flex items-end">
                <button onClick={onClearFilters} className="btn-ghost btn-sm text-danger-600">
                  Clear filters
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function TopicsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [topics, setTopics] = useState<Topic[]>([]);
  const [stats, setStats] = useState<TopicsStats>({ total: 0, closed: 0, inProgress: 0, openLoops: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState(searchParams.get('status') || '');
  const [filterPriority, setFilterPriority] = useState('');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  // Debounce search
  const debouncedSearch = useDebounce(searchQuery, 300);

  // Redirect if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [user, authLoading, router]);

  // Fetch topics
  useEffect(() => {
    if (user) {
      loadTopics();
    }
  }, [user]);

  async function loadTopics() {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiClient.getTopics();
      if (res.success && res.data) {
        setTopics(res.data.topics || []);
        setStats(res.data.stats || { total: 0, closed: 0, inProgress: 0, openLoops: 0 });
      }
    } catch (err) {
      setError('Failed to load topics');
      toast.error('Failed to load topics');
    } finally {
      setIsLoading(false);
    }
  }

  // Filter and sort topics
  const filteredTopics = useMemo(() => {
    let result = [...topics];

    // Search filter
    if (debouncedSearch) {
      const query = debouncedSearch.toLowerCase();
      result = result.filter(
        (topic) =>
          topic.name.toLowerCase().includes(query) ||
          topic.subject.toLowerCase().includes(query) ||
          topic.system.toLowerCase().includes(query) ||
          topic.tags?.some((tag) => tag.toLowerCase().includes(query))
      );
    }

    // Status filter
    if (filterStatus) {
      result = result.filter((topic) => topic.status === filterStatus);
    }

    // Priority filter
    if (filterPriority) {
      result = result.filter((topic) => topic.priority === filterPriority);
    }

    // Sort
    const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    const statusOrder = { 'in-progress': 0, review: 1, backlog: 2, closed: 3 };

    result.sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case 'name':
          comparison = a.name.localeCompare(b.name);
          break;
        case 'status':
          comparison = (statusOrder[a.status] || 0) - (statusOrder[b.status] || 0);
          break;
        case 'priority':
          comparison = (priorityOrder[a.priority] || 0) - (priorityOrder[b.priority] || 0);
          break;
        default:
          comparison = a.name.localeCompare(b.name);
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });

    return result;
  }, [topics, debouncedSearch, filterStatus, filterPriority, sortField, sortDirection]);

  // Count active filters
  const activeFiltersCount = [filterStatus, filterPriority].filter(Boolean).length;

  // Clear all filters
  const clearFilters = useCallback(() => {
    setFilterStatus('');
    setFilterPriority('');
    setSearchQuery('');
  }, []);

  // Delete topic
  async function handleDeleteTopic(topic: Topic) {
    if (!confirm(`Delete "${topic.name}"? This will also delete all associated QBank sessions and Anki exports. This cannot be undone.`)) {
      return;
    }

    try {
      const res = await apiClient.deleteTopic(topic.id);
      if (res.success) {
        toast.success('Topic deleted');
        loadTopics();
      } else {
        toast.error('Failed to delete topic');
      }
    } catch (error) {
      toast.error('Failed to delete topic');
    }
  }

  // Loading state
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
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-bold text-surface-900">Topics</h1>
              <p className="text-surface-500 mt-1">
                {stats.total} topics · {stats.closed} closed · {stats.openLoops} open loops
              </p>
            </div>
            <Link href="/topics/new" className="btn-primary btn-md">
              <Plus size={18} />
              New Topic
            </Link>
          </div>

          {/* Filters */}
          <div className="mb-6">
            <FilterBar
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              filterStatus={filterStatus}
              setFilterStatus={setFilterStatus}
              filterPriority={filterPriority}
              setFilterPriority={setFilterPriority}
              sortField={sortField}
              setSortField={setSortField}
              sortDirection={sortDirection}
              setSortDirection={setSortDirection}
              viewMode={viewMode}
              setViewMode={setViewMode}
              activeFiltersCount={activeFiltersCount}
              onClearFilters={clearFilters}
            />
          </div>

          {/* Error state */}
          {error && (
            <div className="alert-error mb-6">
              <AlertCircle size={20} />
              <span>{error}</span>
              <button onClick={loadTopics} className="btn-ghost btn-sm ml-auto">
                Retry
              </button>
            </div>
          )}

          {/* Content */}
          {isLoading ? (
            viewMode === 'grid' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <TopicCardSkeleton key={i} />
                ))}
              </div>
            ) : (
              <div className="card divide-y divide-surface-100">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <TopicListItemSkeleton key={i} />
                ))}
              </div>
            )
          ) : filteredTopics.length === 0 ? (
            <div className="empty-state py-16">
              <BookOpen className="empty-state-icon" />
              <h3 className="empty-state-title">
                {topics.length === 0 ? 'No topics yet' : 'No matching topics'}
              </h3>
              <p className="empty-state-description">
                {topics.length === 0
                  ? 'Create your first topic to start tracking your study progress.'
                  : 'Try adjusting your filters or search query.'}
              </p>
              {topics.length === 0 ? (
                <Link href="/topics/new" className="btn-primary btn-md mt-4">
                  <Plus size={18} />
                  Create your first topic
                </Link>
              ) : (
                <button onClick={clearFilters} className="btn-secondary btn-md mt-4">
                  Clear filters
                </button>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTopics.map((topic) => (
                <TopicCard key={topic.id} topic={topic} onDelete={handleDeleteTopic} />
              ))}
            </div>
          ) : (
            <div className="card divide-y divide-surface-100 overflow-hidden">
              {filteredTopics.map((topic) => (
                <TopicListItem key={topic.id} topic={topic} onDelete={handleDeleteTopic} />
              ))}
            </div>
          )}

          {/* Results count */}
          {!isLoading && filteredTopics.length > 0 && (
            <p className="text-sm text-surface-500 mt-4 text-center">
              Showing {filteredTopics.length} of {topics.length} topics
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
