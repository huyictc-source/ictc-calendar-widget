import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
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
  onNotify?: (kind: 'success' | 'error', text: string) => void;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function toYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export function CalendarView({ events, tasks, onRefresh, onNotify }: CalendarViewProps) {
  const now = new Date();
  const todayYmd = toYmd(now);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [selectedDate, setSelectedDate] = useState(todayYmd);
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'year'>('month');
  const [daysInfo, setDaysInfo] = useState<DayCalendarInfo[]>([]);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null | undefined>(undefined);

  useEffect(() => {
    api.getLunarMonth(year, month).then(setDaysInfo).catch(() => {});
  }, [year, month]);

  const firstWeekday = useMemo(() => {
    const jsDay = new Date(year, month - 1, 1).getDay();
    return jsDay === 0 ? 6 : jsDay - 1;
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
            e.lunarMonth === selectedInfo.lunar.month &&
            e.lunarLeap === selectedInfo.lunar.isLeap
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
    if (viewMode === 'year') {
      setYear((y) => y - 1);
      return;
    }
    if (viewMode === 'week') {
      const dt = new Date(selectedYearNum, selectedMonthNum - 1, selectedDayNum - 7);
      setYear(dt.getFullYear());
      setMonth(dt.getMonth() + 1);
      setSelectedDate(toYmd(dt));
      return;
    }
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else {
      setMonth((m) => m - 1);
    }
  };
  const nextMonth = () => {
    if (viewMode === 'year') {
      setYear((y) => y + 1);
      return;
    }
    if (viewMode === 'week') {
      const dt = new Date(selectedYearNum, selectedMonthNum - 1, selectedDayNum + 7);
      setYear(dt.getFullYear());
      setMonth(dt.getMonth() + 1);
      setSelectedDate(toYmd(dt));
      return;
    }
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const selectedDayNum = Number(selectedDate.slice(8, 10));
  const selectedMonthNum = Number(selectedDate.slice(5, 7));
  const selectedYearNum = Number(selectedDate.slice(0, 4));
  const selectedWeekdayLabel = [
    'Chủ nhật',
    'Thứ Hai',
    'Thứ Ba',
    'Thứ Tư',
    'Thứ Năm',
    'Thứ Sáu',
    'Thứ Bảy',
  ][new Date(selectedYearNum, selectedMonthNum - 1, selectedDayNum).getDay()];

  return (
    <div className="flex h-full gap-5 animate-fade-in">
      {/* Main Bento Calendar Grid */}
      <div className="card-bento flex flex-1 flex-col p-5 overflow-hidden">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Tháng trước"
              className="rounded-xl border border-[var(--color-border)] p-2 hover:bg-[var(--color-surface-muted)] transition-colors"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <h1 className="min-w-[175px] text-center font-heading text-lg font-bold">
              {viewMode === 'month'
                ? `Tháng ${month}, ${year}`
                : viewMode === 'week'
                  ? `Tuần — Tháng ${month}/${year}`
                  : `Lịch Năm ${year}`}
            </h1>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Tháng sau"
              className="rounded-xl border border-[var(--color-border)] p-2 hover:bg-[var(--color-surface-muted)] transition-colors"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                setYear(now.getFullYear());
                setMonth(now.getMonth() + 1);
                setSelectedDate(todayYmd);
              }}
              className="ml-1 rounded-xl border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--color-surface-muted)] transition-colors"
            >
              Hôm nay
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={`rounded-lg px-3 py-1 font-semibold transition-colors ${
                  viewMode === 'month'
                    ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-[var(--shadow-xs)]'
                    : 'text-[var(--color-muted-foreground)]'
                }`}
              >
                Tháng
              </button>
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`rounded-lg px-3 py-1 font-semibold transition-colors ${
                  viewMode === 'week'
                    ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-[var(--shadow-xs)]'
                    : 'text-[var(--color-muted-foreground)]'
                }`}
              >
                Tuần
              </button>
              <button
                type="button"
                onClick={() => setViewMode('year')}
                className={`rounded-lg px-3 py-1 font-semibold transition-colors ${
                  viewMode === 'year'
                    ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-[var(--shadow-xs)]'
                    : 'text-[var(--color-muted-foreground)]'
                }`}
              >
                Năm
              </button>
            </div>
            <button
              type="button"
              onClick={() => setEditingEvent(null)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--color-on-primary)] shadow-[var(--shadow-xs)] hover:bg-[var(--color-primary-hover)] transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> Thêm sự kiện
            </button>
          </div>
        </div>

        {viewMode === 'month' ? (
          <div className="flex flex-1 flex-col min-h-0">
            <div className="grid grid-cols-7 pb-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted-foreground)]">
              {WEEKDAYS.map((w, idx) => (
                <div key={w} className={idx >= 5 ? 'text-[var(--color-accent)]' : ''}>
                  {w}
                </div>
              ))}
            </div>

            <div className="grid flex-1 grid-cols-7 gap-2 auto-rows-fr">
              {Array.from({ length: firstWeekday }).map((_, i) => (
                <div key={`pad-${i}`} className="rounded-xl bg-[var(--color-background)]/40" />
              ))}
              {daysInfo.map((d, idx) => {
                const colIdx = (firstWeekday + idx) % 7;
                const isWeekend = colIdx >= 5;
                const isToday = d.solarDate === todayYmd;
                const isSelected = d.solarDate === selectedDate;
                const isSpecialLunar = d.lunar.day === 1 || d.lunar.day === 15;
                const matchedEvents = events.filter(
                  (e) =>
                    e.startAt.startsWith(d.solarDate) ||
                    (e.calendarType === 'lunar' &&
                      e.lunarDay === d.lunar.day &&
                      e.lunarMonth === d.lunar.month &&
                      e.lunarLeap === d.lunar.isLeap),
                );
                const tkCount = tasks.filter(
                  (t) => t.status !== 'done' && t.dueAt?.startsWith(d.solarDate),
                ).length;

                return (
                  <button
                    key={d.solarDate}
                    type="button"
                    onClick={() => setSelectedDate(d.solarDate)}
                    className={`group flex flex-col justify-between rounded-xl border p-2 text-left transition-all duration-150 overflow-hidden ${
                      isSelected
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] ring-1 ring-[var(--color-primary)]'
                        : isWeekend
                          ? 'border-[var(--color-border)] bg-[var(--color-background)]/75 hover:border-[var(--color-primary)]/50'
                          : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)]/60 hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                          isToday
                            ? 'bg-[var(--color-primary)] text-white shadow-[var(--shadow-xs)]'
                            : isWeekend
                              ? 'text-[var(--color-accent)]'
                              : ''
                        }`}
                      >
                        {Number(d.solarDate.slice(8, 10))}
                      </span>
                      <span
                        className={`rounded px-1 py-0.5 text-[10px] font-semibold tabular-nums ${
                          isSpecialLunar
                            ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                            : 'text-[var(--color-muted-foreground)]'
                        }`}
                      >
                        {d.lunar.day === 1
                          ? `${d.lunar.day}/${d.lunar.month}${d.lunar.isLeap ? 'N' : ''}`
                          : d.lunar.day}
                      </span>
                    </div>

                    <div className="mt-1 space-y-1 min-h-0">
                      {d.holidays.length > 0 && (
                        <div className="truncate rounded-md bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700 dark:text-orange-300">
                          {d.holidays[0]}
                        </div>
                      )}
                      {matchedEvents.slice(0, 1).map((ev) => (
                        <div
                          key={ev.id}
                          className="truncate rounded-md bg-[var(--color-primary)]/12 px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-primary)]"
                        >
                          {ev.title}
                        </div>
                      ))}
                      {(matchedEvents.length > 1 || tkCount > 0) && (
                        <div className="flex items-center gap-1 text-[9px] font-bold">
                          {matchedEvents.length > 1 && (
                            <span className="text-[var(--color-primary)]">
                              +{matchedEvents.length - 1} lịch
                            </span>
                          )}
                          {tkCount > 0 && (
                            <span className="rounded bg-[var(--color-accent)] px-1 text-white">
                              {tkCount} việc
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : viewMode === 'week' ? (
          (() => {
            const selObj = new Date(selectedYearNum, selectedMonthNum - 1, selectedDayNum);
            const jsDay = selObj.getDay();
            const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
            const weekDates = Array.from({ length: 7 }).map((_, i) => {
              const dt = new Date(selObj);
              dt.setDate(selObj.getDate() + mondayOffset + i);
              return dt;
            });
            return (
              <div className="grid flex-1 grid-cols-7 gap-2 overflow-auto">
                {weekDates.map((dt, idx) => {
                  const ymdStr = toYmd(dt);
                  const isToday = ymdStr === todayYmd;
                  const isSelected = ymdStr === selectedDate;
                  const wEvents = events.filter((e) => e.startAt.startsWith(ymdStr));
                  const wTasks = tasks.filter(
                    (t) => t.status !== 'done' && t.dueAt?.startsWith(ymdStr),
                  );
                  return (
                    <div
                      key={ymdStr}
                      onClick={() => setSelectedDate(ymdStr)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={async (e) => {
                        e.preventDefault();
                        const taskId = e.dataTransfer.getData('text/ictc-task-id');
                        if (!taskId) return;
                        const tk = tasks.find((x) => x.id === taskId);
                        if (!tk) return;
                        const timePart = tk.dueAt && tk.dueAt.length >= 16 ? tk.dueAt.slice(11, 16) : '09:00';
                        const newIso = `${ymdStr}T${timePart}:00`;
                        await api.upsertTask({
                          ...tk,
                          dueAt: newIso,
                          remindAt: newIso,
                          snoozedUntil: null,
                          updatedAt: new Date().toISOString(),
                        });
                        await onRefresh();
                        onNotify?.('success', `Đã xếp "${tk.title}" vào ngày ${ymdStr}.`);
                      }}
                      className={`flex flex-col rounded-xl border p-2.5 cursor-pointer transition-colors ${
                        isSelected
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]'
                          : 'border-[var(--color-border)] bg-[var(--color-background)]/60 hover:bg-[var(--color-surface-muted)]'
                      }`}
                    >
                      <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2 mb-2">
                        <span className="text-[11px] font-bold text-[var(--color-muted-foreground)]">
                          {WEEKDAYS[idx]}
                        </span>
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-lg text-xs font-bold ${
                            isToday ? 'bg-[var(--color-primary)] text-white' : ''
                          }`}
                        >
                          {dt.getDate()}
                        </span>
                      </div>
                      <div className="space-y-1.5 flex-1 overflow-auto">
                        {wEvents.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingEvent(ev);
                            }}
                            className="w-full rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] border-l-3 border-l-[var(--color-primary)] p-2 text-left text-[11px]"
                          >
                            <div className="font-bold text-[var(--color-primary)]">
                              {ev.startAt.slice(11, 16)}
                            </div>
                            <div className="font-semibold line-clamp-2">{ev.title}</div>
                          </button>
                        ))}
                        {wTasks.map((tk) => (
                          <div
                            key={tk.id}
                            className="rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] border-l-3 border-l-[var(--color-accent)] p-2 text-[11px]"
                          >
                            <div className="font-semibold line-clamp-2">{tk.title}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()
        ) : (
          <div className="grid grid-cols-3 lg:grid-cols-4 gap-3 overflow-auto">
            {Array.from({ length: 12 }).map((_, idx) => {
              const m = idx + 1;
              const prefix = `${year}-${String(m).padStart(2, '0')}`;
              const count = events.filter((e) => e.startAt.startsWith(prefix)).length;
              const isCurMonth = year === now.getFullYear() && m === now.getMonth() + 1;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMonth(m);
                    setViewMode('month');
                  }}
                  className={`rounded-2xl border p-4 text-left transition-all hover:border-[var(--color-primary)] hover:bg-[var(--color-surface-muted)] ${
                    isCurMonth
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-heading text-sm font-bold">Tháng {m}</span>
                    {isCurMonth && (
                      <span className="rounded-full bg-[var(--color-primary)] px-2 py-0.5 text-[10px] font-bold text-white">
                        Hiện tại
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-muted-foreground)]">
                    <CalendarIcon className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                    <span>{count} sự kiện</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right Column: Lịch Vạn Niên Hero Card + Day Agenda */}
      <aside className="flex w-84 shrink-0 flex-col gap-4">
        <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)]">
          <div className="hero-teal-gradient p-4 text-white">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-100">
                {selectedWeekdayLabel} • Tháng {selectedMonthNum}/{selectedYearNum}
              </span>
              {selectedInfo?.isHoangDao && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 backdrop-blur px-2 py-0.5 text-[10px] font-bold text-white">
                  <Sparkles className="h-3 w-3" aria-hidden="true" /> Hoàng Đạo
                </span>
              )}
            </div>
            <div className="mt-2 flex items-baseline gap-3">
              <span className="font-heading text-5xl font-bold leading-none tabular-nums">
                {selectedDayNum}
              </span>
              {selectedInfo && (
                <div className="text-xs text-teal-50">
                  <div className="font-bold text-amber-300">
                    Âm lịch {selectedInfo.lunar.day}/{selectedInfo.lunar.month}
                    {selectedInfo.lunar.isLeap ? ' (Nhuận)' : ''}
                  </div>
                  <div className="mt-0.5 opacity-90">
                    Năm {selectedInfo.lunar.canChiYear}
                  </div>
                </div>
              )}
            </div>
          </div>

          {selectedInfo && (
            <div className="p-3.5 space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-[var(--color-background)] px-2.5 py-2 border border-[var(--color-border)]">
                  <div className="text-[10px] text-[var(--color-muted-foreground)]">Ngày Can Chi</div>
                  <div className="mt-0.5 font-semibold">{selectedInfo.lunar.canChiDay}</div>
                </div>
                <div className="rounded-lg bg-[var(--color-background)] px-2.5 py-2 border border-[var(--color-border)]">
                  <div className="text-[10px] text-[var(--color-muted-foreground)]">Tháng Can Chi</div>
                  <div className="mt-0.5 font-semibold">{selectedInfo.lunar.canChiMonth}</div>
                </div>
              </div>
              {selectedInfo.holidays.length > 0 && (
                <div className="rounded-xl bg-orange-500/12 border border-orange-500/30 px-3 py-2 font-semibold text-orange-800 dark:text-orange-300">
                  {selectedInfo.holidays.join(' • ')}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Day Agenda Card */}
        <div className="card-bento flex flex-1 flex-col p-4 overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-heading text-sm font-bold">
              Lịch trình ngày {selectedDayNum}/{selectedMonthNum}
            </h2>
            <span className="rounded-full bg-[var(--color-surface-muted)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
              {dayEvents.length + dayTasks.length}
            </span>
          </div>

          <div className="flex-1 overflow-auto space-y-2 pr-1">
            {dayEvents.length === 0 && dayTasks.length === 0 && (
              <div className="flex h-36 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--color-border)] p-4 text-center">
                <CalendarIcon className="h-6 w-6 text-[var(--color-muted-foreground)]/50 mb-1.5" aria-hidden="true" />
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  Ngày trống. Bấm "Thêm sự kiện" hoặc nhập nhanh trên thanh lệnh.
                </p>
              </div>
            )}

            {dayEvents.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => setEditingEvent(ev)}
                className="w-full rounded-xl border border-[var(--color-border)] border-l-4 border-l-[var(--color-primary)] bg-[var(--color-background)] p-3 text-left hover:bg-[var(--color-surface-muted)] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-xs truncate">{ev.title}</span>
                  {ev.source !== 'local' && (
                    <span className="shrink-0 rounded-md bg-teal-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      ICTC
                    </span>
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[11px] text-[var(--color-muted-foreground)]">
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--color-foreground)]">
                    <Clock className="h-3 w-3 text-[var(--color-primary)]" aria-hidden="true" />{' '}
                    {ev.startAt.slice(11, 16) || 'Cả ngày'}
                  </span>
                  {ev.location && (
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin className="h-3 w-3" aria-hidden="true" /> {ev.location}
                    </span>
                  )}
                  {ev.remindBeforeMin !== null && (
                    <span className="inline-flex items-center gap-1 text-[var(--color-accent)]">
                      <Bell className="h-3 w-3" aria-hidden="true" /> -{ev.remindBeforeMin}p
                    </span>
                  )}
                </div>
              </button>
            ))}

            {dayTasks.map((tk) => (
              <div
                key={tk.id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/ictc-task-id', tk.id)}
                title="Kéo thả vào cột ngày trong Lịch Tuần để đổi lịch nhanh"
                className="rounded-xl border border-[var(--color-border)] border-l-4 border-l-[var(--color-accent)] bg-[var(--color-surface)] p-2.5 text-xs cursor-grab active:cursor-grabbing"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-medium truncate ${
                      tk.status === 'done'
                        ? 'line-through text-[var(--color-muted-foreground)]'
                        : ''
                    }`}
                  >
                    {tk.title}
                  </span>
                  <span className="shrink-0 rounded-md bg-[var(--color-surface-muted)] px-1.5 py-0.5 text-[10px] font-bold uppercase">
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
            onNotify?.('success', `Đã lưu sự kiện "${ev.title}".`);
          }}
          onDelete={async (id) => {
            await api.deleteEvent(id);
            await onRefresh();
            onNotify?.('success', 'Đã xóa sự kiện.');
          }}
        />
      )}
    </div>
  );
}
