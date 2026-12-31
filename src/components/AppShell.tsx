import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  CloudCog,
  LayoutGrid,
  Moon,
  Plus,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { LicenseStatusResponse } from '../types/models';
import { parseVietnameseQuickAdd, type ParsedQuickItem } from '../lib/nlpVietnamese';

export type HubTab = 'calendar' | 'tasks' | 'sync' | 'widgets' | 'settings';

interface AppShellProps {
  activeTab: HubTab;
  onSelectTab: (tab: HubTab) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  license: LicenseStatusResponse | null;
  customOrgLogo: string;
  onQuickAdd: (parsed: ParsedQuickItem) => void;
  pendingTaskCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: HubTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'calendar', label: 'Lịch Vạn Niên', icon: CalendarDays },
  { id: 'tasks', label: 'Nhắc Việc', icon: CheckSquare },
  { id: 'sync', label: 'Kết nối ICTC', icon: CloudCog },
  { id: 'widgets', label: 'Desktop Widgets', icon: LayoutGrid },
  { id: 'settings', label: 'Cài đặt & Bản quyền', icon: Settings },
];

export function AppShell({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  license,
  customOrgLogo,
  onQuickAdd,
  pendingTaskCount,
  children,
}: AppShellProps) {
  const [quickText, setQuickText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const preview = quickText.trim() ? parseVietnameseQuickAdd(quickText) : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickText.trim()) return;
    onQuickAdd(parseVietnameseQuickAdd(quickText));
    setQuickText('');
  };

  const plan = license?.state.plan ?? 'free';
  const orgName =
    license?.entitlements.allowOrgBranding && license.state.orgName
      ? license.state.orgName
      : 'ICTC Calendar Widget';

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--color-background)] text-[var(--color-foreground)]">
      {/* Sidebar */}
      <aside className="flex w-60 shrink-0 flex-col border-r border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="flex items-center gap-3 border-b border-[var(--color-border)] px-4 py-4">
          {customOrgLogo && license?.entitlements.allowOrgBranding ? (
            <img
              src={customOrgLogo}
              alt={orgName}
              className="h-9 w-9 rounded-lg border border-[var(--color-border)] object-contain bg-white p-0.5"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary)] text-[var(--color-on-primary)] font-heading font-bold text-sm">
              IC
            </div>
          )}
          <div className="min-w-0">
            <div className="truncate font-heading text-sm font-bold leading-tight">
              {orgName}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide bg-[var(--color-surface-muted)] text-[var(--color-primary)]">
                {plan === 'enterprise' ? 'ICTC Enterprise' : plan.toUpperCase()}
              </span>
              <span className="text-[11px] text-[var(--color-muted-foreground)]">v1.0.0</span>
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
                  active
                    ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]'
                    : 'text-[var(--color-foreground)] hover:bg-[var(--color-surface-muted)]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'tasks' && pendingTaskCount > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                    }`}
                  >
                    {pendingTaskCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[var(--color-border)] p-3 flex items-center justify-between">
          <span className="text-xs text-[var(--color-muted-foreground)]">Giao diện</span>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Chuyển chế độ Sáng / Tối"
            className="flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--color-surface-muted)] transition-colors duration-150"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span>Sáng</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                <span>Tối</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Global Quick-Add NLP Header */}
        <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-3">
          <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
            <div className="relative flex-1">
              <Sparkles className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-primary)]" />
              <input
                ref={inputRef}
                type="text"
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                placeholder='Nhập nhanh (Ctrl+K): "Họp giao ban ICTC 9h sáng mai" hoặc "Nộp báo cáo 17h thứ 6 gấp"...'
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] py-2 pl-9 pr-3 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-3.5 py-2 text-sm font-semibold text-[var(--color-on-accent)] hover:bg-[var(--color-accent-hover)] transition-colors duration-150"
            >
              <Plus className="h-4 w-4" />
              <span>Thêm nhanh</span>
            </button>
          </form>
          {preview && (
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
              <span className="rounded bg-[var(--color-surface-muted)] px-1.5 py-0.5 font-medium text-[var(--color-primary)]">
                {preview.kind === 'task' ? 'Đầu việc' : 'Sự kiện'}
              </span>
              <span>Tiêu đề: <strong className="text-[var(--color-foreground)]">{preview.title}</strong></span>
              <span>•</span>
              <span>
                {preview.calendarType === 'lunar'
                  ? `Âm lịch ${preview.lunarDay}/${preview.lunarMonth}`
                  : `Ngày ${preview.date}`} lúc {preview.time}
              </span>
              {preview.priority === 'p1' && (
                <span className="rounded bg-red-100 px-1.5 py-0.5 font-semibold text-red-700">
                  Ưu tiên cao (P1)
                </span>
              )}
            </div>
          )}
        </header>

        <main className="flex-1 overflow-auto p-5">{children}</main>
      </div>
    </div>
  );
}
