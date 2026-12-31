import React, { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, Sparkles, X } from 'lucide-react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { api, isTauri } from '../lib/tauri';
import { parseVietnameseQuickAdd } from '../lib/nlpVietnamese';

export function QuickCaptureWindow() {
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.documentElement.classList.add('widget-transparent');
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isTauri()) getCurrentWindow().hide().catch(() => {});
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('widget-transparent');
    };
  }, []);

  const preview = text.trim() ? parseVietnameseQuickAdd(text) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const parsed = parseVietnameseQuickAdd(text);
    const nowIso = new Date().toISOString();
    if (parsed.kind === 'task') {
      await api.upsertTask({
        id: crypto.randomUUID(),
        title: parsed.title,
        description: '',
        status: 'todo',
        priority: parsed.priority,
        dueAt: `${parsed.date}T${parsed.time}:00`,
        remindAt: `${parsed.date}T${parsed.time}:00`,
        snoozedUntil: null,
        tags: [],
        source: 'local',
        externalId: null,
        completedAt: null,
        updatedAt: nowIso,
        deletedAt: null,
        checklists: [],
      });
    } else {
      await api.upsertEvent({
        id: crypto.randomUUID(),
        title: parsed.title,
        description: '',
        startAt: `${parsed.date}T${parsed.time}:00`,
        endAt: null,
        allDay: false,
        calendarType: parsed.calendarType,
        lunarDay: parsed.lunarDay ?? null,
        lunarMonth: parsed.lunarMonth ?? null,
        lunarLeap: false,
        recurrence: parsed.calendarType === 'lunar' ? 'yearly' : 'none',
        remindBeforeMin: 15,
        category: 'work',
        location: '',
        source: 'local',
        externalId: null,
        updatedAt: nowIso,
        deletedAt: null,
      });
    }
    setText('');
    if (isTauri()) {
      await getCurrentWindow().hide().catch(() => {});
    }
  };

  return (
    <div className="widget-glass flex h-screen w-screen flex-col justify-between overflow-hidden rounded-2xl border-2 border-[var(--color-primary)] p-3.5 text-[var(--color-foreground)]">
      <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary)] text-white">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </div>
        <input
          ref={inputRef}
          autoFocus
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='Nhập nhanh (VD: "Họp ICTC 9h sáng mai" hoặc "Nộp báo cáo 17h gấp")...'
          className="flex-1 bg-transparent text-sm font-medium text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 rounded-xl bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--color-accent-hover)]"
        >
          <span>Lưu</span>
          <CornerDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Đóng"
          onClick={() => isTauri() && getCurrentWindow().hide().catch(() => {})}
          className="rounded-lg p-1 text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-muted)]"
        >
          <X className="h-4 w-4" />
        </button>
      </form>

      <div className="mt-2 flex items-center justify-between border-t border-[var(--color-border)] pt-2 text-[11px] text-[var(--color-muted-foreground)]">
        {preview ? (
          <div className="flex items-center gap-2 truncate">
            <span className="rounded bg-[var(--color-primary-soft)] px-1.5 py-0.5 font-bold text-[var(--color-primary)]">
              {preview.kind === 'task' ? 'Đầu việc' : 'Sự kiện'}
            </span>
            <strong className="truncate text-[var(--color-foreground)]">{preview.title}</strong>
            <span>•</span>
            <span>
              {preview.calendarType === 'lunar'
                ? `Âm ${preview.lunarDay}/${preview.lunarMonth}`
                : preview.date}{' '}
              {preview.time}
            </span>
          </div>
        ) : (
          <span>Phím tắt toàn Windows: Ctrl + Shift + Space • Nhấn Esc để ẩn</span>
        )}
      </div>
    </div>
  );
}
