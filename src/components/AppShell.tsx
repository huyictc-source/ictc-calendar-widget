import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  CalendarDays,
  CheckSquare,
  CloudCog,
  HelpCircle,
  LayoutGrid,
  Moon,
  Plus,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { LicenseStatusResponse } from '../types/models';
import { parseVietnameseQuickAdd, type ParsedQuickItem } from '../lib/nlpVietnamese';

export type HubTab = 'calendar' | 'tasks' | 'ai' | 'sync' | 'widgets' | 'settings';

export type ResolvedTheme = 'light' | 'dark' | 'tet2027';

interface AppShellProps {
  activeTab: HubTab;
  onSelectTab: (tab: HubTab) => void;
  theme: ResolvedTheme;
  onSelectTheme: (theme: ResolvedTheme) => void;
  license: LicenseStatusResponse | null;
  customOrgLogo: string;
  onQuickAdd: (parsed: ParsedQuickItem) => void;
  onOpenHelp?: () => void;
  pendingTaskCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: HubTab;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'calendar', label: 'Lịch Vạn Niên', desc: 'Dương & Âm lịch VN', icon: CalendarDays },
  { id: 'tasks', label: 'Nhắc Việc', desc: 'Đầu việc & Checklist', icon: CheckSquare },
  { id: 'ai', label: 'Trợ lý AI ICTC', desc: 'Báo cáo tuần & Giờ rảnh', icon: Bot },
  { id: 'sync', label: 'Kết nối ICTC', desc: 'ICTC API & Gmail', icon: CloudCog },
  { id: 'widgets', label: 'Desktop Widgets', desc: '7 tiện ích nổi', icon: LayoutGrid },
  { id: 'settings', label: 'Cài đặt & Bản quyền', desc: 'License & Update', icon: Settings },
];

export function AppShell({
  activeTab,
  onSelectTab,
  theme,
  onSelectTheme,
  license,
  customOrgLogo,
  onQuickAdd,
  onOpenHelp,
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

  const now = new Date();
  const weekdays = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--color-background)] text-[var(--color-foreground)]">
      {/* Sidebar */}
      <aside className="flex w-64 shrink-0 flex-col border-r border-[var(--color-border)] bg-[var(--color-surface)]">
        {/* Brand Header */}
        <div className="flex items-center gap-3 px-4 pt-4 pb-3">
          {customOrgLogo && license?.entitlements.allowOrgBranding ? (
            <img
              src={customOrgLogo}
              alt={orgName}
              className="h-10 w-10 rounded-xl border border-[var(--color-border)] object-contain bg-white p-1 shadow-[var(--shadow-xs)]"
            />
          ) : (
            <img
              src="/app-icon.png"
              alt="ICTC Calendar Widget"
              className="h-10 w-10 shrink-0 rounded-xl shadow-[var(--shadow-xs)]"
            />
          )}
          <div className="min-w-0">
            <div className="truncate font-heading text-sm font-bold leading-tight">
              {orgName}
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <span
                className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  plan === 'enterprise'
                    ? 'bg-teal-600 text-white'
                    : plan === 'pro'
                      ? 'bg-orange-500 text-white'
                      : 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                }`}
              >
                {plan === 'enterprise' ? 'Enterprise' : plan.toUpperCase()}
              </span>
              <span className="text-[11px] text-[var(--color-muted-foreground)]">v2.0.0</span>
            </div>
          </div>
        </div>

        {/* Today Mini Pill */}
        <div className="mx-3 mb-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-primary)]">
            {weekdays[now.getDay()]}
          </div>
          <div className="mt-0.5 font-heading text-xs font-bold">
            Ngày {now.getDate()} tháng {now.getMonth() + 1}, {now.getFullYear()}
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 px-3 py-1" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`group relative flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition-all duration-150 ${
                  active
                    ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)] shadow-[var(--shadow-xs)]'
                    : 'text-[var(--color-foreground)] hover:bg-[var(--color-surface-muted)]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                      active ? '' : 'text-[var(--color-muted-foreground)] group-hover:text-[var(--color-primary)]'
                    }`}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold leading-tight">
                      {item.label}
                    </span>
                    <span
                      className={`block truncate text-[10px] mt-0.5 ${
                        active ? 'opacity-80' : 'text-[var(--color-muted-foreground)]'
                      }`}
                    >
                      {item.desc}
                    </span>
                  </span>
                </span>
                {item.id === 'tasks' && pendingTaskCount > 0 && (
                  <span
                    className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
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

        {/* Theme Switcher & Shortcuts Footer */}
        <div className="border-t border-[var(--color-border)] p-3 space-y-2">
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-[11px]">
            <button
              type="button"
              onClick={() => onSelectTheme('tet2027')}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold transition-colors ${
                theme === 'tet2027'
                  ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)] shadow-[var(--shadow-xs)]'
                  : 'text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
              }`}
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              <span>Xuân 27</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTheme('light')}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold transition-colors ${
                theme === 'light'
                  ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-[var(--shadow-xs)]'
                  : 'text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
              }`}
            >
              <Sun className="h-3 w-3" aria-hidden="true" />
              <span>Sáng</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTheme('dark')}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold transition-colors ${
                theme === 'dark'
                  ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-[var(--shadow-xs)]'
                  : 'text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
              }`}
            >
              <Moon className="h-3 w-3" aria-hidden="true" />
              <span>Tối</span>
            </button>
          </div>
          {onOpenHelp && (
            <button
              type="button"
              onClick={onOpenHelp}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg py-1 text-[11px] font-medium text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-foreground)] transition-colors"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Phím tắt & Hướng dẫn (?)</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Global NLP Command Bar */}
        <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur px-6 py-3">
          <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
            <div className="relative flex-1">
              <Sparkles
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-primary)]"
              />
              <input
                ref={inputRef}
                type="text"
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                placeholder='Nhập nhanh tiếng Việt: "Họp giao ban ICTC 9h sáng mai" hoặc "Nộp báo cáo 17h thứ 6 gấp"...'
                className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] py-2.5 pl-10 pr-16 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] transition-colors focus:border-[var(--color-primary)] focus:bg-[var(--color-surface)] focus:outline-none"
              />
              <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-muted-foreground)]">
                Ctrl K
              </kbd>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--color-on-accent)] shadow-[var(--shadow-xs)] hover:bg-[var(--color-accent-hover)] active:opacity-90 transition-colors duration-150"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Thêm nhanh</span>
            </button>
          </form>

          {preview && (
            <div className="animate-fade-in mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-[var(--color-background)] px-3 py-1.5 text-xs text-[var(--color-muted-foreground)] border border-[var(--color-border)]">
              <span className="rounded-md bg-[var(--color-primary-soft)] px-2 py-0.5 font-semibold text-[var(--color-primary)]">
                {preview.kind === 'task' ? 'Đầu việc' : 'Sự kiện'}
              </span>
              <span>
                <strong className="text-[var(--color-foreground)]">{preview.title}</strong>
              </span>
              <span>•</span>
              <span>
                {preview.calendarType === 'lunar'
                  ? `Âm lịch ${preview.lunarDay}/${preview.lunarMonth}`
                  : `Ngày ${preview.date}`}{' '}
                lúc <strong>{preview.time}</strong>
              </span>
              {preview.priority === 'p1' && (
                <span className="rounded-md bg-red-100 px-2 py-0.5 font-bold text-red-700">
                  Ưu tiên P1
                </span>
              )}
            </div>
          )}
        </header>

        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}
