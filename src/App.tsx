import { useCallback, useEffect, useState } from 'react';
import { AppShell, type HubTab } from './components/AppShell';
import { api } from './lib/tauri';
import type { ParsedQuickItem } from './lib/nlpVietnamese';
import type {
  AppSettings,
  CalendarEvent,
  LicenseStatusResponse,
  TaskItem,
} from './types/models';
import { CalendarView } from './views/CalendarView';
import { TasksView } from './views/TasksView';
import { SyncView } from './views/SyncView';
import { WidgetsView } from './views/WidgetsView';
import { SettingsView } from './views/SettingsView';
import { DesktopWidgetRoute } from './widgets/DesktopWidgets';
import { AlarmPopupWindow } from './windows/AlarmPopupWindow';

function parseHashRoute() {
  const hash = window.location.hash.replace(/^#\/?/, '');
  const parts = hash.split('/').filter(Boolean);
  if (parts[0] === 'widget' && parts[1]) {
    return { kind: 'widget' as const, widgetType: parts[1], widgetId: parts[2] };
  }
  if (parts[0] === 'alarm') {
    return { kind: 'alarm' as const, alarmId: parts[1] };
  }
  return { kind: 'hub' as const };
}

export default function App() {
  const [route, setRoute] = useState(parseHashRoute);
  const [activeTab, setActiveTab] = useState<HubTab>('calendar');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [license, setLicense] = useState<LicenseStatusResponse | null>(null);
  const [settings, setSettings] = useState<AppSettings>({
    theme: 'light',
    autostart: false,
    minimizeToTray: true,
    soundEnabled: true,
    defaultRemindMin: 15,
    updaterEndpoint: '',
    customOrgLogo: '',
  });

  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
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
    refreshAll().catch(() => {});
    let unlisten: (() => void) | null = null;
    api.onDataChanged(() => {
      refreshAll().catch(() => {});
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [refreshAll]);

  const systemDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const resolvedTheme: 'light' | 'dark' =
    settings.theme === 'dark' || (settings.theme === 'system' && systemDark)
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

  const handleQuickAdd = async (parsed: ParsedQuickItem) => {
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
      setActiveTab('tasks');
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
    }
    await refreshAll();
  };

  const handleSaveSettings = async (next: AppSettings) => {
    setSettings(next);
    await api.saveSettings(next);
  };

  const pendingTaskCount = tasks.filter((t) => t.status !== 'done').length;

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      theme={resolvedTheme}
      onToggleTheme={() =>
        handleSaveSettings({
          ...settings,
          theme: resolvedTheme === 'dark' ? 'light' : 'dark',
        })
      }
      license={license}
      customOrgLogo={settings.customOrgLogo}
      onQuickAdd={handleQuickAdd}
      pendingTaskCount={pendingTaskCount}
    >
      {activeTab === 'calendar' && (
        <CalendarView events={events} tasks={tasks} onRefresh={refreshAll} />
      )}
      {activeTab === 'tasks' && (
        <TasksView tasks={tasks} onRefresh={refreshAll} />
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
  );
}
