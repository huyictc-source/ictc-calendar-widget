import { useEffect, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  CheckSquare,
  Hourglass,
  Lock,
  Pin,
  Plus,
  Radio,
  StickyNote as StickyIcon,
  Timer,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/tauri';
import type {
  CountdownItem,
  LicenseStatusResponse,
  StickyNote,
  WidgetConfig,
} from '../types/models';

interface WidgetsViewProps {
  license: LicenseStatusResponse | null;
}

const WIDGET_META: Record<
  WidgetConfig['widgetType'],
  { desc: string; icon: React.ComponentType<{ className?: string }> }
> = {
  'dynamic-pill': {
    desc: 'Thanh nổi siêu gọn ở mép trên màn hình đếm ngược cuộc họp sắp tới + nút Vào họp 1 chạm.',
    icon: Radio,
  },
  'calendar-day': { desc: 'Hiển thị ngày Dương, Âm lịch, Can Chi & ngày lễ trên màn hình.', icon: Calendar },
  'calendar-month': { desc: 'Lịch tháng thu gọn kèm ngày âm và chấm sự kiện.', icon: CalendarDays },
  'today-hub': { desc: 'Danh sách lịch & việc hôm nay, tick hoàn thành trực tiếp.', icon: CheckSquare },
  'sticky-note': { desc: 'Giấy ghi chú nổi ghim trực tiếp lên desktop Windows.', icon: StickyIcon },
  pomodoro: { desc: 'Đồng hồ tập trung 25/5 phút giúp hoàn thành công việc.', icon: Timer },
  countdown: { desc: 'Đếm ngược số ngày còn lại tới mốc sự kiện / deadline.', icon: Hourglass },
};

export function WidgetsView({ license }: WidgetsViewProps) {
  const [widgets, setWidgets] = useState<WidgetConfig[]>([]);
  const [notes, setNotes] = useState<StickyNote[]>([]);
  const [countdowns, setCountdowns] = useState<CountdownItem[]>([]);
  const [error, setError] = useState('');
  const [newCountdownTitle, setNewCountdownTitle] = useState('');
  const [newCountdownDate, setNewCountdownDate] = useState(
    new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
  );

  const load = async () => {
    const [w, n, c] = await Promise.all([
      api.listWidgets(),
      api.listNotes(),
      api.listCountdowns(),
    ]);
    setWidgets(w);
    setNotes(n);
    setCountdowns(c);
  };

  useEffect(() => {
    load().catch(() => {});
    let unlisten: (() => void) | null = null;
    api.onDataChanged(() => {
      load().catch(() => {});
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const updateWidget = async (next: WidgetConfig) => {
    setError('');
    try {
      await api.updateWidgetConfig(next);
      await load();
    } catch (err) {
      setError(String(err));
    }
  };

  const addNote = async () => {
    await api.upsertNote({
      id: crypto.randomUUID(),
      title: 'Ghi chú mới',
      content: 'Nhập nội dung cần nhớ...',
      color: '#FEF3C7',
      pinnedWidget: false,
      updatedAt: new Date().toISOString(),
    });
    await load();
  };

  const addCountdown = async () => {
    if (!newCountdownTitle.trim()) return;
    await api.upsertCountdown({
      id: crypto.randomUUID(),
      title: newCountdownTitle.trim(),
      targetDate: newCountdownDate,
      calendarType: 'solar',
      color: '#0D9488',
      createdAt: new Date().toISOString(),
    });
    setNewCountdownTitle('');
    await load();
  };

  const visibleCount = widgets.filter((w) => w.visible).length;
  const maxWidgets = license?.entitlements.maxWidgets ?? 2;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold">Kho Desktop Widgets nổi</h1>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            Ghim lịch, nhắc việc, ghi chú và Pomodoro trực tiếp lên màn hình Windows.
          </p>
        </div>
        <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium">
          Đang bật: <strong className="text-[var(--color-primary)]">{visibleCount}</strong> /{' '}
          {maxWidgets >= 64 ? 'Không giới hạn' : `${maxWidgets} (Gói Free)`}
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
          {error}
        </div>
      )}

      {/* 6 Core Widgets Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {widgets.map((w) => {
          const meta = WIDGET_META[w.widgetType];
          const Icon = meta?.icon ?? Calendar;
          return (
            <div
              key={w.widgetId}
              className={`card-bento flex flex-col justify-between p-4 transition-all duration-150 ${
                w.visible ? 'ring-1 ring-[var(--color-primary)]/40' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[var(--color-background)] text-[var(--color-primary)] border border-[var(--color-border)]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h2 className="font-heading text-sm font-bold">{w.title}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateWidget({ ...w, visible: !w.visible })}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      w.visible
                        ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]'
                        : 'border border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-muted)]'
                    }`}
                  >
                    {w.visible ? 'Đang bật' : 'Bật'}
                  </button>
                </div>
                <p className="mt-2.5 text-xs text-[var(--color-muted-foreground)]">
                  {meta?.desc}
                </p>
              </div>

              <div className="mt-4 space-y-2 border-t border-[var(--color-border)] pt-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--color-muted-foreground)]">
                    Độ rõ: {Math.round(w.opacity * 100)}%
                  </span>
                  <input
                    type="range"
                    min={0.6}
                    max={1}
                    step={0.05}
                    value={w.opacity}
                    onChange={(e) =>
                      updateWidget({ ...w, opacity: Number(e.target.value) })
                    }
                    className="w-28 accent-[var(--color-primary)]"
                  />
                </div>
                <label className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[var(--color-muted-foreground)]">
                    <Pin className="h-3.5 w-3.5" /> Luôn nổi trên cùng
                  </span>
                  <input
                    type="checkbox"
                    checked={w.alwaysOnTop}
                    onChange={(e) =>
                      updateWidget({ ...w, alwaysOnTop: e.target.checked })
                    }
                  />
                </label>
                <label className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[var(--color-muted-foreground)]">
                    <Lock className="h-3.5 w-3.5" /> Khóa vị trí (Xuyên chuột)
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(w.locked)}
                    onChange={(e) =>
                      updateWidget({ ...w, locked: e.target.checked })
                    }
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sticky Notes & Countdowns Quick Manager */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="card-bento p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-heading text-sm font-bold">Ghi chú Sticky Notes</h2>
            <button
              type="button"
              onClick={addNote}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--color-primary)] px-2.5 py-1 text-xs font-semibold text-[var(--color-on-primary)]"
            >
              <Plus className="h-3.5 w-3.5" /> Tạo ghi chú
            </button>
          </div>
          <div className="space-y-2 max-h-60 overflow-auto">
            {notes.length === 0 && (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                Chưa có ghi chú nào.
              </p>
            )}
            {notes.map((n) => (
              <div
                key={n.id}
                className="flex items-start justify-between gap-2 rounded-md border border-[var(--color-border)] p-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <input
                    type="text"
                    value={n.title}
                    onChange={(e) =>
                      api.upsertNote({ ...n, title: e.target.value, updatedAt: new Date().toISOString() }).then(load)
                    }
                    className="w-full bg-transparent font-semibold focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={n.content}
                    onChange={(e) =>
                      api.upsertNote({ ...n, content: e.target.value, updatedAt: new Date().toISOString() }).then(load)
                    }
                    className="mt-1 w-full bg-transparent text-[var(--color-muted-foreground)] focus:outline-none resize-none"
                  />
                </div>
                <button
                  type="button"
                  aria-label="Xóa ghi chú"
                  onClick={() => api.deleteNote(n.id).then(load)}
                  className="text-[var(--color-destructive)] p-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="card-bento p-5">
          <h2 className="font-heading text-sm font-bold mb-3">Mốc Đếm ngược (Countdown)</h2>
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={newCountdownTitle}
              onChange={(e) => setNewCountdownTitle(e.target.value)}
              placeholder="Tên mốc (VD: Nghiệm thu dự án)..."
              className="flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1.5 text-xs"
            />
            <input
              type="date"
              value={newCountdownDate}
              onChange={(e) => setNewCountdownDate(e.target.value)}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={addCountdown}
              className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--color-on-accent)]"
            >
              Thêm
            </button>
          </div>
          <div className="space-y-2 max-h-48 overflow-auto text-xs">
            {countdowns.map((cd) => {
              const [cy, cm, cdDay] = cd.targetDate.split('-').map(Number);
              const todayStart = new Date();
              todayStart.setHours(0, 0, 0, 0);
              const targetLocal = new Date(cy, (cm || 1) - 1, cdDay || 1);
              const daysLeft = Math.round(
                (targetLocal.getTime() - todayStart.getTime()) / 86400_000,
              );
              return (
                <div
                  key={cd.id}
                  className="flex items-center justify-between rounded-md border border-[var(--color-border)] px-3 py-2"
                >
                  <div>
                    <div className="font-semibold">{cd.title}</div>
                    <div className="text-[var(--color-muted-foreground)]">{cd.targetDate}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[var(--color-surface-muted)] px-2 py-0.5 font-bold text-[var(--color-primary)]">
                      {daysLeft >= 0 ? `Còn ${daysLeft} ngày` : `Qua ${Math.abs(daysLeft)} ngày`}
                    </span>
                    <button
                      type="button"
                      onClick={() => api.deleteCountdown(cd.id).then(load)}
                      className="text-[var(--color-destructive)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
