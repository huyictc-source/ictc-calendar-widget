import { ArrowRightCircle, CalendarCheck2, Flame, Sparkles, Video } from 'lucide-react';
import { api } from '../lib/tauri';
import type { CalendarEvent, TaskItem } from '../types/models';

interface DailyBriefingBarProps {
  events: CalendarEvent[];
  tasks: TaskItem[];
  onRolledOver: (count: number) => Promise<void>;
}

export function extractMeetingUrl(ev: CalendarEvent): string | null {
  const hay = `${ev.location} ${ev.description}`;
  const m = hay.match(/https?:\/\/[^\s)]+/i);
  return m ? m[0] : null;
}

export function DailyBriefingBar({ events, tasks, onRolledOver }: DailyBriefingBarProps) {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const todayYmd = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const todayEvents = events.filter((e) => e.startAt.startsWith(todayYmd));
  const nextMeetingWithLink = todayEvents.find((e) => extractMeetingUrl(e) !== null);
  const overdueTasks = tasks.filter(
    (t) => t.status !== 'done' && t.dueAt && t.dueAt.slice(0, 10) < todayYmd,
  );
  const urgentToday = tasks.filter(
    (t) => t.status !== 'done' && t.priority === 'p1',
  );

  const hour = d.getHours();
  const greeting =
    hour < 12 ? 'Chào buổi sáng' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 shadow-[var(--shadow-xs)]">
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="font-heading text-xs font-bold">{greeting} — Bản tin ICTC hôm nay</div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--color-muted-foreground)]">
              <span className="inline-flex items-center gap-1">
                <CalendarCheck2 className="h-3 w-3 text-[var(--color-primary)]" aria-hidden="true" />
                <strong>{todayEvents.length}</strong> lịch hôm nay
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Flame className="h-3 w-3 text-[var(--color-accent)]" aria-hidden="true" />
                <strong>{urgentToday.length}</strong> việc ưu tiên P1
              </span>
              {overdueTasks.length > 0 && (
                <>
                  <span>•</span>
                  <span className="font-semibold text-red-600">
                    {overdueTasks.length} việc tồn quá hạn
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {nextMeetingWithLink && (
          <button
            type="button"
            onClick={() => {
              const url = extractMeetingUrl(nextMeetingWithLink);
              if (url) api.openPathOrUrl(url).catch(() => {});
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)] transition-colors"
          >
            <Video className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Vào họp: {nextMeetingWithLink.title.slice(0, 24)}</span>
          </button>
        )}

        {overdueTasks.length > 0 && (
          <button
            type="button"
            onClick={async () => {
              const n = await api.rolloverOverdueTasks();
              await onRolledOver(n);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-accent)]/50 bg-[var(--color-accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--color-accent)] hover:opacity-90 transition-opacity"
          >
            <ArrowRightCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Dời {overdueTasks.length} việc tồn sang hôm nay</span>
          </button>
        )}
      </div>
    </div>
  );
}
