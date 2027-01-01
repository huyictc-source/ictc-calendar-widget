export interface LunarDate {
  day: number;
  month: number;
  year: number;
  isLeap: boolean;
  canChiDay: string;
  canChiMonth: string;
  canChiYear: string;
}

export interface DayCalendarInfo {
  solarDate: string;
  lunar: LunarDate;
  holidays: string[];
  isHoangDao: boolean;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  startAt: string;
  endAt: string | null;
  allDay: boolean;
  calendarType: 'solar' | 'lunar';
  lunarDay: number | null;
  lunarMonth: number | null;
  lunarLeap: boolean;
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  remindBeforeMin: number | null;
  category: string;
  location: string;
  source: 'local' | 'ictc_api' | 'ictc_ics' | 'ictc_demo';
  externalId: string | null;
  updatedAt: string;
  deletedAt: string | null;
}

export interface TaskChecklistItem {
  id: string;
  taskId: string;
  content: string;
  isDone: boolean;
  sortOrder: number;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'done';
  priority: 'p1' | 'p2' | 'p3' | 'p4';
  dueAt: string | null;
  remindAt: string | null;
  snoozedUntil: string | null;
  tags: string[];
  source: 'local' | 'ictc_api' | 'ictc_ics' | 'ictc_demo';
  externalId: string | null;
  completedAt: string | null;
  updatedAt: string;
  deletedAt: string | null;
  checklists: TaskChecklistItem[];
}

export interface StickyNote {
  id: string;
  title: string;
  content: string;
  color: string;
  pinnedWidget: boolean;
  updatedAt: string;
}

export interface CountdownItem {
  id: string;
  title: string;
  targetDate: string;
  calendarType: 'solar' | 'lunar';
  color: string;
  createdAt: string;
}

export interface WidgetConfig {
  widgetId: string;
  widgetType:
    | 'dynamic-pill'
    | 'calendar-day'
    | 'calendar-month'
    | 'today-hub'
    | 'sticky-note'
    | 'pomodoro'
    | 'countdown';
  title: string;
  visible: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  alwaysOnTop: boolean;
  locked: boolean;
  settingsJson: string;
}

export interface AttachmentItem {
  id: string;
  targetType: 'event' | 'task';
  targetId: string;
  fileName: string;
  filePath: string;
  createdAt: string;
}

export interface SyncSource {
  id: string;
  name: string;
  provider: 'ictc_api' | 'ictc_ics' | 'ictc_demo' | 'google_ics';
  endpointUrl: string;
  hasToken: boolean;
  authToken?: string;
  syncIntervalMin: number;
  enabled: boolean;
  lastSyncAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
}

export interface SyncLog {
  id: string;
  sourceId: string;
  startedAt: string;
  finishedAt: string;
  status: string;
  itemsPulled: number;
  itemsPushed: number;
  message: string;
}

export interface LicenseState {
  licenseKey: string;
  plan: 'free' | 'pro' | 'enterprise';
  holderName: string;
  orgName: string;
  expiresAt: string | null;
  activatedAt: string | null;
  verifiedOffline: boolean;
}

export interface PlanEntitlements {
  plan: 'free' | 'pro' | 'enterprise';
  maxWidgets: number;
  maxStickyNotes: number;
  allowIcsSync: boolean;
  allowIctcApi: boolean;
  allowOrgBranding: boolean;
  enterpriseUpdateChannel: boolean;
}

export interface LicenseStatusResponse {
  state: LicenseState;
  entitlements: PlanEntitlements;
  machineId: string;
  expired: boolean;
}

export interface AppSettings {
  theme: 'light' | 'dark' | 'system' | 'tet2027';
  autostart: boolean;
  minimizeToTray: boolean;
  soundEnabled: boolean;
  defaultRemindMin: number;
  updaterEndpoint: string;
  customOrgLogo: string;
}

export interface ImportSummary {
  eventsImported: number;
  tasksImported: number;
  notesImported: number;
  countdownsImported: number;
  skippedDuplicates: number;
}

export interface DueAlarm {
  id: string;
  targetType: 'event' | 'task';
  targetId: string;
  occurrenceKey: string;
  title: string;
  subtitle: string;
  scheduledAt: string;
  source: string;
}

export interface UpdateCheckResult {
  available: boolean;
  currentVersion: string;
  latestVersion: string | null;
  notes: string | null;
  channel: string;
  endpoint: string;
}

export interface FreeSlot {
  date: string;
  weekdayLabel: string;
  startTime: string;
  endTime: string;
  durationMin: number;
}

export interface WeeklyReportResponse {
  weekRange: string;
  totalEvents: number;
  ictcEvents: number;
  completedTasks: number;
  activeTasks: number;
  overdueTasks: number;
  markdown: string;
  usedLlm: boolean;
}
