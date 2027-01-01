import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type {
  AppSettings,
  AttachmentItem,
  CalendarEvent,
  CountdownItem,
  DayCalendarInfo,
  DueAlarm,
  FreeSlot,
  ImportSummary,
  LicenseStatusResponse,
  StickyNote,
  SyncLog,
  SyncSource,
  TaskItem,
  UpdateCheckResult,
  WeeklyReportResponse,
  WidgetConfig,
} from '../types/models';

export const isTauri = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

function fallbackDays(year: number, month: number): DayCalendarInfo[] {
  const daysInMonth = new Date(year, month, 0).getDate();
  const out: DayCalendarInfo[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const pad = (n: number) => String(n).padStart(2, '0');
    out.push({
      solarDate: `${year}-${pad(month)}-${pad(d)}`,
      lunar: {
        day: ((d + 10) % 29) + 1,
        month,
        year,
        isLeap: false,
        canChiDay: 'Giáp Tý',
        canChiMonth: 'Canh Tý',
        canChiYear: 'Bính Ngọ',
      },
      holidays: [],
      isHoangDao: d % 2 === 1,
    });
  }
  return out;
}

export const api = {
  // Lunar
  getLunarMonth: (year: number, month: number): Promise<DayCalendarInfo[]> =>
    isTauri()
      ? invoke('cmd_get_lunar_month', { year, month })
      : Promise.resolve(fallbackDays(year, month)),

  getLunarDay: (date: string): Promise<DayCalendarInfo> =>
    isTauri()
      ? invoke('cmd_get_lunar_day', { date })
      : Promise.resolve(fallbackDays(Number(date.slice(0, 4)), Number(date.slice(5, 7)))[Number(date.slice(8, 10)) - 1]),

  lunarToSolar: (day: number, month: number, year: number, isLeap: boolean): Promise<string> =>
    isTauri()
      ? invoke('cmd_lunar_to_solar', { day, month, year, isLeap })
      : Promise.resolve(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`),

  // Events
  listEvents: (): Promise<CalendarEvent[]> =>
    isTauri() ? invoke('cmd_list_events') : Promise.resolve([]),
  upsertEvent: (event: CalendarEvent): Promise<void> =>
    isTauri() ? invoke('cmd_upsert_event', { event }) : Promise.resolve(),
  deleteEvent: (id: string): Promise<void> =>
    isTauri() ? invoke('cmd_delete_event', { id }) : Promise.resolve(),

  // Tasks
  listTasks: (): Promise<TaskItem[]> =>
    isTauri() ? invoke('cmd_list_tasks') : Promise.resolve([]),
  upsertTask: (task: TaskItem): Promise<void> =>
    isTauri() ? invoke('cmd_upsert_task', { task }) : Promise.resolve(),
  deleteTask: (id: string): Promise<void> =>
    isTauri() ? invoke('cmd_delete_task', { id }) : Promise.resolve(),

  // Notes & Countdowns
  listNotes: (): Promise<StickyNote[]> =>
    isTauri() ? invoke('cmd_list_notes') : Promise.resolve([]),
  upsertNote: (note: StickyNote): Promise<void> =>
    isTauri() ? invoke('cmd_upsert_note', { note }) : Promise.resolve(),
  deleteNote: (id: string): Promise<void> =>
    isTauri() ? invoke('cmd_delete_note', { id }) : Promise.resolve(),

  listCountdowns: (): Promise<CountdownItem[]> =>
    isTauri() ? invoke('cmd_list_countdowns') : Promise.resolve([]),
  upsertCountdown: (item: CountdownItem): Promise<void> =>
    isTauri() ? invoke('cmd_upsert_countdown', { item }) : Promise.resolve(),
  deleteCountdown: (id: string): Promise<void> =>
    isTauri() ? invoke('cmd_delete_countdown', { id }) : Promise.resolve(),

  // Widgets
  listWidgets: (): Promise<WidgetConfig[]> =>
    isTauri() ? invoke('cmd_list_widgets') : Promise.resolve([]),
  updateWidgetConfig: (config: WidgetConfig): Promise<void> =>
    isTauri() ? invoke('cmd_update_widget_config', { config }) : Promise.resolve(),

  // ICTC Sync
  listSyncSources: (): Promise<SyncSource[]> =>
    isTauri() ? invoke('cmd_list_sync_sources') : Promise.resolve([]),
  upsertSyncSource: (source: SyncSource): Promise<void> =>
    isTauri() ? invoke('cmd_upsert_sync_source', { source }) : Promise.resolve(),
  deleteSyncSource: (id: string): Promise<void> =>
    isTauri() ? invoke('cmd_delete_sync_source', { id }) : Promise.resolve(),
  runSync: (sourceId: string): Promise<SyncLog> =>
    invoke('cmd_run_sync', { sourceId }),
  listSyncLogs: (): Promise<SyncLog[]> =>
    isTauri() ? invoke('cmd_list_sync_logs') : Promise.resolve([]),

  // License
  getLicenseStatus: (): Promise<LicenseStatusResponse> =>
    isTauri()
      ? invoke('cmd_get_license_status')
      : Promise.resolve({
          state: {
            licenseKey: '',
            plan: 'free',
            holderName: 'Người dùng cá nhân',
            orgName: '',
            expiresAt: null,
            activatedAt: null,
            verifiedOffline: false,
          },
          entitlements: {
            plan: 'free',
            maxWidgets: 2,
            maxStickyNotes: 1,
            allowIcsSync: false,
            allowIctcApi: false,
            allowOrgBranding: false,
            enterpriseUpdateChannel: false,
          },
          machineId: 'ICTC-DEV-00-00',
          expired: false,
        }),
  activateLicense: (key: string): Promise<LicenseStatusResponse> =>
    invoke('cmd_activate_license', { key }),
  clearLicense: (): Promise<LicenseStatusResponse> =>
    invoke('cmd_clear_license'),

  // Settings & Backup
  getSettings: (): Promise<AppSettings> =>
    isTauri()
      ? invoke('cmd_get_settings')
      : Promise.resolve({
          theme: 'light',
          autostart: false,
          minimizeToTray: true,
          soundEnabled: true,
          defaultRemindMin: 15,
          updaterEndpoint: '',
          customOrgLogo: '',
        }),
  saveSettings: (settings: AppSettings): Promise<void> =>
    isTauri() ? invoke('cmd_save_settings', { settings }) : Promise.resolve(),
  exportBackupJson: (): Promise<string> => invoke('cmd_export_backup_json'),
  importBackupJson: (json: string): Promise<ImportSummary> =>
    invoke('cmd_import_backup_json', { json }),
  exportEventsIcs: (): Promise<string> => invoke('cmd_export_events_ics'),
  writeTextFile: (path: string, content: string): Promise<void> =>
    invoke('cmd_write_text_file', { path, content }),

  // Attachments & v1.1 Pro features
  listAttachments: (targetType: 'event' | 'task', targetId: string): Promise<AttachmentItem[]> =>
    isTauri() ? invoke('cmd_list_attachments', { targetType, targetId }) : Promise.resolve([]),
  addAttachment: (item: AttachmentItem): Promise<void> =>
    isTauri() ? invoke('cmd_add_attachment', { item }) : Promise.resolve(),
  deleteAttachment: (id: string): Promise<void> =>
    isTauri() ? invoke('cmd_delete_attachment', { id }) : Promise.resolve(),
  rolloverOverdueTasks: (): Promise<number> =>
    isTauri() ? invoke('cmd_rollover_overdue_tasks') : Promise.resolve(0),
  openPathOrUrl: (target: string): Promise<void> =>
    isTauri()
      ? invoke('cmd_open_path_or_url', { target })
      : (window.open(target, '_blank'), Promise.resolve()),
  toggleQuickCapture: (): Promise<void> =>
    isTauri() ? invoke('cmd_toggle_quick_capture') : Promise.resolve(),

  // Alarms
  getPendingAlarms: (): Promise<DueAlarm[]> =>
    isTauri() ? invoke('cmd_get_pending_alarms') : Promise.resolve([]),
  snoozeAlarm: (
    alarmId: string,
    targetType: string,
    targetId: string,
    minutes: number,
  ): Promise<void> =>
    invoke('cmd_snooze_alarm', { alarmId, targetType, targetId, minutes }),
  completeAlarm: (
    alarmId: string,
    targetType: string,
    targetId: string,
    occurrenceKey: string,
  ): Promise<void> =>
    invoke('cmd_complete_alarm', { alarmId, targetType, targetId, occurrenceKey }),
  dismissAlarm: (alarmId: string): Promise<void> =>
    invoke('cmd_dismiss_alarm', { alarmId }),
  testAlarm: (): Promise<void> => invoke('cmd_test_alarm'),

  // Updater
  checkUpdate: (): Promise<UpdateCheckResult> => invoke('cmd_check_update'),
  installUpdate: (): Promise<void> => invoke('cmd_install_update'),

  // AI & Smart Scheduling (v2.0)
  findFreeSlots: (minDurationMin = 60): Promise<FreeSlot[]> =>
    isTauri() ? invoke('cmd_find_free_slots', { minDurationMin }) : Promise.resolve([]),
  generateWeeklyReport: (
    aiEndpoint?: string,
    aiApiKey?: string,
    aiModel?: string,
  ): Promise<WeeklyReportResponse> =>
    invoke('cmd_generate_weekly_report', {
      aiEndpoint: aiEndpoint || null,
      aiApiKey: aiApiKey || null,
      aiModel: aiModel || null,
    }),

  onDataChanged: (cb: () => void): Promise<() => void> =>
    isTauri() ? listen('data-changed', () => cb()) : Promise.resolve(() => {}),
};
