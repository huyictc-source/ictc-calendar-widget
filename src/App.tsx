import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { listen } from '@tauri-apps/api/event';
import { AppShell, type HubTab, type ResolvedTheme } from './components/AppShell';
import { DailyBriefingBar } from './components/DailyBriefingBar';
import { OnboardingModal } from './components/OnboardingModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { Tet2027Overlay } from './components/Tet2027Overlay';
import { ToastStack, type ToastMessage } from './components/Toast';
import { QuickCaptureWindow } from './windows/QuickCaptureWindow';
import { api, isTauri } from './lib/tauri';
import type { ParsedQuickItem } from './lib/nlpVietnamese';
import type {
  AppSettings,
  CalendarEvent,
  LicenseStatusResponse,
  TaskItem,
  UpdateCheckResult,
} from './types/models';
import { CalendarView } from './views/CalendarView';
import { TasksView } from './views/TasksView';
import { AiAssistantView } from './views/AiAssistantView';
import { SyncView } from './views/SyncView';
import { WidgetsView } from './views/WidgetsView';
import { SettingsView } from './views/SettingsView';
import { DesktopWidgetRoute } from './widgets/DesktopWidgets';
import { AlarmPopupWindow } from './windows/AlarmPopupWindow';

function parseHashRoute() {
  const injected = (window as unknown as { __ICTC_ROUTE__?: string }).__ICTC_ROUTE__;
  const raw = injected || window.location.hash || '';
  const hash = raw.replace(/^#\/?/, '');
  const parts = hash.split('/').filter(Boolean);
  if (parts[0] === 'widget' && parts[1]) {
    return { kind: 'widget' as const, widgetType: parts[1], widgetId: parts[2] };
  }
  if (parts[0] === 'alarm') {
    return { kind: 'alarm' as const, alarmId: parts[1] };
  }
  if (parts[0] === 'quick-capture') {
    return { kind: 'quick-capture' as const };
  }
  return { kind: 'hub' as const };
}

export default function App() {
  const [route, setRoute] = useState(parseHashRoute);
  const [activeTab, setActiveTab] = useState<HubTab>('calendar');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [license, setLicense] = useState<LicenseStatusResponse | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [availableUpdate, setAvailableUpdate] = useState<UpdateCheckResult | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(
    () => typeof window !== 'undefined' && !localStorage.getItem('ictc_onboarded_v1'),
  );
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [settings, setSettings] = useState<AppSettings>({
    theme: 'tet2027',
    autostart: false,
    minimizeToTray: true,
    soundEnabled: true,
    defaultRemindMin: 15,
    updaterEndpoint: '',
    customOrgLogo: '',
  });

  const notify = useCallback((kind: 'success' | 'error', text: string) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.altKey) {
        const map: Record<string, HubTab> = {
          '1': 'calendar',
          '2': 'tasks',
          '3': 'ai',
          '4': 'sync',
          '5': 'widgets',
          '6': 'settings',
        };
        if (map[e.key]) {
          e.preventDefault();
          setActiveTab(map[e.key]);
        }
      } else if (!inInput && e.key === '?') {
        e.preventDefault();
        setShowShortcuts((v) => !v);
      } else if (e.key === 'Escape') {
        setShowShortcuts(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const refreshAll = useCallback(async () => {
    const [evs, tks, lic, set] = await Promise.all([
      api.listEvents(),
      api.listTasks(),
      api.getLicenseStatus(),
      api.getSettings(),
    ]);
    setEvents(evs);
    setTasks(tks);
    setLicense(lic);
    setSettings(set);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unlistenData: (() => void) | null = null;
    let unlistenUpdate: (() => void) | null = null;

    if (route.kind === 'hub') {
      refreshAll().catch(() => {});
      api.onDataChanged(() => {
        if (!cancelled) refreshAll().catch(() => {});
      }).then((fn) => {
        if (cancelled) fn();
        else unlistenData = fn;
      });
      if (isTauri()) {
        listen<UpdateCheckResult>('update-available', (ev) => {
          if (!cancelled) setAvailableUpdate(ev.payload);
        }).then((fn) => {
          if (cancelled) fn();
          else unlistenUpdate = fn;
        });
      }
    } else {
      // Secondary windows only need theme settings (avoids duplicating Hub IPC fetches)
      api.getSettings().then((s) => {
        if (!cancelled) setSettings(s);
      }).catch(() => {});
      api.onDataChanged(() => {
        api.getSettings().then((s) => {
          if (!cancelled) setSettings(s);
        }).catch(() => {});
      }).then((fn) => {
        if (cancelled) fn();
        else unlistenData = fn;
      });
    }

    return () => {
      cancelled = true;
      if (unlistenData) unlistenData();
      if (unlistenUpdate) unlistenUpdate();
    };
  }, [refreshAll, route.kind]);

  const systemDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const resolvedTheme: ResolvedTheme =
    settings.theme === 'tet2027'
      ? 'tet2027'
      : settings.theme === 'dark' || (settings.theme === 'system' && systemDark)
        ? 'dark'
        : 'light';

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
  }, [resolvedTheme]);

  if (route.kind === 'widget') {
    return (
      <DesktopWidgetRoute
        widgetType={route.widgetType}
        widgetId={route.widgetId}
      />
    );
  }

  if (route.kind === 'alarm') {
    return <AlarmPopupWindow alarmId={route.alarmId} />;
  }

  if (route.kind === 'quick-capture') {
    return <QuickCaptureWindow />;
  }

  const handleQuickAdd = async (parsed: ParsedQuickItem) => {
    const nowIso = new Date().toISOString();
    try {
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
        setActiveTab('tasks');
        notify('success', `Đã thêm đầu việc "${parsed.title}".`);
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
          remindBeforeMin: settings.defaultRemindMin,
          category: 'work',
          location: '',
          source: 'local',
          externalId: null,
          updatedAt: nowIso,
          deletedAt: null,
        });
        setActiveTab('calendar');
        notify('success', `Đã thêm sự kiện "${parsed.title}".`);
      }
      await refreshAll();
    } catch (err) {
      notify('error', String(err));
    }
  };

  const handleSaveSettings = async (next: AppSettings) => {
    setSettings(next);
    await api.saveSettings(next);
  };

  const pendingTaskCount = tasks.filter((t) => t.status !== 'done').length;

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        theme={resolvedTheme}
        onSelectTheme={(nextTheme) =>
          handleSaveSettings({
            ...settings,
            theme: nextTheme,
          })
        }
        license={license}
        customOrgLogo={settings.customOrgLogo}
        onQuickAdd={handleQuickAdd}
        onOpenHelp={() => setShowShortcuts(true)}
        pendingTaskCount={pendingTaskCount}
      >
        {availableUpdate?.available && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-teal-300 bg-teal-50 px-4 py-2.5 text-xs text-teal-950">
            <div className="flex items-center gap-2 font-medium">
              <Download className="h-4 w-4 text-teal-700" aria-hidden="true" />
              <span>
                Đã có bản cập nhật mới <strong>v{availableUpdate.latestVersion}</strong>!
              </span>
            </div>
            <button
              type="button"
              onClick={() => api.installUpdate()}
              className="rounded-lg bg-[var(--color-accent)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--color-accent-hover)]"
            >
              Cập nhật ngay
            </button>
          </div>
        )}

        {resolvedTheme === 'tet2027' && (
          <div className="hero-teal-gradient mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-white shadow-[var(--shadow-card)]">
            <div className="flex items-center gap-2.5 text-xs">
              <span className="rounded-full bg-amber-300 px-2.5 py-0.5 font-heading font-bold text-red-900">
                XUÂN 2027
              </span>
              <span className="font-heading font-bold tracking-wide">
                Chúc Mừng Năm Mới 2027 — Xuân Đinh Mùi • An Khang Thịnh Vượng & Vạn Sự Như Ý
              </span>
            </div>
            <span className="text-[11px] font-medium text-amber-200">
              ICTC Calendar Widget • Phiên bản Chào Xuân 2027
            </span>
          </div>
        )}

        {(activeTab === 'calendar' || activeTab === 'tasks') && (
          <DailyBriefingBar
            events={events}
            tasks={tasks}
            onRolledOver={async (count) => {
              await refreshAll();
              notify('success', `Đã dời ${count} việc tồn quá hạn sang hôm nay.`);
            }}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarView
            events={events}
            tasks={tasks}
            onRefresh={refreshAll}
            onNotify={notify}
          />
        )}
        {activeTab === 'tasks' && (
          <TasksView tasks={tasks} onRefresh={refreshAll} onNotify={notify} />
        )}
        {activeTab === 'ai' && (
          <AiAssistantView tasks={tasks} onRefresh={refreshAll} onNotify={notify} />
        )}
        {activeTab === 'sync' && (
          <SyncView license={license} onRefreshData={refreshAll} />
        )}
        {activeTab === 'widgets' && <WidgetsView license={license} />}
        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            license={license}
            onSettingsChanged={handleSaveSettings}
            onLicenseChanged={refreshAll}
            onDataRestored={refreshAll}
          />
        )}
      </AppShell>
      {resolvedTheme === 'tet2027' && <Tet2027Overlay />}
      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
      <OnboardingModal
        open={showOnboarding}
        onClose={() => {
          localStorage.setItem('ictc_onboarded_v1', '1');
          setShowOnboarding(false);
        }}
        onLoadDemo={async () => {
          try {
            const log = await api.runSync('ictc-demo-default');
            await refreshAll();
            notify('success', log.message || 'Đã nạp dữ liệu mẫu ICTC.');
          } catch (err) {
            notify('error', String(err));
          }
        }}
      />
      <ShortcutsModal open={showShortcuts} onClose={() => setShowShortcuts(false)} />
    </>
  );
}
