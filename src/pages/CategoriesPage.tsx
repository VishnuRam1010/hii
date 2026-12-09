import React, { useMemo, useState } from 'react';
import { FolderKanban, Hash, Plus, Trash2 } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { TaskListSection } from '../components/TaskListSection';
import { useTasks } from '../context/TaskContext';

const COLOR_SWATCHES = ['#6366F1', '#8B5CF6', '#2563EB', '#0EA5E9', '#10B981', '#F59E0B', '#F43F5E'];

export const CategoriesPage: React.FC = () => {
  const { categories, tags, tasks, createCategory, deleteCategory, createTag, deleteTag } = useTasks();
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#6366F1');
  const [newTagName, setNewTagName] = useState('');
  const [catError, setCatError] = useState('');
  const [deleteTargetCat, setDeleteTargetCat] = useState<{ id: string; name: string } | null>(null);

  const activeCategory = categories.find((c) => c.id === selectedCategoryId) ?? null;

  const categoryStats = useMemo(() => {
    const map = new Map<string, { total: number; completed: number }>();
    for (const t of tasks) {
      if (t.deletedAt || t.isArchived || !t.categoryId) continue;
      const entry = map.get(t.categoryId) ?? { total: 0, completed: 0 };
      entry.total += 1;
      if (t.status === 'completed') entry.completed += 1;
      map.set(t.categoryId, entry);
    }
    return map;
  }, [tasks]);

  const selectedCategoryTasks = useMemo(() => {
    if (!selectedCategoryId) return [];
    return tasks.filter((t) => !t.deletedAt && !t.isArchived && t.categoryId === selectedCategoryId);
  }, [tasks, selectedCategoryId]);

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatError('');
    try {
      await createCategory(newCatName, newCatColor, 'folder');
      setNewCatName('');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Unable to create category');
    }
  };

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    await createTag(newTagName.trim(), COLOR_SWATCHES[tags.length % COLOR_SWATCHES.length]);
    setNewTagName('');
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Categories & Tags</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Organize tasks by life areas, custom categories, and cross-cutting tags.
          </p>
        </div>
      </div>

      {/* Create Custom Category */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-bold mb-3">Create Custom Category</h2>
        {catError && <p className="mb-2 text-xs text-rose-600">{catError}</p>}
        <form onSubmit={handleCreateCategory} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="e.g., Fitness, Side Hustle, Travel..."
            required
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="flex items-center gap-1.5">
            {COLOR_SWATCHES.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setNewCatColor(color)}
                aria-label={`Select color ${color}`}
                className={`h-7 w-7 rounded-full transition ${
                  newCatColor === color ? 'ring-2 ring-offset-2 ring-slate-400 dark:ring-offset-slate-900' : ''
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" /> Add Category
          </button>
        </form>
      </div>

      {/* Category Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map((cat) => {
          const st = categoryStats.get(cat.id) ?? { total: 0, completed: 0 };
          const pct = st.total > 0 ? Math.round((st.completed / st.total) * 100) : 0;
          const isSelected = selectedCategoryId === cat.id;

          return (
            <div
              key={cat.id}
              onClick={() => setSelectedCategoryId(isSelected ? null : cat.id)}
              className={`cursor-pointer rounded-2xl border bg-white p-5 transition hover:shadow-md dark:bg-slate-900 ${
                isSelected
                  ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: cat.color }}
                  >
                    <FolderKanban className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold">{cat.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {st.total} task{st.total === 1 ? '' : 's'} · {st.completed} done
                    </p>
                  </div>
                </div>

                {!cat.isDefault && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTargetCat({ id: cat.id, name: cat.name });
                    }}
                    title="Delete custom category"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="mt-4">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: cat.color }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Category Tasks */}
      {activeCategory && (
        <div className="pt-2">
          <TaskListSection
            title={`${activeCategory.name} Tasks`}
            subtitle={`Viewing tasks assigned to ${activeCategory.name}`}
            sourceTasks={selectedCategoryTasks}
            hideCategoryFilter
            defaultTaskOverrides={{ categoryId: activeCategory.id }}
          />
        </div>
      )}

      {/* Tags Management */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 mb-3">
          <Hash className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-sm font-bold">Tags ({tags.length})</h2>
        </div>

        <form onSubmit={handleCreateTag} className="flex gap-2 mb-4 max-w-md">
          <input
            type="text"
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
            placeholder="New tag name (e.g., urgent, deep-work)..."
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
          >
            Create Tag
          </button>
        </form>

        {tags.length === 0 ? (
          <p className="text-xs text-slate-500">No tags created yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <span
                key={tag.id}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tag.color }} />
                #{tag.name}
                <button
                  type="button"
                  onClick={() => deleteTag(tag.id)}
                  className="text-slate-400 hover:text-rose-500"
                  aria-label={`Delete tag ${tag.name}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTargetCat)}
        title="Delete Category?"
        message={`Tasks in "${deleteTargetCat?.name}" will remain intact as Uncategorized.`}
        confirmLabel="Delete Category"
        onCancel={() => setDeleteTargetCat(null)}
        onConfirm={async () => {
          if (deleteTargetCat) {
            await deleteCategory(deleteTargetCat.id);
            if (selectedCategoryId === deleteTargetCat.id) setSelectedCategoryId(null);
            setDeleteTargetCat(null);
          }
        }}
      />
    </div>
  );
};
