import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  ListChecks,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/tauri';
import type { TaskChecklistItem, TaskItem } from '../types/models';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { AttachmentSection } from '../components/AttachmentSection';

interface TasksViewProps {
  tasks: TaskItem[];
  onRefresh: () => Promise<void>;
  onNotify?: (kind: 'success' | 'error', text: string) => void;
}

type FilterKey = 'all' | 'today' | 'overdue' | 'ictc' | 'done';

function getLocalNowParts() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const ymd = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return { ymd, nowIso: `${ymd}T${hm}` };
}

export function TasksView({ tasks, onRefresh, onNotify }: TasksViewProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [newChecklistText, setNewChecklistText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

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
    const pct = tasks.length > 0 ? Math.round((done.length / tasks.length) * 100) : 0;
    return { active: active.length, overdue: overdue.length, today: today.length, done: done.length, pct };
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
    try {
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
      onNotify?.('success', nextStatus === 'done' ? `Đã hoàn thành "${task.title}"` : 'Đã mở lại đầu việc.');
    } catch (err) {
      onNotify?.('error', String(err));
    }
  };

  const createEmptyTask = () => {
    const now = new Date();
    const { ymd } = getLocalNowParts();
    setSelectedTask({
      id: crypto.randomUUID(),
      title: '',
      description: '',
      status: 'todo',
      priority: 'p2',
      dueAt: `${ymd}T17:00:00`,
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
    try {
      await api.upsertTask({
        ...selectedTask,
        title: selectedTask.title.trim(),
        updatedAt: new Date().toISOString(),
      });
      await onRefresh();
      onNotify?.('success', `Đã lưu đầu việc "${selectedTask.title.trim()}".`);
    } catch (err) {
      onNotify?.('error', String(err));
    }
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

  const priorityStripe = (p: string) => {
    if (p === 'p1') return 'border-l-red-500';
    if (p === 'p2') return 'border-l-amber-500';
    return 'border-l-teal-500';
  };

  const priorityBadge = (p: string) => {
    if (p === 'p1') return 'bg-red-500/15 text-red-700 dark:text-red-300';
    if (p === 'p2') return 'bg-amber-500/15 text-amber-800 dark:text-amber-300';
    return 'bg-[var(--color-surface-muted)] text-[var(--color-muted-foreground)]';
  };

  return (
    <div className="flex h-full gap-5 animate-fade-in">
      <div className="flex flex-1 flex-col gap-4 min-w-0">
        {/* Bento KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            {
              label: 'Đang thực hiện',
              value: stats.active,
              icon: ListChecks,
              color: 'text-[var(--color-primary)] bg-[var(--color-primary-soft)]',
            },
            {
              label: 'Hạn hôm nay',
              value: stats.today,
              icon: Flame,
              color: 'text-[var(--color-accent)] bg-[var(--color-accent-soft)]',
            },
            {
              label: 'Quá hạn',
              value: stats.overdue,
              icon: AlertCircle,
              color: 'text-red-600 bg-red-500/12',
            },
            {
              label: `Hoàn thành (${stats.pct}%)`,
              value: stats.done,
              icon: CheckCircle2,
              color: 'text-emerald-600 bg-emerald-500/12',
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div key={kpi.label} className="card-bento p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-[var(--color-muted-foreground)]">
                    {kpi.label}
                  </div>
                  <div className="mt-1 font-heading text-2xl font-bold tabular-nums">
                    {kpi.value}
                  </div>
                </div>
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${kpi.color}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
            );
          })}
        </div>

        {/* Filter Bar & Task List */}
        <div className="card-bento flex flex-1 flex-col p-4 overflow-hidden">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-1">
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
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    filter === k
                      ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-[var(--shadow-xs)]'
                      : 'text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={createEmptyTask}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--color-on-accent)] shadow-[var(--shadow-xs)] hover:bg-[var(--color-accent-hover)] transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> Thêm đầu việc
            </button>
          </div>

          <div className="flex-1 overflow-auto space-y-2 pr-1">
            {filtered.length === 0 && (
              <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--color-border)] text-center">
                <CheckCircle2 className="h-8 w-8 text-[var(--color-primary)]/40 mb-2" aria-hidden="true" />
                <div className="text-sm font-medium text-[var(--color-muted-foreground)]">
                  Không có đầu việc nào trong mục này.
                </div>
              </div>
            )}
            {filtered.map((task) => {
              const isOverdue =
                task.status !== 'done' && Boolean(task.dueAt && task.dueAt.slice(0, 16) < nowIso);
              return (
                <div
                  key={task.id}
                  onClick={() => setSelectedTask(task)}
                  className={`flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] border-l-4 ${priorityStripe(
                    task.priority,
                  )} px-3.5 py-3 cursor-pointer transition-all duration-150 ${
                    selectedTask?.id === task.id
                      ? 'bg-[var(--color-primary-soft)] border-[var(--color-primary)]'
                      : 'bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)]/60'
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
                      className="shrink-0 text-[var(--color-primary)] hover:scale-105 transition-transform"
                    >
                      {task.status === 'done' ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      ) : (
                        <Circle className="h-5 w-5" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <div
                        className={`truncate text-sm font-semibold ${
                          task.status === 'done'
                            ? 'line-through text-[var(--color-muted-foreground)]'
                            : ''
                        }`}
                      >
                        {task.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-[var(--color-muted-foreground)]">
                        {task.dueAt && (
                          <span
                            className={`inline-flex items-center gap-1 ${
                              isOverdue ? 'font-semibold text-red-600' : ''
                            }`}
                          >
                            <Clock className="h-3 w-3" aria-hidden="true" />{' '}
                            {task.dueAt.replace('T', ' ').slice(0, 16)}
                          </span>
                        )}
                        {task.remindAt && (
                          <span className="inline-flex items-center gap-1 text-[var(--color-accent)] font-medium">
                            <Bell className="h-3 w-3" aria-hidden="true" /> Có báo thức
                          </span>
                        )}
                        {task.checklists.length > 0 && (
                          <span className="rounded-md bg-[var(--color-surface-muted)] px-1.5 py-0.5 text-[11px] font-medium">
                            {task.checklists.filter((c) => c.isDone).length}/{task.checklists.length}{' '}
                            bước
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {task.source !== 'local' && (
                      <span className="rounded-md bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        ICTC
                      </span>
                    )}
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${priorityBadge(
                        task.priority,
                      )}`}
                    >
                      {task.priority}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Detail Drawer */}
      {selectedTask && (
        <aside className="card-bento animate-fade-in flex w-96 shrink-0 flex-col p-5 overflow-auto">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
            <h2 className="font-heading text-sm font-bold">Chi tiết đầu việc</h2>
            <button
              type="button"
              onClick={() => setSelectedTask(null)}
              aria-label="Đóng chi tiết"
              className="rounded-lg p-1.5 hover:bg-[var(--color-surface-muted)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={saveSelected} className="mt-4 flex-1 space-y-3.5 text-sm">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-muted-foreground)]">
                Tên đầu việc
              </label>
              <input
                type="text"
                value={selectedTask.title}
                onChange={(e) => setSelectedTask({ ...selectedTask, title: e.target.value })}
                placeholder="Nhập tên công việc..."
                className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-muted-foreground)]">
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
                  className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-2 text-xs"
                >
                  <option value="todo">Cần làm</option>
                  <option value="in_progress">Đang làm</option>
                  <option value="done">Hoàn thành</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-muted-foreground)]">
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
                  className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-2 text-xs"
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
                <label className="mb-1 block text-xs font-semibold text-[var(--color-muted-foreground)]">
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
                  className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-muted-foreground)]">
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
                  className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-muted-foreground)]">
                Mô tả chi tiết
              </label>
              <textarea
                rows={2}
                value={selectedTask.description}
                onChange={(e) => setSelectedTask({ ...selectedTask, description: e.target.value })}
                className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--color-muted-foreground)]">
                Checklist con
              </label>
              <div className="space-y-1.5">
                {selectedTask.checklists.map((cl) => (
                  <div
                    key={cl.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[var(--color-background)] px-2.5 py-1.5 text-xs border border-[var(--color-border)]"
                  >
                    <label className="flex items-center gap-2 min-w-0">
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
                      <span
                        className={`truncate ${
                          cl.isDone ? 'line-through text-[var(--color-muted-foreground)]' : ''
                        }`}
                      >
                        {cl.content}
                      </span>
                    </label>
                    <button
                      type="button"
                      aria-label="Xóa mục checklist"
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
                  className="flex-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={addChecklist}
                  className="rounded-xl border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--color-surface-muted)]"
                >
                  Thêm
                </button>
              </div>
            </div>

            <AttachmentSection targetType="task" targetId={selectedTask.id} />

            <div className="flex items-center justify-between pt-3 border-t border-[var(--color-border)]">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(selectedTask.id)}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--color-destructive)]/50 px-3 py-2 text-xs font-semibold text-[var(--color-destructive)] hover:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Xóa
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)] shadow-[var(--shadow-xs)]"
              >
                Lưu thay đổi
              </button>
            </div>
          </form>
        </aside>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteId)}
        title="Xóa đầu việc này?"
        description="Đầu việc và toàn bộ checklist con sẽ bị gỡ khỏi danh sách làm việc."
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={async () => {
          if (!confirmDeleteId) return;
          await api.deleteTask(confirmDeleteId);
          setConfirmDeleteId(null);
          setSelectedTask(null);
          await onRefresh();
          onNotify?.('success', 'Đã xóa đầu việc.');
        }}
      />
    </div>
  );
}
