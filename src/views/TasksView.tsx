import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/tauri';
import type { TaskChecklistItem, TaskItem } from '../types/models';

interface TasksViewProps {
  tasks: TaskItem[];
  onRefresh: () => Promise<void>;
}

type FilterKey = 'all' | 'today' | 'overdue' | 'ictc' | 'done';

function getLocalNowParts() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const ymd = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return { ymd, nowIso: `${ymd}T${hm}` };
}

export function TasksView({ tasks, onRefresh }: TasksViewProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [newChecklistText, setNewChecklistText] = useState('');

  // Keep selectedTask in sync when tasks refresh (e.g. completed from AlarmPopupWindow)
  useEffect(() => {
    if (!selectedTask) return;
    const latest = tasks.find((t) => t.id === selectedTask.id);
    if (latest && latest.updatedAt !== selectedTask.updatedAt) {
      setSelectedTask(latest);
    }
  }, [tasks]);

  const { ymd: todayPrefix, nowIso } = getLocalNowParts();

  const stats = useMemo(() => {
    const active = tasks.filter((t) => t.status !== 'done');
    const overdue = active.filter((t) => t.dueAt && t.dueAt.slice(0, 16) < nowIso);
    const today = active.filter((t) => t.dueAt?.startsWith(todayPrefix));
    const done = tasks.filter((t) => t.status === 'done');
    return { active: active.length, overdue: overdue.length, today: today.length, done: done.length };
  }, [tasks, nowIso, todayPrefix]);

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (filter === 'done') return t.status === 'done';
      if (filter === 'today') return t.status !== 'done' && Boolean(t.dueAt?.startsWith(todayPrefix));
      if (filter === 'overdue') return t.status !== 'done' && Boolean(t.dueAt && t.dueAt.slice(0, 16) < nowIso);
      if (filter === 'ictc') return t.source !== 'local';
      return t.status !== 'done';
    });
  }, [tasks, filter, nowIso, todayPrefix]);

  const toggleStatus = async (task: TaskItem) => {
    const nextStatus: TaskItem['status'] = task.status === 'done' ? 'todo' : 'done';
    const updated: TaskItem = {
      ...task,
      status: nextStatus,
      completedAt: nextStatus === 'done' ? new Date().toISOString() : null,
      updatedAt: new Date().toISOString(),
    };
    await api.upsertTask(updated);
    if (selectedTask?.id === task.id) setSelectedTask(updated);
    await onRefresh();
  };

  const createEmptyTask = () => {
    const now = new Date();
    const { ymd } = getLocalNowParts();
    const due = `${ymd}T17:00:00`;
    setSelectedTask({
      id: crypto.randomUUID(),
      title: '',
      description: '',
      status: 'todo',
      priority: 'p2',
      dueAt: due,
      remindAt: `${ymd}T16:30:00`,
      snoozedUntil: null,
      tags: [],
      source: 'local',
      externalId: null,
      completedAt: null,
      updatedAt: now.toISOString(),
      deletedAt: null,
      checklists: [],
    });
  };

  const saveSelected = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask || !selectedTask.title.trim()) return;
    await api.upsertTask({
      ...selectedTask,
      title: selectedTask.title.trim(),
      updatedAt: new Date().toISOString(),
    });
    await onRefresh();
  };

  const addChecklist = () => {
    if (!selectedTask || !newChecklistText.trim()) return;
    const item: TaskChecklistItem = {
      id: crypto.randomUUID(),
      taskId: selectedTask.id,
      content: newChecklistText.trim(),
      isDone: false,
      sortOrder: selectedTask.checklists.length,
    };
    setSelectedTask({ ...selectedTask, checklists: [...selectedTask.checklists, item] });
    setNewChecklistText('');
  };

  const priorityStyle = (p: string) => {
    if (p === 'p1') return 'bg-red-100 text-red-800 border-red-200';
    if (p === 'p2') return 'bg-amber-100 text-amber-800 border-amber-200';
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  return (
    <div className="flex h-full gap-5">
      <div className="flex flex-1 flex-col gap-4 min-w-0">
        {/* KPI Strip */}
        <div className="grid grid-cols-4 gap-3">
          {[
            { label: 'Đang thực hiện', value: stats.active, accent: 'text-[var(--color-primary)]' },
            { label: 'Hạn hôm nay', value: stats.today, accent: 'text-[var(--color-accent)]' },
            { label: 'Quá hạn', value: stats.overdue, accent: 'text-[var(--color-destructive)]' },
            { label: 'Đã hoàn thành', value: stats.done, accent: 'text-emerald-600' },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5"
            >
              <div className="text-xs text-[var(--color-muted-foreground)]">{kpi.label}</div>
              <div className={`mt-1 font-heading text-2xl font-bold ${kpi.accent}`}>
                {kpi.value}
              </div>
            </div>
          ))}
        </div>

        {/* Filter Bar + Table */}
        <div className="flex flex-1 flex-col rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 overflow-hidden">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['all', 'Cần làm'],
                  ['today', 'Hôm nay'],
                  ['overdue', 'Quá hạn'],
                  ['ictc', 'Từ ICTC'],
                  ['done', 'Đã xong'],
                ] as [FilterKey, string][]
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    filter === k
                      ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]'
                      : 'border border-[var(--color-border)] text-[var(--color-foreground)] hover:bg-[var(--color-surface-muted)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={createEmptyTask}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--color-on-accent)] hover:bg-[var(--color-accent-hover)]"
            >
              <Plus className="h-3.5 w-3.5" /> Thêm đầu việc
            </button>
          </div>

          <div className="flex-1 overflow-auto divide-y divide-[var(--color-border)]">
            {filtered.length === 0 && (
              <div className="py-12 text-center text-sm text-[var(--color-muted-foreground)]">
                Không có đầu việc nào trong bộ lọc này.
              </div>
            )}
            {filtered.map((task) => (
              <div
                key={task.id}
                onClick={() => setSelectedTask(task)}
                className={`flex items-center justify-between gap-3 px-2 py-3 hover:bg-[var(--color-surface-muted)] cursor-pointer transition-colors ${
                  selectedTask?.id === task.id ? 'bg-[var(--color-background)]' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    aria-label="Đánh dấu hoàn thành"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleStatus(task);
                    }}
                    className="shrink-0 text-[var(--color-primary)]"
                  >
                    {task.status === 'done' ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div
                      className={`truncate text-sm font-medium ${
                        task.status === 'done'
                          ? 'line-through text-[var(--color-muted-foreground)]'
                          : ''
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                      {task.dueAt && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {task.dueAt.replace('T', ' ').slice(0, 16)}
                        </span>
                      )}
                      {task.remindAt && (
                        <span className="inline-flex items-center gap-1 text-[var(--color-accent)]">
                          <Bell className="h-3 w-3" /> Có nhắc
                        </span>
                      )}
                      {task.checklists.length > 0 && (
                        <span>
                          {task.checklists.filter((c) => c.isDone).length}/{task.checklists.length}{' '}
                          mục con
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {task.source !== 'local' && (
                    <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
                      ICTC
                    </span>
                  )}
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${priorityStyle(
                      task.priority,
                    )}`}
                  >
                    {task.priority}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Detail Drawer */}
      {selectedTask && (
        <aside className="flex w-96 shrink-0 flex-col rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 overflow-auto">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
            <h2 className="font-heading text-sm font-bold">Chi tiết đầu việc</h2>
            <button
              type="button"
              onClick={() => setSelectedTask(null)}
              aria-label="Đóng chi tiết"
              className="rounded p-1 hover:bg-[var(--color-surface-muted)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={saveSelected} className="mt-3 flex-1 space-y-3 text-sm">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                Tên đầu việc
              </label>
              <input
                type="text"
                value={selectedTask.title}
                onChange={(e) => setSelectedTask({ ...selectedTask, title: e.target.value })}
                placeholder="Nhập tên công việc..."
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Trạng thái
                </label>
                <select
                  value={selectedTask.status}
                  onChange={(e) =>
                    setSelectedTask({
                      ...selectedTask,
                      status: e.target.value as TaskItem['status'],
                    })
                  }
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-2 text-xs"
                >
                  <option value="todo">Cần làm</option>
                  <option value="in_progress">Đang làm</option>
                  <option value="done">Hoàn thành</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Độ ưu tiên
                </label>
                <select
                  value={selectedTask.priority}
                  onChange={(e) =>
                    setSelectedTask({
                      ...selectedTask,
                      priority: e.target.value as TaskItem['priority'],
                    })
                  }
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-2 text-xs"
                >
                  <option value="p1">P1 — Khẩn cấp</option>
                  <option value="p2">P2 — Cao</option>
                  <option value="p3">P3 — Trung bình</option>
                  <option value="p4">P4 — Thấp</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Hạn chót
                </label>
                <input
                  type="datetime-local"
                  value={selectedTask.dueAt ? selectedTask.dueAt.slice(0, 16) : ''}
                  onChange={(e) =>
                    setSelectedTask({
                      ...selectedTask,
                      dueAt: e.target.value ? `${e.target.value}:00` : null,
                    })
                  }
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Giờ báo thức nhắc
                </label>
                <input
                  type="datetime-local"
                  value={selectedTask.remindAt ? selectedTask.remindAt.slice(0, 16) : ''}
                  onChange={(e) =>
                    setSelectedTask({
                      ...selectedTask,
                      remindAt: e.target.value ? `${e.target.value}:00` : null,
                      snoozedUntil: null,
                    })
                  }
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                Mô tả
              </label>
              <textarea
                rows={2}
                value={selectedTask.description}
                onChange={(e) => setSelectedTask({ ...selectedTask, description: e.target.value })}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
              />
            </div>

            {/* Sub-checklists */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--color-muted-foreground)]">
                Checklist con
              </label>
              <div className="space-y-1.5">
                {selectedTask.checklists.map((cl) => (
                  <div key={cl.id} className="flex items-center justify-between gap-2 text-xs">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={cl.isDone}
                        onChange={(e) => {
                          setSelectedTask({
                            ...selectedTask,
                            checklists: selectedTask.checklists.map((item) =>
                              item.id === cl.id ? { ...item, isDone: e.target.checked } : item,
                            ),
                          });
                        }}
                      />
                      <span className={cl.isDone ? 'line-through text-[var(--color-muted-foreground)]' : ''}>
                        {cl.content}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedTask({
                          ...selectedTask,
                          checklists: selectedTask.checklists.filter((i) => i.id !== cl.id),
                        })
                      }
                      className="text-[var(--color-muted-foreground)] hover:text-[var(--color-destructive)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-1.5">
                <input
                  type="text"
                  value={newChecklistText}
                  onChange={(e) => setNewChecklistText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addChecklist();
                    }
                  }}
                  placeholder="Thêm bước cần làm..."
                  className="flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={addChecklist}
                  className="rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--color-surface-muted)]"
                >
                  Thêm
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[var(--color-border)]">
              <button
                type="button"
                onClick={async () => {
                  await api.deleteTask(selectedTask.id);
                  setSelectedTask(null);
                  await onRefresh();
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--color-destructive)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-destructive)]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Xóa
              </button>
              <button
                type="submit"
                className="rounded-md bg-[var(--color-primary)] px-4 py-1.5 text-xs font-semibold text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)]"
              >
                Lưu thay đổi
              </button>
            </div>
          </form>
        </aside>
      )}
    </div>
  );
}
