import React from 'react';
import { ArrowUpDown, Filter, RotateCcw, Search } from 'lucide-react';
import { useTasks } from '../context/TaskContext';
import type { Priority, SortField, TaskFilterState } from '../types';
import { DEFAULT_FILTER_STATE } from '../utils/taskUtils';

interface TaskFiltersBarProps {
  filters: TaskFilterState;
  onChange: (next: TaskFilterState) => void;
  hideStatusFilter?: boolean;
  hideCategoryFilter?: boolean;
}

export const TaskFiltersBar: React.FC<TaskFiltersBarProps> = ({
  filters,
  onChange,
  hideStatusFilter = false,
  hideCategoryFilter = false,
}) => {
  const { categories, tags } = useTasks();

  const hasActiveFilters =
    filters.search !== '' ||
    filters.categoryId !== 'all' ||
    filters.priority !== 'all' ||
    filters.status !== 'all' ||
    filters.dueDateFilter !== 'all' ||
    filters.overdueOnly ||
    filters.tagId !== 'all' ||
    filters.sortBy !== 'manual';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col lg:flex-row gap-3">
        {/* Search */}
        <div className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            placeholder="Search by title, description, or #tag..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100"
          />
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 mr-0.5">
            <Filter className="h-3.5 w-3.5" />
          </div>

          {!hideCategoryFilter && (
            <select
              aria-label="Filter by category"
              value={filters.categoryId}
              onChange={(e) => onChange({ ...filters, categoryId: e.target.value })}
              className="rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">All Categories</option>
              <option value="uncategorized">Uncategorized</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by priority"
            value={filters.priority}
            onChange={(e) => onChange({ ...filters, priority: e.target.value as Priority | 'all' })}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          {!hideStatusFilter && (
            <select
              aria-label="Filter by status"
              value={filters.status}
              onChange={(e) =>
                onChange({ ...filters, status: e.target.value as TaskFilterState['status'] })
              }
              className="rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending (Active)</option>
              <option value="not_started">Not Started</option>
              <option value="in_progress">In Progress</option>
              <option value="on_hold">On Hold</option>
              <option value="completed">Completed</option>
            </select>
          )}

          <select
            aria-label="Filter by due date"
            value={filters.dueDateFilter}
            onChange={(e) =>
              onChange({ ...filters, dueDateFilter: e.target.value as TaskFilterState['dueDateFilter'] })
            }
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="all">Any Due Date</option>
            <option value="today">Due Today</option>
            <option value="tomorrow">Due Tomorrow</option>
            <option value="this_week">Due This Week</option>
            <option value="no_date">No Due Date</option>
          </select>

          {tags.length > 0 && (
            <select
              aria-label="Filter by tag"
              value={filters.tagId}
              onChange={(e) => onChange({ ...filters, tagId: e.target.value })}
              className="rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">All Tags</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>
                  #{t.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => onChange({ ...filters, overdueOnly: !filters.overdueOnly })}
            className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
              filters.overdueOnly
                ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            Overdue Only
          </button>

          {/* Sort */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
            <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
            <select
              aria-label="Sort tasks"
              value={filters.sortBy}
              onChange={(e) => onChange({ ...filters, sortBy: e.target.value as SortField })}
              className="bg-transparent text-xs font-medium text-slate-700 outline-none dark:text-slate-200"
            >
              <option value="manual">Manual Order</option>
              <option value="due_date">Due Date</option>
              <option value="priority">Priority</option>
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="alphabetical">Alphabetical (A–Z)</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => onChange(DEFAULT_FILTER_STATE)}
              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
