import React, { useMemo, useState } from 'react';
import { Archive, CheckCheck, CheckSquare, Plus, Trash2, X } from 'lucide-react';
import { useTasks } from '../context/TaskContext';
import type { Task, TaskFilterState, TaskInput } from '../types';
import { DEFAULT_FILTER_STATE, filterAndSortTasks } from '../utils/taskUtils';
import { ConfirmModal } from './ConfirmModal';
import { TaskCard } from './TaskCard';
import { TaskFiltersBar } from './TaskFiltersBar';
import { TaskModal } from './TaskModal';

interface TaskListSectionProps {
  title: string;
  subtitle: string;
  sourceTasks: Task[];
  emptyTitle?: string;
  emptyDescription?: string;
  defaultTaskOverrides?: Partial<TaskInput>;
  hideStatusFilter?: boolean;
  hideCategoryFilter?: boolean;
  isTrashView?: boolean;
  headerExtra?: React.ReactNode;
}

export const TaskListSection: React.FC<TaskListSectionProps> = ({
  title,
  subtitle,
  sourceTasks,
  emptyTitle = 'No tasks found',
  emptyDescription = 'Create a new task or adjust your filters to see results.',
  defaultTaskOverrides,
  hideStatusFilter = false,
  hideCategoryFilter = false,
  isTrashView = false,
  headerExtra,
}) => {
  const { loading, bulkAction, deleteTask, emptyTrash, reorderTasks } = useTasks();

  const [filters, setFilters] = useState<TaskFilterState>(DEFAULT_FILTER_STATE);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDeleteTask, setConfirmDeleteTask] = useState<Task | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const visibleTasks = useMemo(() => filterAndSortTasks(sourceTasks, filters), [sourceTasks, filters]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllVisible = () => {
    if (selectedIds.length === visibleTasks.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleTasks.map((t) => t.id));
    }
  };

  const handleDrop = async (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const ids = visibleTasks.map((t) => t.id);
    const fromIdx = ids.indexOf(draggedId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...ids];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setDraggedId(null);
    await reorderTasks(next);
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{title}</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {headerExtra}

          {visibleTasks.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectionMode((v) => !v);
                setSelectedIds([]);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                selectionMode
                  ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <CheckSquare className="h-4 w-4" />
              {selectionMode ? 'Done Selecting' : 'Bulk Select'}
            </button>
          )}

          {isTrashView ? (
            sourceTasks.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmEmptyTrash(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                <Trash2 className="h-4 w-4" />
                Empty Trash
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition"
            >
              <Plus className="h-4 w-4" />
              New Task
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <TaskFiltersBar
        filters={filters}
        onChange={setFilters}
        hideStatusFilter={hideStatusFilter}
        hideCategoryFilter={hideCategoryFilter}
      />

      {/* Bulk Action Bar */}
      {selectionMode && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 dark:border-indigo-900 dark:bg-indigo-950/40">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={selectAllVisible}
              className="text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
            >
              {selectedIds.length === visibleTasks.length && visibleTasks.length > 0
                ? 'Deselect All'
                : `Select All (${visibleTasks.length})`}
            </button>
            <span className="text-xs text-slate-600 dark:text-slate-400">
              {selectedIds.length} selected
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isTrashView && (
              <>
                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={async () => {
                    await bulkAction('complete', selectedIds);
                    setSelectedIds([]);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Complete
                </button>
                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={async () => {
                    await bulkAction('archive', selectedIds);
                    setSelectedIds([]);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <Archive className="h-3.5 w-3.5" /> Archive
                </button>
              </>
            )}

            {isTrashView && (
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={async () => {
                  await bulkAction('restore', selectedIds);
                  setSelectedIds([]);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
              >
                Restore Selected
              </button>
            )}

            {!isTrashView && (
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => setConfirmBulkDelete(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setSelectionMode(false);
                setSelectedIds([]);
              }}
              className="rounded-lg p-1 text-slate-500 hover:bg-white dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Task List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : visibleTasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900/50">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <CheckCheck className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">{emptyTitle}</h3>
          <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{emptyDescription}</p>
          {!isTrashView && (
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setModalOpen(true);
              }}
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Add Task
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filters.sortBy === 'manual' && !isTrashView && visibleTasks.length > 1 && (
            <p className="text-[11px] text-slate-400 dark:text-slate-500 px-1">
              Tip: Drag tasks using the grip handle to organize your custom priority order.
            </p>
          )}
          {visibleTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              selected={selectedIds.includes(task.id)}
              selectionMode={selectionMode}
              draggableEnabled={filters.sortBy === 'manual' && !isTrashView}
              onToggleSelect={toggleSelect}
              onEdit={(t) => {
                setEditingTask(t);
                setModalOpen(true);
              }}
              onRequestDelete={(t) => setConfirmDeleteTask(t)}
              onDragStart={(id) => setDraggedId(id)}
              onDrop={handleDrop}
            />
          ))}
        </div>
      )}

      {/* Modals */}
      <TaskModal
        open={modalOpen}
        editingTask={editingTask}
        initialOverrides={defaultTaskOverrides}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
      />

      <ConfirmModal
        open={Boolean(confirmDeleteTask)}
        title={isTrashView ? 'Delete Task Permanently?' : 'Delete Task?'}
        message={
          isTrashView
            ? `"${confirmDeleteTask?.title}" will be permanently removed and cannot be recovered.`
            : `"${confirmDeleteTask?.title}" will be moved to Trash where you can restore it later.`
        }
        confirmLabel={isTrashView ? 'Delete Forever' : 'Move to Trash'}
        onCancel={() => setConfirmDeleteTask(null)}
        onConfirm={async () => {
          if (confirmDeleteTask) {
            await deleteTask(confirmDeleteTask, isTrashView);
            setConfirmDeleteTask(null);
          }
        }}
      />

      <ConfirmModal
        open={confirmBulkDelete}
        title={`Delete ${selectedIds.length} Selected Tasks?`}
        message="Selected tasks will be moved to Trash. You can restore them from the Trash view."
        confirmLabel="Move to Trash"
        onCancel={() => setConfirmBulkDelete(false)}
        onConfirm={async () => {
          await bulkAction('delete', selectedIds);
          setSelectedIds([]);
          setSelectionMode(false);
          setConfirmBulkDelete(false);
        }}
      />

      <ConfirmModal
        open={confirmEmptyTrash}
        title="Empty Trash?"
        message="All deleted tasks in Trash will be permanently erased. This action cannot be undone."
        confirmLabel="Empty Trash"
        onCancel={() => setConfirmEmptyTrash(false)}
        onConfirm={async () => {
          await emptyTrash();
          setConfirmEmptyTrash(false);
        }}
      />
    </div>
  );
};
