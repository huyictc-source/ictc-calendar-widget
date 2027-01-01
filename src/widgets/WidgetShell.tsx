import React, { useEffect } from 'react';
import { GripHorizontal, Pin, X } from 'lucide-react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { api, isTauri } from '../lib/tauri';
import type { WidgetConfig } from '../types/models';

interface WidgetShellProps {
  title: string;
  widgetConfig?: WidgetConfig | null;
  accentColor?: string;
  children: React.ReactNode;
}

export function WidgetShell({
  title,
  widgetConfig,
  accentColor = 'var(--color-primary)',
  children,
}: WidgetShellProps) {
  useEffect(() => {
    document.documentElement.classList.add('widget-transparent');
    return () => document.documentElement.classList.remove('widget-transparent');
  }, []);

  const handleClose = async () => {
    if (widgetConfig) {
      await api.updateWidgetConfig({ ...widgetConfig, visible: false }).catch(() => {});
    }
    if (isTauri()) {
      await getCurrentWindow().hide().catch(() => {});
    }
  };

  return (
    <div
      style={{ opacity: widgetConfig?.opacity ?? 0.96 }}
      className="widget-glass flex h-screen w-screen flex-col overflow-hidden rounded-2xl text-[var(--color-foreground)]"
    >
      <div
        data-tauri-drag-region
        style={{ borderTop: `3px solid ${accentColor}` }}
        className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)]/75 px-3.5 py-2 select-none"
      >
        <div
          data-tauri-drag-region
          className="flex items-center gap-1.5 text-xs font-heading font-bold truncate"
        >
          <GripHorizontal
            aria-hidden="true"
            className="pointer-events-none h-3.5 w-3.5 text-[var(--color-muted-foreground)] shrink-0"
          />
          <span className="pointer-events-none truncate">{title}</span>
          {widgetConfig?.alwaysOnTop && (
            <Pin aria-hidden="true" className="pointer-events-none h-3 w-3 text-[var(--color-primary)] shrink-0" />
          )}
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Ẩn widget"
          className="rounded-lg p-1 text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-foreground)] transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex-1 overflow-auto p-3.5">{children}</div>
    </div>
  );
}
