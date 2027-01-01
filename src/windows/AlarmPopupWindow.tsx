import { useEffect, useState } from 'react';
import { BellRing, Check, Clock, ExternalLink, Volume2, VolumeX, X } from 'lucide-react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { api, isTauri } from '../lib/tauri';
import { playAlarmChime } from '../lib/sound';
import type { AttachmentItem, DueAlarm } from '../types/models';

export function AlarmPopupWindow({ alarmId }: { alarmId?: string }) {
  const [alarm, setAlarm] = useState<DueAlarm | null>(null);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    document.documentElement.classList.add('widget-transparent');
    Promise.all([api.getPendingAlarms(), api.getSettings()])
      .then(([list, settings]) => {
        const found = list.find((a) => a.id === alarmId) ?? list[0] ?? null;
        setAlarm(found);
        if (found) {
          api.listAttachments(found.targetType, found.targetId).then(setAttachments).catch(() => {});
        }
        if (settings.soundEnabled && !muted) {
          playAlarmChime();
        }
      })
      .catch(() => {});
    return () => document.documentElement.classList.remove('widget-transparent');
  }, [alarmId]);

  const closeWin = async () => {
    if (isTauri()) {
      await getCurrentWindow().close().catch(() => {});
    }
  };

  if (!alarm) {
    return (
      <div className="widget-glass flex h-screen w-screen flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--color-border)] p-4 text-xs">
        <span>Không còn thông báo nhắc việc nào.</span>
        <button
          type="button"
          onClick={closeWin}
          className="rounded-lg bg-[var(--color-primary)] px-3 py-1.5 font-semibold text-white"
        >
          Đóng
        </button>
      </div>
    );
  }

  return (
    <div className="widget-glass flex h-screen w-screen flex-col justify-between overflow-hidden rounded-2xl border-2 border-[var(--color-accent)] p-4 text-[var(--color-foreground)]">
      <div data-tauri-drag-region className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-accent)] text-white shrink-0">
            <BellRing className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--color-accent)]">
                Nhắc việc ICTC
              </span>
              {alarm.source !== 'local' && (
                <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
                  ICTC
                </span>
              )}
            </div>
            <h1 className="font-heading text-sm font-bold leading-snug">{alarm.title}</h1>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label="Tắt/Bật âm thanh"
            className="rounded p-1 hover:bg-[var(--color-surface-muted)]"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={async () => {
              await api.dismissAlarm(alarm.id);
              await closeWin();
            }}
            aria-label="Đóng"
            className="rounded p-1 hover:bg-[var(--color-surface-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="my-2 rounded-md bg-[var(--color-background)] px-3 py-2 text-xs text-[var(--color-muted-foreground)] border border-[var(--color-border)]">
        <div>{alarm.subtitle}</div>
        <div className="mt-1 inline-flex items-center gap-1 font-semibold text-[var(--color-foreground)]">
          <Clock className="h-3.5 w-3.5 text-[var(--color-primary)]" /> {alarm.scheduledAt}
        </div>
        {attachments.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {attachments.slice(0, 3).map((att) => (
              <button
                key={att.id}
                type="button"
                onClick={() => api.openPathOrUrl(att.filePath).catch(() => {})}
                className="inline-flex items-center gap-1 rounded bg-[var(--color-surface)] border border-[var(--color-border)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-primary)] hover:underline"
              >
                <ExternalLink className="h-2.5 w-2.5" /> {att.fileName}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {[5, 15, 30].map((min) => (
            <button
              key={min}
              type="button"
              onClick={async () => {
                await api.snoozeAlarm(alarm.id, alarm.targetType, alarm.targetId, min);
                await closeWin();
              }}
              className="rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--color-surface-muted)]"
            >
              +{min}p
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={async () => {
            await api.completeAlarm(
              alarm.id,
              alarm.targetType,
              alarm.targetId,
              alarm.occurrenceKey,
            );
            await closeWin();
          }}
          className="inline-flex items-center gap-1 rounded-md bg-[var(--color-primary)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)]"
        >
          <Check className="h-3.5 w-3.5" /> Hoàn thành
        </button>
      </div>
    </div>
  );
}
