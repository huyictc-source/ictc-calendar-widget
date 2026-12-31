import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Pause, Play, RotateCcw, Sparkles, Video } from 'lucide-react';
import { api } from '../lib/tauri';
import { playAlarmChime } from '../lib/sound';
import { extractMeetingUrl } from '../components/DailyBriefingBar';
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

const POMO_TOTAL = 25 * 60;

export function DesktopWidgetRoute({ widgetType, widgetId }: DesktopWidgetRouteProps) {
  const [config, setConfig] = useState<WidgetConfig | null>(null);
  const [dayInfo, setDayInfo] = useState<DayCalendarInfo | null>(null);
  const [monthDays, setMonthDays] = useState<DayCalendarInfo[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [notes, setNotes] = useState<StickyNote[]>([]);
  const [countdowns, setCountdowns] = useState<CountdownItem[]>([]);

  const [pomoSec, setPomoSec] = useState(POMO_TOTAL);
  const [pomoRunning, setPomoRunning] = useState(false);

  const loadAll = async () => {
    const now = new Date();
    const ymd = todayYmd();

  // 0. Dynamic Pill Widget — Live countdown to next meeting + 1-click Join
  if (widgetType === 'dynamic-pill') {
    const nowMs = Date.now();
    const upcoming = events
      .filter((e) => e.startAt.startsWith(ymd))
      .map((e) => ({ ev: e, ms: new Date(e.startAt).getTime() }))
      .filter((x) => !Number.isNaN(x.ms) && x.ms >= nowMs - 15 * 60_000)
      .sort((a, b) => a.ms - b.ms)[0];

    const meetingUrl = upcoming ? extractMeetingUrl(upcoming.ev) : null;
    const diffMin = upcoming ? Math.round((upcoming.ms - nowMs) / 60_000) : null;

    return (
      <div
        data-tauri-drag-region
        style={{ opacity: config?.opacity ?? 0.96 }}
        className="widget-glass flex h-screen w-screen items-center justify-between gap-2.5 rounded-full border border-[var(--color-primary)]/40 px-4 text-xs text-[var(--color-foreground)] select-none"
      >
        <div data-tauri-drag-region className="flex items-center gap-2 min-w-0">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-accent)] shrink-0 animate-pulse" />
          {upcoming ? (
            <div className="truncate">
              <span className="font-bold text-[var(--color-primary)]">
                {diffMin !== null && diffMin > 0 ? `Còn ${diffMin}p` : 'Đang diễn ra'}
              </span>
              <span className="mx-1.5 opacity-50">•</span>
              <span className="font-semibold">{upcoming.ev.title}</span>
            </div>
          ) : (
            <span className="truncate font-medium text-[var(--color-muted-foreground)]">
              ICTC • Hôm nay còn {tasks.filter((t) => t.status !== 'done').length} đầu việc
            </span>
          )}
        </div>
        {meetingUrl && (
          <button
            type="button"
            onClick={() => api.openPathOrUrl(meetingUrl).catch(() => {})}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--color-primary)] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[var(--color-primary-hover)]"
          >
            <Video className="h-3 w-3" aria-hidden="true" /> Vào họp
          </button>
        )}
      </div>
    );
  }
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

  // 0. Dynamic Pill Widget — Live countdown to next meeting + 1-click Join
  if (widgetType === 'dynamic-pill') {
    const nowMs = Date.now();
    const upcoming = events
      .filter((e) => e.startAt.startsWith(ymd))
      .map((e) => ({ ev: e, ms: new Date(e.startAt).getTime() }))
      .filter((x) => !Number.isNaN(x.ms) && x.ms >= nowMs - 15 * 60_000)
      .sort((a, b) => a.ms - b.ms)[0];

    const meetingUrl = upcoming ? extractMeetingUrl(upcoming.ev) : null;
    const diffMin = upcoming ? Math.round((upcoming.ms - nowMs) / 60_000) : null;

    return (
      <div
        data-tauri-drag-region
        style={{ opacity: config?.opacity ?? 0.96 }}
        className="widget-glass flex h-screen w-screen items-center justify-between gap-2.5 rounded-full border border-[var(--color-primary)]/40 px-4 text-xs text-[var(--color-foreground)] select-none"
      >
        <div data-tauri-drag-region className="flex items-center gap-2 min-w-0">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-accent)] shrink-0 animate-pulse" />
          {upcoming ? (
            <div className="truncate">
              <span className="font-bold text-[var(--color-primary)]">
                {diffMin !== null && diffMin > 0 ? `Còn ${diffMin}p` : 'Đang diễn ra'}
              </span>
              <span className="mx-1.5 opacity-50">•</span>
              <span className="font-semibold">{upcoming.ev.title}</span>
            </div>
          ) : (
            <span className="truncate font-medium text-[var(--color-muted-foreground)]">
              ICTC • Hôm nay còn {tasks.filter((t) => t.status !== 'done').length} đầu việc
            </span>
          )}
        </div>
        {meetingUrl && (
          <button
            type="button"
            onClick={() => api.openPathOrUrl(meetingUrl).catch(() => {})}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--color-primary)] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[var(--color-primary-hover)]"
          >
            <Video className="h-3 w-3" aria-hidden="true" /> Vào họp
          </button>
        )}
      </div>
    );
  }

  // 1. Calendar Day Widget
  if (widgetType === 'calendar-day') {
    const now = new Date();
    const weekdays = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    return (
      <WidgetShell title="Lịch Ngày — ICTC" widgetConfig={config}>
        <div className="flex h-full flex-col items-center justify-center text-center">
          <span className="rounded-full bg-[var(--color-primary-soft)] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-primary)]">
            {weekdays[now.getDay()]} • Tháng {now.getMonth() + 1}/{now.getFullYear()}
          </span>
          <div className="my-1.5 font-heading text-6xl font-bold leading-none tabular-nums text-[var(--color-foreground)]">
            {now.getDate()}
          </div>
          {dayInfo && (
            <>
              <div className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-accent)]">
                <span>
                  Âm {dayInfo.lunar.day}/{dayInfo.lunar.month}
                  {dayInfo.lunar.isLeap ? 'N' : ''}
                </span>
                <span>•</span>
                <span>{dayInfo.lunar.canChiYear}</span>
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--color-muted-foreground)]">
                <span>Ngày {dayInfo.lunar.canChiDay}</span>
                {dayInfo.isHoangDao && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <Sparkles className="h-2.5 w-2.5" aria-hidden="true" /> Hoàng Đạo
                  </span>
                )}
              </div>
              {dayInfo.holidays.length > 0 && (
                <div className="mt-2 rounded-lg bg-orange-500/15 px-2.5 py-1 text-[11px] font-semibold text-orange-800 dark:text-orange-300">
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
        <div className="grid grid-cols-7 text-center text-[10px] font-bold uppercase text-[var(--color-muted-foreground)] mb-1.5">
          {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d, i) => (
            <div key={d} className={i >= 5 ? 'text-[var(--color-accent)]' : ''}>
              {d}
            </div>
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
                className={`rounded-lg py-1.5 transition-colors ${
                  isToday
                    ? 'bg-[var(--color-primary)] text-white shadow-[var(--shadow-xs)]'
                    : 'bg-[var(--color-background)]/80'
                }`}
              >
                <div className="text-xs font-bold leading-none tabular-nums">
                  {Number(d.solarDate.slice(8, 10))}
                </div>
                <div
                  className={`mt-0.5 text-[9px] leading-none tabular-nums ${
                    isToday ? 'text-white/85' : 'text-[var(--color-muted-foreground)]'
                  }`}
                >
                  {d.lunar.day === 1 ? `1/${d.lunar.month}` : d.lunar.day}
                </div>
                {hasEvent && (
                  <div
                    className={`mx-auto mt-0.5 h-1 w-1 rounded-full ${
                      isToday ? 'bg-amber-300' : 'bg-[var(--color-accent)]'
                    }`}
                  />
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
        <div className="space-y-3 text-xs">
          {todayEvents.length > 0 && (
            <div>
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-primary)]">
                Lịch hôm nay ({todayEvents.length})
              </div>
              <div className="space-y-1.5">
                {todayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-[var(--color-border)] border-l-3 border-l-[var(--color-primary)] bg-[var(--color-background)] px-2.5 py-2"
                  >
                    <div className="font-semibold truncate">{ev.title}</div>
                    <div className="mt-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                      {ev.startAt.slice(11, 16)} {ev.location ? `• ${ev.location}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent)]">
              Việc cần làm ({activeTasks.length})
            </div>
            <div className="space-y-1.5">
              {activeTasks.length === 0 && (
                <p className="rounded-xl border border-dashed border-[var(--color-border)] py-4 text-center text-[var(--color-muted-foreground)]">
                  Đã hoàn thành tất cả!
                </p>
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
                  className="flex w-full items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-2 text-left hover:bg-[var(--color-surface-muted)] transition-colors"
                >
                  {tk.status === 'done' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Circle className="h-4 w-4 text-[var(--color-primary)] shrink-0" />
                  )}
                  <span className="truncate flex-1 font-medium">{tk.title}</span>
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
      <WidgetShell
        title={activeNote?.title || 'Ghi chú nổi'}
        widgetConfig={config}
        accentColor="#D97706"
      >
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
            className="h-full w-full resize-none rounded-xl bg-amber-50/70 dark:bg-amber-950/20 p-2.5 text-xs leading-relaxed focus:outline-none"
          />
        ) : (
          <p className="text-xs text-[var(--color-muted-foreground)]">
            Tạo ghi chú trong mục Desktop Widgets để hiển thị tại đây.
          </p>
        )}
      </WidgetShell>
    );
  }

  // 5. Pomodoro Widget with SVG Progress Ring
  if (widgetType === 'pomodoro') {
    const mm = String(Math.floor(pomoSec / 60)).padStart(2, '0');
    const ss = String(pomoSec % 60).padStart(2, '0');
    const progress = pomoSec / POMO_TOTAL;
    const radius = 44;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference * (1 - progress);

    return (
      <WidgetShell title="Pomodoro Tập trung" widgetConfig={config} accentColor="var(--color-accent)">
        <div className="flex h-full flex-col items-center justify-center gap-3">
          <div className="relative flex items-center justify-center">
            <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="var(--color-border)"
                strokeWidth="6"
              />
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="var(--color-accent)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-300"
              />
            </svg>
            <div className="absolute font-heading text-2xl font-bold tabular-nums">
              {mm}:{ss}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPomoRunning((r) => !r)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[var(--shadow-xs)] hover:bg-[var(--color-primary-hover)]"
            >
              {pomoRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{pomoRunning ? 'Tạm dừng' : 'Tập trung'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPomoRunning(false);
                setPomoSec(POMO_TOTAL);
              }}
              aria-label="Đặt lại 25 phút"
              className="rounded-xl border border-[var(--color-border)] p-1.5 hover:bg-[var(--color-surface-muted)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </WidgetShell>
    );
  }

  // 6. Countdown Widget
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
          <div className="my-2 font-heading text-4xl font-bold tabular-nums text-[var(--color-primary)]">
            {daysLeft !== null && daysLeft >= 0 ? `${daysLeft} ngày` : 'Đã tới hạn'}
          </div>
          <span className="rounded-full bg-[var(--color-primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-primary)]">
            Mục tiêu: {nextCd.targetDate}
          </span>
        </div>
      ) : (
        <div className="flex h-full items-center justify-center text-xs text-[var(--color-muted-foreground)]">
          Chưa có mốc đếm ngược.
        </div>
      )}
    </WidgetShell>
  );
}
