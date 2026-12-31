import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Pause, Play, RotateCcw } from 'lucide-react';
import { api } from '../lib/tauri';
import { playAlarmChime } from '../lib/sound';
import type {
  CalendarEvent,
  CountdownItem,
  DayCalendarInfo,
  StickyNote,
  TaskItem,
  WidgetConfig,
} from '../types/models';
import { WidgetShell } from './WidgetShell';

interface DesktopWidgetRouteProps {
  widgetType: string;
  widgetId?: string;
}

function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export function DesktopWidgetRoute({ widgetType, widgetId }: DesktopWidgetRouteProps) {
  const [config, setConfig] = useState<WidgetConfig | null>(null);
  const [dayInfo, setDayInfo] = useState<DayCalendarInfo | null>(null);
  const [monthDays, setMonthDays] = useState<DayCalendarInfo[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [notes, setNotes] = useState<StickyNote[]>([]);
  const [countdowns, setCountdowns] = useState<CountdownItem[]>([]);

  // Pomodoro state
  const [pomoSec, setPomoSec] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);

  const loadAll = async () => {
    const now = new Date();
    const ymd = todayYmd();
    const [widgets, dInfo, mDays, evs, tks, nts, cds] = await Promise.all([
      api.listWidgets(),
      api.getLunarDay(ymd),
      api.getLunarMonth(now.getFullYear(), now.getMonth() + 1),
      api.listEvents(),
      api.listTasks(),
      api.listNotes(),
      api.listCountdowns(),
    ]);
    setConfig(
      widgets.find((w) => w.widgetId === widgetId || w.widgetType === widgetType) ?? null,
    );
    setDayInfo(dInfo);
    setMonthDays(mDays);
    setEvents(evs);
    setTasks(tks);
    setNotes(nts);
    setCountdowns(cds);
  };

  useEffect(() => {
    loadAll().catch(() => {});
    let unlisten: (() => void) | null = null;
    api.onDataChanged(() => {
      loadAll().catch(() => {});
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [widgetType, widgetId]);

  useEffect(() => {
    if (!pomoRunning) return;
    const timer = setInterval(() => {
      setPomoSec((s) => {
        if (s <= 1) {
          setPomoRunning(false);
          playAlarmChime();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [pomoRunning]);

  const ymd = todayYmd();

  // 1. Calendar Day Widget
  if (widgetType === 'calendar-day') {
    const now = new Date();
    const weekdays = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
    return (
      <WidgetShell title="Lịch Ngày — ICTC" widgetConfig={config}>
        <div className="flex h-full flex-col items-center justify-center text-center">
          <div className="text-xs font-semibold uppercase tracking-wide text-[var(--color-primary)]">
            {weekdays[now.getDay()]} • Tháng {now.getMonth() + 1}/{now.getFullYear()}
          </div>
          <div className="my-1 font-heading text-5xl font-bold text-[var(--color-foreground)]">
            {now.getDate()}
          </div>
          {dayInfo && (
            <>
              <div className="text-xs font-semibold text-[var(--color-accent)]">
                Âm lịch {dayInfo.lunar.day}/{dayInfo.lunar.month}
                {dayInfo.lunar.isLeap ? 'N' : ''} • {dayInfo.lunar.canChiYear}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                Ngày {dayInfo.lunar.canChiDay}
                {dayInfo.isHoangDao ? ' • Hoàng Đạo' : ''}
              </div>
              {dayInfo.holidays.length > 0 && (
                <div className="mt-2 rounded bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-800">
                  {dayInfo.holidays[0]}
                </div>
              )}
            </>
          )}
        </div>
      </WidgetShell>
    );
  }

  // 2. Calendar Month Widget
  if (widgetType === 'calendar-month') {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
    const pad = first === 0 ? 6 : first - 1;
    return (
      <WidgetShell
        title={`Tháng ${now.getMonth() + 1}/${now.getFullYear()} — ICTC`}
        widgetConfig={config}
      >
        <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-[var(--color-muted-foreground)] mb-1">
          {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {Array.from({ length: pad }).map((_, i) => (
            <div key={`p-${i}`} />
          ))}
          {monthDays.map((d) => {
            const isToday = d.solarDate === ymd;
            const hasEvent = events.some((e) => e.startAt.startsWith(d.solarDate));
            return (
              <div
                key={d.solarDate}
                className={`rounded py-1 ${
                  isToday
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'bg-[var(--color-background)]'
                }`}
              >
                <div className="text-xs font-bold leading-none">
                  {Number(d.solarDate.slice(8, 10))}
                </div>
                <div
                  className={`mt-0.5 text-[9px] leading-none ${
                    isToday ? 'text-white/85' : 'text-[var(--color-muted-foreground)]'
                  }`}
                >
                  {d.lunar.day === 1 ? `1/${d.lunar.month}` : d.lunar.day}
                </div>
                {hasEvent && (
                  <div className="mx-auto mt-0.5 h-1 w-1 rounded-full bg-[var(--color-accent)]" />
                )}
              </div>
            );
          })}
        </div>
      </WidgetShell>
    );
  }

  // 3. Today Hub Widget
  if (widgetType === 'today-hub') {
    const todayEvents = events.filter((e) => e.startAt.startsWith(ymd));
    const activeTasks = tasks.filter((t) => t.status !== 'done').slice(0, 6);
    return (
      <WidgetShell title="Lịch & Việc hôm nay" widgetConfig={config} accentColor="var(--color-accent)">
        <div className="space-y-2.5 text-xs">
          {todayEvents.length > 0 && (
            <div>
              <div className="mb-1 text-[10px] font-bold uppercase text-[var(--color-primary)]">
                Lịch hôm nay ({todayEvents.length})
              </div>
              <div className="space-y-1">
                {todayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5"
                  >
                    <div className="font-semibold truncate">{ev.title}</div>
                    <div className="text-[10px] text-[var(--color-muted-foreground)]">
                      {ev.startAt.slice(11, 16)} {ev.location ? `• ${ev.location}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-1 text-[10px] font-bold uppercase text-[var(--color-accent)]">
              Việc cần làm ({activeTasks.length})
            </div>
            <div className="space-y-1">
              {activeTasks.length === 0 && (
                <p className="text-[var(--color-muted-foreground)]">Đã hoàn thành tất cả!</p>
              )}
              {activeTasks.map((tk) => (
                <button
                  key={tk.id}
                  type="button"
                  onClick={async () => {
                    await api.upsertTask({
                      ...tk,
                      status: 'done',
                      completedAt: new Date().toISOString(),
                      updatedAt: new Date().toISOString(),
                    });
                    await loadAll();
                  }}
                  className="flex w-full items-center gap-2 rounded border border-[var(--color-border)] px-2 py-1.5 text-left hover:bg-[var(--color-surface-muted)]"
                >
                  {tk.status === 'done' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-[var(--color-primary)] shrink-0" />
                  )}
                  <span className="truncate flex-1">{tk.title}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </WidgetShell>
    );
  }

  // 4. Sticky Note Widget
  if (widgetType === 'sticky-note') {
    const activeNote = notes[0];
    return (
      <WidgetShell title={activeNote?.title || 'Ghi chú nổi'} widgetConfig={config} accentColor="#D97706">
        {activeNote ? (
          <textarea
            value={activeNote.content}
            onChange={(e) => {
              const updated = {
                ...activeNote,
                content: e.target.value,
                updatedAt: new Date().toISOString(),
              };
              setNotes([updated, ...notes.slice(1)]);
              api.upsertNote(updated).catch(() => {});
            }}
            className="h-full w-full resize-none bg-transparent text-xs leading-relaxed focus:outline-none"
          />
        ) : (
          <p className="text-xs text-[var(--color-muted-foreground)]">
            Tạo ghi chú trong mục Desktop Widgets để hiển thị tại đây.
          </p>
        )}
      </WidgetShell>
    );
  }

  // 5. Pomodoro Widget
  if (widgetType === 'pomodoro') {
    const mm = String(Math.floor(pomoSec / 60)).padStart(2, '0');
    const ss = String(pomoSec % 60).padStart(2, '0');
    return (
      <WidgetShell title="Pomodoro Tập trung" widgetConfig={config} accentColor="var(--color-accent)">
        <div className="flex h-full flex-col items-center justify-center gap-3">
          <div className="font-heading text-4xl font-bold tabular-nums tracking-tight">
            {mm}:{ss}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPomoRunning((r) => !r)}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white"
            >
              {pomoRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{pomoRunning ? 'Tạm dừng' : 'Bắt đầu'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPomoRunning(false);
                setPomoSec(25 * 60);
              }}
              aria-label="Đặt lại 25 phút"
              className="rounded-md border border-[var(--color-border)] p-1.5 hover:bg-[var(--color-surface-muted)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </WidgetShell>
    );
  }

  // 6. Countdown Widget (pick nearest upcoming, else latest)
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const parseLocalTarget = (ymdStr: string) => {
    const [cy, cm, cdDay] = ymdStr.split('-').map(Number);
    return new Date(cy, (cm || 1) - 1, cdDay || 1);
  };
  const nextCd =
    countdowns.find((c) => parseLocalTarget(c.targetDate).getTime() >= todayStart.getTime()) ??
    countdowns[0];
  const daysLeft = nextCd
    ? Math.round(
        (parseLocalTarget(nextCd.targetDate).getTime() - todayStart.getTime()) / 86400_000,
      )
    : null;
  return (
    <WidgetShell title="Đếm ngược Deadline" widgetConfig={config}>
      {nextCd ? (
        <div className="flex h-full flex-col items-center justify-center text-center">
          <div className="text-xs font-semibold text-[var(--color-muted-foreground)] truncate max-w-full">
            {nextCd.title}
          </div>
          <div className="my-1 font-heading text-4xl font-bold text-[var(--color-primary)]">
            {daysLeft !== null && daysLeft >= 0 ? `${daysLeft} ngày` : 'Đã tới hạn'}
          </div>
          <div className="text-[11px] text-[var(--color-muted-foreground)]">
            Mục tiêu: {nextCd.targetDate}
          </div>
        </div>
      ) : (
        <div className="flex h-full items-center justify-center text-xs text-[var(--color-muted-foreground)]">
          Chưa có mốc đếm ngược.
        </div>
      )}
    </WidgetShell>
  );
}
