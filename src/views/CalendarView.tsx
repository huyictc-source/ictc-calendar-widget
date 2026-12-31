import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Plus,
  Sparkles,
} from 'lucide-react';
import { api } from '../lib/tauri';
import type { CalendarEvent, DayCalendarInfo, TaskItem } from '../types/models';
import { EventModal } from '../components/EventModal';

interface CalendarViewProps {
  events: CalendarEvent[];
  tasks: TaskItem[];
  onRefresh: () => Promise<void>;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function toYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export function CalendarView({ events, tasks, onRefresh }: CalendarViewProps) {
  const today = useMemo(() => new Date(), []);
  const todayYmd = toYmd(today);
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [selectedDate, setSelectedDate] = useState(todayYmd);
  const [viewMode, setViewMode] = useState<'month' | 'year'>('month');
  const [daysInfo, setDaysInfo] = useState<DayCalendarInfo[]>([]);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null | undefined>(undefined);

  useEffect(() => {
    api.getLunarMonth(year, month).then(setDaysInfo).catch(() => {});
  }, [year, month]);

  const firstWeekday = useMemo(() => {
    const jsDay = new Date(year, month - 1, 1).getDay(); // 0=Sun..6=Sat
    return jsDay === 0 ? 6 : jsDay - 1; // Mon=0..Sun=6
  }, [year, month]);

  const selectedInfo = useMemo(
    () => daysInfo.find((d) => d.solarDate === selectedDate) ?? null,
    [daysInfo, selectedDate],
  );

  const dayEvents = useMemo(
    () =>
      events.filter((e) => {
        if (e.calendarType === 'lunar' && selectedInfo) {
          return (
            e.lunarDay === selectedInfo.lunar.day &&
            e.lunarMonth === selectedInfo.lunar.month
          );
        }
        return e.startAt.startsWith(selectedDate);
      }),
    [events, selectedDate, selectedInfo],
  );

  const dayTasks = useMemo(
    () => tasks.filter((t) => t.dueAt?.startsWith(selectedDate)),
    [tasks, selectedDate],
  );

  const prevMonth = () => {
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else {
      setMonth((m) => m - 1);
    }
  };
  const nextMonth = () => {
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  return (
    <div className="flex h-full gap-5">
      {/* Main Calendar Area */}
      <div className="flex flex-1 flex-col rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Tháng trước"
              className="rounded-md border border-[var(--color-border)] p-1.5 hover:bg-[var(--color-surface-muted)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h1 className="min-w-[160px] text-center font-heading text-lg font-bold">
              {viewMode === 'month' ? `Tháng ${month} / ${year}` : `Lịch Năm ${year}`}
            </h1>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Tháng sau"
              className="rounded-md border border-[var(--color-border)] p-1.5 hover:bg-[var(--color-surface-muted)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setYear(today.getFullYear());
                setMonth(today.getMonth() + 1);
                setSelectedDate(todayYmd);
              }}
              className="ml-1 rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--color-surface-muted)]"
            >
              Hôm nay
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-md border border-[var(--color-border)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={`rounded px-2.5 py-1 font-medium ${
                  viewMode === 'month'
                    ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]'
                    : 'text-[var(--color-muted-foreground)]'
                }`}
              >
                Tháng
              </button>
              <button
                type="button"
                onClick={() => setViewMode('year')}
                className={`rounded px-2.5 py-1 font-medium ${
                  viewMode === 'year'
                    ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]'
                    : 'text-[var(--color-muted-foreground)]'
                }`}
              >
                Năm
              </button>
            </div>
            <button
              type="button"
              onClick={() => setEditingEvent(null)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)]"
            >
              <Plus className="h-3.5 w-3.5" /> Thêm sự kiện
            </button>
          </div>
        </div>

        {viewMode === 'month' ? (
          <div className="flex-1 flex flex-col">
            <div className="grid grid-cols-7 border-b border-[var(--color-border)] pb-2 text-center text-xs font-semibold text-[var(--color-muted-foreground)]">
              {WEEKDAYS.map((w, idx) => (
                <div key={w} className={idx >= 5 ? 'text-[var(--color-accent)]' : ''}>
                  {w}
                </div>
              ))}
            </div>
            <div className="mt-2 grid flex-1 grid-cols-7 gap-1.5">
              {Array.from({ length: firstWeekday }).map((_, i) => (
                <div key={`pad-${i}`} />
              ))}
              {daysInfo.map((d) => {
                const isToday = d.solarDate === todayYmd;
                const isSelected = d.solarDate === selectedDate;
                const evCount = events.filter(
                  (e) =>
                    e.startAt.startsWith(d.solarDate) ||
                    (e.calendarType === 'lunar' &&
                      e.lunarDay === d.lunar.day &&
                      e.lunarMonth === d.lunar.month),
                ).length;
                const tkCount = tasks.filter(
                  (t) => t.status !== 'done' && t.dueAt?.startsWith(d.solarDate),
                ).length;

                return (
                  <button
                    key={d.solarDate}
                    type="button"
                    onClick={() => setSelectedDate(d.solarDate)}
                    className={`flex flex-col justify-between rounded-md border p-2 text-left transition-colors duration-150 ${
                      isSelected
                        ? 'border-[var(--color-primary)] bg-[var(--color-background)] ring-1 ring-[var(--color-primary)]'
                        : 'border-[var(--color-border)] hover:bg-[var(--color-surface-muted)]'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-sm font-bold ${
                          isToday
                            ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]'
                            : ''
                        }`}
                      >
                        {Number(d.solarDate.slice(8, 10))}
                      </span>
                      <span
                        className={`text-[11px] font-medium ${
                          d.lunar.day === 1 || d.lunar.day === 15
                            ? 'text-[var(--color-accent)] font-semibold'
                            : 'text-[var(--color-muted-foreground)]'
                        }`}
                      >
                        {d.lunar.day === 1
                          ? `${d.lunar.day}/${d.lunar.month}${d.lunar.isLeap ? 'N' : ''}`
                          : d.lunar.day}
                      </span>
                    </div>

                    {d.holidays.length > 0 && (
                      <div className="mt-1 truncate rounded bg-orange-100 px-1 py-0.5 text-[10px] font-semibold text-orange-800">
                        {d.holidays[0]}
                      </div>
                    )}

                    <div className="mt-auto flex items-center gap-1 pt-1">
                      {evCount > 0 && (
                        <span className="inline-block rounded-full bg-[var(--color-primary)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {evCount} lịch
                        </span>
                      )}
                      {tkCount > 0 && (
                        <span className="inline-block rounded-full bg-[var(--color-accent)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {tkCount} việc
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3 overflow-auto">
            {Array.from({ length: 12 }).map((_, idx) => {
              const m = idx + 1;
              const prefix = `${year}-${String(m).padStart(2, '0')}`;
              const count = events.filter((e) => e.startAt.startsWith(prefix)).length;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMonth(m);
                    setViewMode('month');
                  }}
                  className="rounded-lg border border-[var(--color-border)] p-4 text-left hover:border-[var(--color-primary)] hover:bg-[var(--color-surface-muted)] transition-colors"
                >
                  <div className="font-heading text-sm font-bold">Tháng {m}</div>
                  <div className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                    {count} sự kiện đã lên lịch
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right Detail Panel — Lịch Vạn Niên & Sự kiện trong ngày */}
      <aside className="flex w-80 shrink-0 flex-col gap-4">
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-primary)]">
              Lịch Vạn Niên
            </span>
            {selectedInfo?.isHoangDao && (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                <Sparkles className="h-3 w-3" /> Ngày Hoàng Đạo
              </span>
            )}
          </div>
          <div className="mt-2 font-heading text-2xl font-bold">{selectedDate}</div>
          {selectedInfo && (
            <div className="mt-2 space-y-1 text-xs text-[var(--color-muted-foreground)]">
              <div className="text-sm font-semibold text-[var(--color-accent)]">
                Âm lịch: {selectedInfo.lunar.day}/{selectedInfo.lunar.month}
                {selectedInfo.lunar.isLeap ? ' (Nhuận)' : ''} năm {selectedInfo.lunar.canChiYear}
              </div>
              <div>
                Ngày {selectedInfo.lunar.canChiDay} • Tháng {selectedInfo.lunar.canChiMonth}
              </div>
              {selectedInfo.holidays.length > 0 && (
                <div className="mt-2 rounded-md bg-orange-50 px-2.5 py-1.5 font-medium text-orange-900 border border-orange-200">
                  {selectedInfo.holidays.join(' • ')}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <h2 className="font-heading text-sm font-bold">
            Lịch & Việc ngày {selectedDate.slice(8, 10)}/{selectedDate.slice(5, 7)}
          </h2>

          <div className="mt-3 space-y-2">
            {dayEvents.length === 0 && dayTasks.length === 0 && (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                Không có sự kiện hay đầu việc nào trong ngày này.
              </p>
            )}

            {dayEvents.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => setEditingEvent(ev)}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2.5 text-left hover:border-[var(--color-primary)] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-xs truncate">{ev.title}</span>
                  {ev.source !== 'local' && (
                    <span className="shrink-0 rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
                      ICTC
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--color-muted-foreground)]">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {ev.startAt.slice(11, 16) || 'Cả ngày'}
                  </span>
                  {ev.location && (
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin className="h-3 w-3" /> {ev.location}
                    </span>
                  )}
                  {ev.remindBeforeMin !== null && (
                    <span className="inline-flex items-center gap-1">
                      <Bell className="h-3 w-3" /> -{ev.remindBeforeMin}p
                    </span>
                  )}
                </div>
              </button>
            ))}

            {dayTasks.map((tk) => (
              <div
                key={tk.id}
                className="rounded-md border border-[var(--color-border)] p-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-medium ${
                      tk.status === 'done'
                        ? 'line-through text-[var(--color-muted-foreground)]'
                        : ''
                    }`}
                  >
                    {tk.title}
                  </span>
                  <span className="rounded bg-[var(--color-surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                    {tk.priority}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {editingEvent !== undefined && (
        <EventModal
          initial={editingEvent}
          defaultDate={selectedDate}
          onClose={() => setEditingEvent(undefined)}
          onSave={async (ev) => {
            await api.upsertEvent(ev);
            await onRefresh();
          }}
          onDelete={async (id) => {
            await api.deleteEvent(id);
            await onRefresh();
          }}
        />
      )}
    </div>
  );
}
