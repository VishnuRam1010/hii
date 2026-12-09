import React, { useState } from 'react';
import {
  Archive,
  Bell,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  GripVertical,
  Pin,
  Repeat,
  RotateCcw,
  Star,
  Sun,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../context/TaskContext';
import type { Task, TaskStatus } from '../types';
import {
  PRIORITY_META,
  STATUS_META,
  formatRelativeDateLabel,
  formatTimeDisplay,
  isTaskOverdue,
} from '../utils/taskUtils';

interface TaskCardProps {
  task: Task;
  selected: boolean;
  selectionMode: boolean;
  draggableEnabled?: boolean;
  onToggleSelect: (id: string) => void;
  onEdit: (task: Task) => void;
  onRequestDelete: (task: Task) => void;
  onDragStart?: (id: string) => void;
  onDragOver?: (e: React.DragEvent, id: string) => void;
  onDrop?: (id: string) => void;
}

export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  selected,
  selectionMode,
  draggableEnabled = false,
  onToggleSelect,
  onEdit,
  onRequestDelete,
  onDragStart,
  onDragOver,
  onDrop,
}) => {
  const { settings } = useAuth();
  const { categories, toggleComplete, updateTask, duplicateTask, restoreTask } = useTasks();
  const [expanded, setExpanded] = useState(false);

  const category = categories.find((c) => c.id === task.categoryId);
  const overdue = isTaskOverdue(task);
  const isCompleted = task.status === 'completed';
  const completedSubtasks = task.subtasks.filter((s) => s.isCompleted).length;
  const totalSubtasks = task.subtasks.length;
  const priorityInfo = PRIORITY_META[task.priority];
  const statusInfo = STATUS_META[task.status];

  const handleToggleSubtask = async (subtaskId: string) => {
    const nextSubs = task.subtasks.map((s) =>
      s.id === subtaskId ? { id: s.id, title: s.title, isCompleted: !s.isCompleted } : { id: s.id, title: s.title, isCompleted: s.isCompleted }
    );
    await updateTask(task.id, { subtasks: nextSubs }, { silent: true });
  };

  return (
    <div
      draggable={draggableEnabled && !task.deletedAt}
      onDragStart={() => onDragStart?.(task.id)}
      onDragOver={(e) => {
        if (draggableEnabled) {
          e.preventDefault();
          onDragOver?.(e, task.id);
        }
      }}
      onDrop={() => onDrop?.(task.id)}
      className={`group rounded-2xl border bg-white p-4 transition-all hover:shadow-md dark:bg-slate-900 ${
        selected
          ? 'border-indigo-500 ring-2 ring-indigo-500/20 dark:border-indigo-400'
          : overdue
          ? 'border-rose-200 bg-rose-50/20 dark:border-rose-900/70 dark:bg-rose-950/10'
          : task.isPinned
          ? 'border-indigo-200 dark:border-indigo-900/60'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <div className="flex items-start gap-3">
        {draggableEnabled && !task.deletedAt && (
          <span
            title="Drag to reorder"
            className="mt-1 hidden sm:inline-flex cursor-grab text-slate-300 hover:text-slate-500 active:cursor-grabbing dark:text-slate-600 dark:hover:text-slate-400"
          >
            <GripVertical className="h-4 w-4" />
          </span>
        )}

        {selectionMode && (
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(task.id)}
            aria-label={`Select ${task.title}`}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
        )}

        {!task.deletedAt && (
          <button
            type="button"
            onClick={() => toggleComplete(task)}
            aria-label={isCompleted ? 'Mark incomplete' : 'Mark complete'}
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition ${
              isCompleted
                ? 'border-emerald-500 bg-emerald-500 text-white'
                : 'border-slate-300 hover:border-indigo-500 dark:border-slate-600 dark:hover:border-indigo-400'
            }`}
          >
            {isCompleted && <Check className="h-3 w-3 stroke-[3]" />}
          </button>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                {task.isPinned && (
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300">
                    <Pin className="h-2.5 w-2.5" /> Pinned
                  </span>
                )}
                <h3
                  onClick={() => !task.deletedAt && onEdit(task)}
                  className={`text-sm font-semibold cursor-pointer truncate ${
                    isCompleted
                      ? 'line-through text-slate-400 dark:text-slate-500'
                      : 'text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400'
                  }`}
                >
                  {task.title}
                </h3>
              </div>

              {task.description && (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {task.description}
                </p>
              )}
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-1 shrink-0">
              {task.deletedAt ? (
                <>
                  <button
                    type="button"
                    onClick={() => restoreTask(task.id)}
                    title="Restore task"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDelete(task)}
                    title="Delete permanently"
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => updateTask(task.id, { isImportant: !task.isImportant }, { silent: true })}
                    title={task.isImportant ? 'Remove from Important' : 'Mark Important'}
                    className={`rounded-lg p-1.5 transition ${
                      task.isImportant
                        ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                        : 'text-slate-300 hover:text-amber-500 hover:bg-slate-100 dark:text-slate-600 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Star className={`h-4 w-4 ${task.isImportant ? 'fill-current' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => updateTask(task.id, { isPinned: !task.isPinned }, { silent: true })}
                    title={task.isPinned ? 'Unpin task' : 'Pin task'}
                    className={`hidden sm:inline-flex rounded-lg p-1.5 transition ${
                      task.isPinned
                        ? 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 dark:text-indigo-400'
                        : 'text-slate-400 opacity-0 group-hover:opacity-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Pin className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => updateTask(task.id, { isMyDay: !task.isMyDay }, { silent: true })}
                    title={task.isMyDay ? 'Remove from My Day' : 'Add to My Day'}
                    className={`hidden sm:inline-flex rounded-lg p-1.5 transition ${
                      task.isMyDay
                        ? 'text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300'
                        : 'text-slate-400 opacity-0 group-hover:opacity-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Sun className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => duplicateTask(task.id)}
                    title="Duplicate task"
                    className="hidden sm:inline-flex rounded-lg p-1.5 text-slate-400 opacity-0 group-hover:opacity-100 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition"
                  >
                    <Copy className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => updateTask(task.id, { isArchived: !task.isArchived })}
                    title={task.isArchived ? 'Unarchive' : 'Archive task'}
                    className="hidden sm:inline-flex rounded-lg p-1.5 text-slate-400 opacity-0 group-hover:opacity-100 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition"
                  >
                    <Archive className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onEdit(task)}
                    title="Edit task"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800 dark:hover:text-indigo-400 transition"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onRequestDelete(task)}
                    title="Delete task"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Metadata Badges */}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium ${priorityInfo.badgeClass}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${priorityInfo.dotClass}`} />
              {priorityInfo.label}
            </span>

            {!task.deletedAt ? (
              <select
                aria-label="Task status"
                value={task.status}
                onChange={(e) => updateTask(task.id, { status: e.target.value as TaskStatus }, { silent: true })}
                className={`rounded-lg px-2 py-0.5 text-[11px] font-medium outline-none cursor-pointer ${statusInfo.badgeClass}`}
              >
                <option value="not_started">Not Started</option>
                <option value="in_progress">In Progress</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
              </select>
            ) : (
              <span className={`rounded-lg px-2 py-0.5 text-[11px] font-medium ${statusInfo.badgeClass}`}>
                {statusInfo.label}
              </span>
            )}

            {category && (
              <span
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: category.color }} />
                {category.name}
              </span>
            )}

            {task.dueDate && (
              <span
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium ${
                  overdue
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Calendar className="h-3 w-3" />
                {formatRelativeDateLabel(task.dueDate, settings?.dateFormat)}
                {task.dueTime ? ` · ${formatTimeDisplay(task.dueTime, settings?.timeFormat)}` : ''}
                {overdue ? ' (Overdue)' : ''}
              </span>
            )}

            {task.recurrence !== 'none' && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                <Repeat className="h-3 w-3" />
                {task.recurrence}
              </span>
            )}

            {task.reminders.some((r) => !r.isTriggered) && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                <Bell className="h-3 w-3" />
                Reminder
              </span>
            )}

            {task.tags.map((tag) => (
              <span
                key={tag.id}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tag.color }} />
                #{tag.name}
              </span>
            ))}

            {totalSubtasks > 0 && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                {completedSubtasks}/{totalSubtasks} subtasks
              </button>
            )}
          </div>

          {/* Expandable Subtasks */}
          {expanded && totalSubtasks > 0 && (
            <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
              {task.subtasks.map((st) => (
                <label
                  key={st.id}
                  className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={st.isCompleted}
                    disabled={Boolean(task.deletedAt)}
                    onChange={() => handleToggleSubtask(st.id)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className={st.isCompleted ? 'line-through text-slate-400' : ''}>{st.title}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
