use crate::models::*;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::Mutex;

pub struct Database {
    pub conn: Mutex<Connection>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupPayload {
    version: u32,
    exported_at: String,
    events: Vec<CalendarEvent>,
    tasks: Vec<TaskItem>,
    notes: Vec<StickyNote>,
    countdowns: Vec<CountdownItem>,
}

impl Database {
    pub fn open<P: AsRef<Path>>(path: P) -> Result<Self, String> {
        let conn = Connection::open(path).map_err(|e| format!("Cannot open DB: {e}"))?;
        let db = Self {
            conn: Mutex::new(conn),
        };
        db.migrate()?;
        Ok(db)
    }

    pub fn open_in_memory() -> Result<Self, String> {
        let conn = Connection::open_in_memory().map_err(|e| format!("In-memory DB error: {e}"))?;
        let db = Self {
            conn: Mutex::new(conn),
        };
        db.migrate()?;
        Ok(db)
    }

    fn migrate(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        conn.execute_batch(
            "
            PRAGMA foreign_keys = ON;
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version INTEGER PRIMARY KEY,
                applied_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS events (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                start_at TEXT NOT NULL,
                end_at TEXT,
                all_day INTEGER NOT NULL DEFAULT 0,
                calendar_type TEXT NOT NULL DEFAULT 'solar',
                lunar_day INTEGER,
                lunar_month INTEGER,
                lunar_leap INTEGER NOT NULL DEFAULT 0,
                recurrence TEXT NOT NULL DEFAULT 'none',
                remind_before_min INTEGER,
                category TEXT NOT NULL DEFAULT 'general',
                location TEXT NOT NULL DEFAULT '',
                source TEXT NOT NULL DEFAULT 'local',
                external_id TEXT,
                updated_at TEXT NOT NULL,
                deleted_at TEXT
            );

            CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'todo',
                priority TEXT NOT NULL DEFAULT 'p2',
                due_at TEXT,
                remind_at TEXT,
                snoozed_until TEXT,
                tags_json TEXT NOT NULL DEFAULT '[]',
                source TEXT NOT NULL DEFAULT 'local',
                external_id TEXT,
                completed_at TEXT,
                updated_at TEXT NOT NULL,
                deleted_at TEXT
            );

            CREATE TABLE IF NOT EXISTS task_checklists (
                id TEXT PRIMARY KEY,
                task_id TEXT NOT NULL,
                content TEXT NOT NULL,
                is_done INTEGER NOT NULL DEFAULT 0,
                sort_order INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS notes (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                content TEXT NOT NULL DEFAULT '',
                color TEXT NOT NULL DEFAULT '#FEF3C7',
                pinned_widget INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS countdowns (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                target_date TEXT NOT NULL,
                calendar_type TEXT NOT NULL DEFAULT 'solar',
                color TEXT NOT NULL DEFAULT '#0D9488',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS reminder_logs (
                id TEXT PRIMARY KEY,
                target_type TEXT NOT NULL,
                target_id TEXT NOT NULL,
                occurrence_key TEXT NOT NULL,
                status TEXT NOT NULL,
                fired_at TEXT NOT NULL,
                snoozed_until TEXT,
                UNIQUE(target_type, target_id, occurrence_key)
            );

            CREATE TABLE IF NOT EXISTS sync_sources (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                provider TEXT NOT NULL,
                endpoint_url TEXT NOT NULL DEFAULT '',
                auth_token_enc TEXT NOT NULL DEFAULT '',
                sync_interval_min INTEGER NOT NULL DEFAULT 15,
                enabled INTEGER NOT NULL DEFAULT 1,
                last_sync_at TEXT,
                last_status TEXT,
                last_error TEXT
            );

            CREATE TABLE IF NOT EXISTS sync_logs (
                id TEXT PRIMARY KEY,
                source_id TEXT NOT NULL,
                started_at TEXT NOT NULL,
                finished_at TEXT NOT NULL,
                status TEXT NOT NULL,
                items_pulled INTEGER NOT NULL DEFAULT 0,
                items_pushed INTEGER NOT NULL DEFAULT 0,
                message TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS widget_configs (
                widget_id TEXT PRIMARY KEY,
                widget_type TEXT NOT NULL,
                title TEXT NOT NULL,
                visible INTEGER NOT NULL DEFAULT 0,
                x INTEGER NOT NULL DEFAULT 80,
                y INTEGER NOT NULL DEFAULT 80,
                width INTEGER NOT NULL DEFAULT 320,
                height INTEGER NOT NULL DEFAULT 340,
                opacity REAL NOT NULL DEFAULT 0.95,
                always_on_top INTEGER NOT NULL DEFAULT 0,
                locked INTEGER NOT NULL DEFAULT 0,
                settings_json TEXT NOT NULL DEFAULT '{}'
            );

            CREATE TABLE IF NOT EXISTS attachments (
                id TEXT PRIMARY KEY,
                target_type TEXT NOT NULL,
                target_id TEXT NOT NULL,
                file_name TEXT NOT NULL,
                file_path TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS license_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                license_key TEXT NOT NULL DEFAULT '',
                plan TEXT NOT NULL DEFAULT 'free',
                holder_name TEXT NOT NULL DEFAULT '',
                org_name TEXT NOT NULL DEFAULT '',
                expires_at TEXT,
                activated_at TEXT,
                verified_offline INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value_json TEXT NOT NULL
            );
            ",
        )
        .map_err(|e| format!("Migration failed: {e}"))?;

        let now = Utc::now().to_rfc3339();
        // Ensure upgraded DB columns exist
        let _ = conn.execute("ALTER TABLE reminder_logs ADD COLUMN snoozed_until TEXT", []);
        let _ = conn.execute("ALTER TABLE widget_configs ADD COLUMN locked INTEGER NOT NULL DEFAULT 0", []);
        conn.execute(
            "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (1, ?1)",
            params![now],
        )
        .map_err(|e| e.to_string())?;

        // Migration v2: enable festive Xuân 2027 Hoa Mai theme once for existing v1.0 users
        let has_v2: bool = conn
            .query_row("SELECT 1 FROM schema_migrations WHERE version = 2", [], |_| Ok(true))
            .optional()
            .unwrap_or(None)
            .unwrap_or(false);
        if !has_v2 {
            if let Ok(Some(raw)) = conn
                .query_row("SELECT value_json FROM app_settings WHERE key = 'main'", [], |r| {
                    r.get::<_, String>(0)
                })
                .optional()
            {
                if let Ok(mut s) = serde_json::from_str::<AppSettings>(&raw) {
                    if s.theme == "light" {
                        s.theme = "tet2027".into();
                        if let Ok(updated) = serde_json::to_string(&s) {
                            let _ = conn.execute(
                                "UPDATE app_settings SET value_json = ?1 WHERE key = 'main'",
                                params![updated],
                            );
                        }
                    }
                }
            }
            let _ = conn.execute(
                "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (2, ?1)",
                params![now],
            );
        }

        conn.execute(
            "INSERT OR IGNORE INTO license_state (id, license_key, plan, holder_name, org_name, verified_offline)
             VALUES (1, '', 'free', 'Người dùng cá nhân', '', 0)",
            [],
        )
        .map_err(|e| e.to_string())?;

        // Seed 7 core desktop widgets (including Dynamic Pill)
        let defaults = [
            ("widget-dynamic-pill", "dynamic-pill", "Thanh Dynamic Pill (Họp sắp tới)", 480, 14, 410, 62, 1),
            ("widget-calendar-day", "calendar-day", "Lịch Ngày", 40, 40, 280, 240, 0),
            ("widget-calendar-month", "calendar-month", "Lịch Tháng", 340, 40, 340, 360, 0),
            ("widget-today-hub", "today-hub", "Lịch & Việc hôm nay", 700, 40, 340, 400, 0),
            ("widget-sticky-note-1", "sticky-note", "Ghi chú nổi", 40, 300, 280, 260, 0),
            ("widget-pomodoro", "pomodoro", "Pomodoro Tập trung", 340, 420, 280, 220, 0),
            ("widget-countdown", "countdown", "Đếm ngược Deadline", 640, 460, 300, 200, 0),
        ];
        for (id, wtype, title, x, y, w, h, top) in defaults {
            conn.execute(
                "INSERT OR IGNORE INTO widget_configs (widget_id, widget_type, title, visible, x, y, width, height, opacity, always_on_top, locked, settings_json)
                 VALUES (?1, ?2, ?3, 0, ?4, ?5, ?6, ?7, 0.95, ?8, 0, '{}')",
                params![id, wtype, title, x, y, w, h, top],
            )
            .map_err(|e| e.to_string())?;
        }

        // Seed default ICTC Demo sync source (disabled until user triggers or enables)
        conn.execute(
            "INSERT OR IGNORE INTO sync_sources (id, name, provider, endpoint_url, auth_token_enc, sync_interval_min, enabled)
             VALUES ('ictc-demo-default', 'Hệ sinh thái ICTC (Chế độ Demo)', 'ictc_demo', 'https://demo.ictc.vn/api/v1', '', 30, 1)",
            [],
        )
        .map_err(|e| e.to_string())?;

        Ok(())
    }

    // --- EVENTS ---
    pub fn list_events(&self) -> Result<Vec<CalendarEvent>, String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        let mut stmt = conn
            .prepare(
                "SELECT id, title, description, start_at, end_at, all_day, calendar_type,
                        lunar_day, lunar_month, lunar_leap, recurrence, remind_before_min,
                        category, location, source, external_id, updated_at, deleted_at
                 FROM events WHERE deleted_at IS NULL ORDER BY start_at ASC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(CalendarEvent {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    description: r.get(2)?,
                    start_at: r.get(3)?,
                    end_at: r.get(4)?,
                    all_day: r.get::<_, i32>(5)? != 0,
                    calendar_type: r.get(6)?,
                    lunar_day: r.get(7)?,
                    lunar_month: r.get(8)?,
                    lunar_leap: r.get::<_, i32>(9)? != 0,
                    recurrence: r.get(10)?,
                    remind_before_min: r.get(11)?,
                    category: r.get(12)?,
                    location: r.get(13)?,
                    source: r.get(14)?,
                    external_id: r.get(15)?,
                    updated_at: r.get(16)?,
                    deleted_at: r.get(17)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn upsert_event(&self, ev: &CalendarEvent, allow_external_write: bool) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        if !allow_external_write {
            let existing_source: Option<String> = conn
                .query_row("SELECT source FROM events WHERE id = ?1", params![ev.id], |r| r.get(0))
                .optional()
                .map_err(|e| e.to_string())?;
            if let Some(src) = existing_source {
                if src != "local" {
                    return Err("Sự kiện đồng bộ từ ICTC là chỉ đọc trên desktop.".into());
                }
            }
        }
        conn.execute(
            "INSERT INTO events (id, title, description, start_at, end_at, all_day, calendar_type,
                lunar_day, lunar_month, lunar_leap, recurrence, remind_before_min,
                category, location, source, external_id, updated_at, deleted_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18)
             ON CONFLICT(id) DO UPDATE SET
                title=excluded.title, description=excluded.description, start_at=excluded.start_at,
                end_at=excluded.end_at, all_day=excluded.all_day, calendar_type=excluded.calendar_type,
                lunar_day=excluded.lunar_day, lunar_month=excluded.lunar_month, lunar_leap=excluded.lunar_leap,
                recurrence=excluded.recurrence, remind_before_min=excluded.remind_before_min,
                category=excluded.category, location=excluded.location, source=excluded.source,
                external_id=excluded.external_id, updated_at=excluded.updated_at, deleted_at=excluded.deleted_at",
            params![
                ev.id, ev.title, ev.description, ev.start_at, ev.end_at,
                ev.all_day as i32, ev.calendar_type, ev.lunar_day, ev.lunar_month,
                ev.lunar_leap as i32, ev.recurrence, ev.remind_before_min,
                ev.category, ev.location, ev.source, ev.external_id, ev.updated_at, ev.deleted_at
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_event(&self, id: &str, allow_external_delete: bool) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        if !allow_external_delete {
            let src: Option<String> = conn
                .query_row("SELECT source FROM events WHERE id = ?1", params![id], |r| r.get(0))
                .optional()
                .map_err(|e| e.to_string())?;
            if let Some(s) = src {
                if s != "local" {
                    return Err("Không thể xóa sự kiện đồng bộ từ ICTC trên desktop.".into());
                }
            }
        }
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE events SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
            params![now, id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    // --- TASKS ---
    pub fn list_tasks(&self) -> Result<Vec<TaskItem>, String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        let mut stmt = conn
            .prepare(
                "SELECT id, title, description, status, priority, due_at, remind_at, snoozed_until,
                        tags_json, source, external_id, completed_at, updated_at, deleted_at
                 FROM tasks WHERE deleted_at IS NULL ORDER BY
                 CASE status WHEN 'done' THEN 1 ELSE 0 END,
                 CASE priority WHEN 'p1' THEN 1 WHEN 'p2' THEN 2 WHEN 'p3' THEN 3 ELSE 4 END,
                 COALESCE(due_at, '9999-12-31') ASC",
            )
            .map_err(|e| e.to_string())?;
        let mut tasks: Vec<TaskItem> = stmt
            .query_map([], |r| {
                let tags_str: String = r.get(8)?;
                let tags: Vec<String> = serde_json::from_str(&tags_str).unwrap_or_default();
                Ok(TaskItem {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    description: r.get(2)?,
                    status: r.get(3)?,
                    priority: r.get(4)?,
                    due_at: r.get(5)?,
                    remind_at: r.get(6)?,
                    snoozed_until: r.get(7)?,
                    tags,
                    source: r.get(9)?,
                    external_id: r.get(10)?,
                    completed_at: r.get(11)?,
                    updated_at: r.get(12)?,
                    deleted_at: r.get(13)?,
                    checklists: Vec::new(),
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        let mut cl_stmt = conn
            .prepare("SELECT id, task_id, content, is_done, sort_order FROM task_checklists ORDER BY sort_order ASC")
            .map_err(|e| e.to_string())?;
        let all_cl: Vec<TaskChecklistItem> = cl_stmt
            .query_map([], |r| {
                Ok(TaskChecklistItem {
                    id: r.get(0)?,
                    task_id: r.get(1)?,
                    content: r.get(2)?,
                    is_done: r.get::<_, i32>(3)? != 0,
                    sort_order: r.get(4)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        for t in &mut tasks {
            t.checklists = all_cl
                .iter()
                .filter(|c| c.task_id == t.id)
                .cloned()
                .collect();
        }
        Ok(tasks)
    }

    pub fn upsert_task(&self, task: &TaskItem) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        let tags_json = serde_json::to_string(&task.tags).unwrap_or_else(|_| "[]".into());
        tx.execute(
            "INSERT INTO tasks (id, title, description, status, priority, due_at, remind_at, snoozed_until,
                tags_json, source, external_id, completed_at, updated_at, deleted_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14)
             ON CONFLICT(id) DO UPDATE SET
                title=excluded.title, description=excluded.description, status=excluded.status,
                priority=excluded.priority, due_at=excluded.due_at, remind_at=excluded.remind_at,
                snoozed_until=excluded.snoozed_until, tags_json=excluded.tags_json,
                source=excluded.source, external_id=excluded.external_id,
                completed_at=excluded.completed_at, updated_at=excluded.updated_at, deleted_at=excluded.deleted_at",
            params![
                task.id, task.title, task.description, task.status, task.priority,
                task.due_at, task.remind_at, task.snoozed_until, tags_json,
                task.source, task.external_id, task.completed_at, task.updated_at, task.deleted_at
            ],
        )
        .map_err(|e| e.to_string())?;

        tx.execute("DELETE FROM task_checklists WHERE task_id = ?1", params![task.id])
            .map_err(|e| e.to_string())?;
        for (idx, item) in task.checklists.iter().enumerate() {
            tx.execute(
                "INSERT INTO task_checklists (id, task_id, content, is_done, sort_order) VALUES (?1,?2,?3,?4,?5)",
                params![item.id, task.id, item.content, item.is_done as i32, idx as i32],
            )
            .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_task(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE tasks SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
            params![now, id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    // --- NOTES ---
    pub fn list_notes(&self) -> Result<Vec<StickyNote>, String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        let mut stmt = conn
            .prepare("SELECT id, title, content, color, pinned_widget, updated_at FROM notes ORDER BY updated_at DESC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(StickyNote {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    content: r.get(2)?,
                    color: r.get(3)?,
                    pinned_widget: r.get::<_, i32>(4)? != 0,
                    updated_at: r.get(5)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn upsert_note(&self, note: &StickyNote) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        conn.execute(
            "INSERT INTO notes (id, title, content, color, pinned_widget, updated_at)
             VALUES (?1,?2,?3,?4,?5,?6)
             ON CONFLICT(id) DO UPDATE SET
                title=excluded.title, content=excluded.content, color=excluded.color,
                pinned_widget=excluded.pinned_widget, updated_at=excluded.updated_at",
            params![note.id, note.title, note.content, note.color, note.pinned_widget as i32, note.updated_at],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_note(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        conn.execute("DELETE FROM notes WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    // --- COUNTDOWNS ---
    pub fn list_countdowns(&self) -> Result<Vec<CountdownItem>, String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        let mut stmt = conn
            .prepare("SELECT id, title, target_date, calendar_type, color, created_at FROM countdowns ORDER BY target_date ASC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(CountdownItem {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    target_date: r.get(2)?,
                    calendar_type: r.get(3)?,
                    color: r.get(4)?,
                    created_at: r.get(5)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn upsert_countdown(&self, cd: &CountdownItem) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        conn.execute(
            "INSERT INTO countdowns (id, title, target_date, calendar_type, color, created_at)
             VALUES (?1,?2,?3,?4,?5,?6)
             ON CONFLICT(id) DO UPDATE SET
                title=excluded.title, target_date=excluded.target_date,
                calendar_type=excluded.calendar_type, color=excluded.color",
            params![cd.id, cd.title, cd.target_date, cd.calendar_type, cd.color, cd.created_at],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_countdown(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        conn.execute("DELETE FROM countdowns WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    // --- WIDGETS ---
    pub fn list_widgets(&self) -> Result<Vec<WidgetConfig>, String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        let mut stmt = conn
            .prepare("SELECT widget_id, widget_type, title, visible, x, y, width, height, opacity, always_on_top, locked, settings_json FROM widget_configs ORDER BY widget_id ASC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(WidgetConfig {
                    widget_id: r.get(0)?,
                    widget_type: r.get(1)?,
                    title: r.get(2)?,
                    visible: r.get::<_, i32>(3)? != 0,
                    x: r.get(4)?,
                    y: r.get(5)?,
                    width: r.get(6)?,
                    height: r.get(7)?,
                    opacity: r.get(8)?,
                    always_on_top: r.get::<_, i32>(9)? != 0,
                    locked: r.get::<_, i32>(10)? != 0,
                    settings_json: r.get(11)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn upsert_widget(&self, w: &WidgetConfig) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        conn.execute(
            "INSERT INTO widget_configs (widget_id, widget_type, title, visible, x, y, width, height, opacity, always_on_top, locked, settings_json)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)
             ON CONFLICT(widget_id) DO UPDATE SET
                title=excluded.title, visible=excluded.visible, x=excluded.x, y=excluded.y,
                width=excluded.width, height=excluded.height, opacity=excluded.opacity,
                always_on_top=excluded.always_on_top, locked=excluded.locked, settings_json=excluded.settings_json",
            params![
                w.widget_id, w.widget_type, w.title, w.visible as i32,
                w.x, w.y, w.width, w.height, w.opacity, w.always_on_top as i32, w.locked as i32, w.settings_json
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    // --- ATTACHMENTS ---
    pub fn list_attachments(&self, target_type: &str, target_id: &str) -> Result<Vec<AttachmentItem>, String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        let mut stmt = conn
            .prepare("SELECT id, target_type, target_id, file_name, file_path, created_at FROM attachments WHERE target_type=?1 AND target_id=?2 ORDER BY created_at DESC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![target_type, target_id], |r| {
                Ok(AttachmentItem {
                    id: r.get(0)?,
                    target_type: r.get(1)?,
                    target_id: r.get(2)?,
                    file_name: r.get(3)?,
                    file_path: r.get(4)?,
                    created_at: r.get(5)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn add_attachment(&self, item: &AttachmentItem) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        conn.execute(
            "INSERT INTO attachments (id, target_type, target_id, file_name, file_path, created_at) VALUES (?1,?2,?3,?4,?5,?6)",
            params![item.id, item.target_type, item.target_id, item.file_name, item.file_path, item.created_at],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_attachment(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        conn.execute("DELETE FROM attachments WHERE id=?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    // --- OVERDUE TASK ROLLOVER (Daily Briefing 1-click) ---
    pub fn rollover_overdue_tasks(&self, today_ymd: &str) -> Result<usize, String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        let mut stmt = conn
            .prepare("SELECT id, due_at, remind_at FROM tasks WHERE deleted_at IS NULL AND status != 'done' AND due_at IS NOT NULL AND substr(due_at, 1, 10) < ?1")
            .map_err(|e| e.to_string())?;
        let overdue: Vec<(String, String, Option<String>)> = stmt
            .query_map(params![today_ymd], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        drop(stmt);

        let now = Utc::now().to_rfc3339();
        let count = overdue.len();
        for (id, old_due, old_remind) in overdue {
            let time_part: String = old_due.chars().skip(10).take(9).collect();
            let suffix = if time_part.starts_with('T') && time_part.len() >= 6 {
                time_part
            } else {
                "T17:00:00".to_string()
            };
            let new_due = format!("{today_ymd}{suffix}");
            let new_remind = old_remind.map(|rm| {
                let rt: String = rm.chars().skip(10).take(9).collect();
                let rs = if rt.starts_with('T') && rt.len() >= 6 { rt } else { "T16:30:00".to_string() };
                format!("{today_ymd}{rs}")
            });
            conn.execute(
                "UPDATE tasks SET due_at=?1, remind_at=?2, snoozed_until=NULL, updated_at=?3 WHERE id=?4",
                params![new_due, new_remind, now, id],
            )
            .map_err(|e| e.to_string())?;
        }
        Ok(count)
    }

    // --- SETTINGS ---
    pub fn get_settings(&self) -> Result<AppSettings, String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        let raw: Option<String> = conn
            .query_row("SELECT value_json FROM app_settings WHERE key = 'main'", [], |r| r.get(0))
            .optional()
            .map_err(|e| e.to_string())?;
        match raw {
            Some(s) => serde_json::from_str(&s).map_err(|e| e.to_string()),
            None => Ok(AppSettings::default()),
        }
    }

    pub fn save_settings(&self, settings: &AppSettings) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
        let json = serde_json::to_string(settings).map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO app_settings (key, value_json) VALUES ('main', ?1)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json",
            params![json],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    // --- BACKUP / PORTABILITY (Review Focus #3) ---
    pub fn export_backup_json(&self) -> Result<String, String> {
        // Explicitly exports ONLY user schedule/task/note/countdown data — NEVER sync tokens or license keys.
        let payload = BackupPayload {
            version: 1,
            exported_at: Utc::now().to_rfc3339(),
            events: self.list_events()?,
            tasks: self.list_tasks()?,
            notes: self.list_notes()?,
            countdowns: self.list_countdowns()?,
        };
        serde_json::to_string_pretty(&payload).map_err(|e| e.to_string())
    }

    pub fn import_backup_json(&self, json: &str) -> Result<ImportSummary, String> {
        let payload: BackupPayload =
            serde_json::from_str(json).map_err(|e| format!("File backup JSON không hợp lệ: {e}"))?;
        let mut summary = ImportSummary {
            events_imported: 0,
            tasks_imported: 0,
            notes_imported: 0,
            countdowns_imported: 0,
            skipped_duplicates: 0,
        };

        let existing_events: std::collections::HashSet<String> = {
            let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
            let mut st = conn.prepare("SELECT id FROM events").map_err(|e| e.to_string())?;
            let rows = st.query_map([], |r| r.get::<_, String>(0)).map_err(|e| e.to_string())?;
            rows.collect::<Result<std::collections::HashSet<_>, _>>().map_err(|e| e.to_string())?
        };
        for ev in payload.events {
            if existing_events.contains(&ev.id) {
                summary.skipped_duplicates += 1;
            } else {
                self.upsert_event(&ev, true)?;
                summary.events_imported += 1;
            }
        }

        let existing_tasks: std::collections::HashSet<String> = {
            let conn = self.conn.lock().map_err(|_| "DB lock poisoned")?;
            let mut st = conn.prepare("SELECT id FROM tasks").map_err(|e| e.to_string())?;
            let rows = st.query_map([], |r| r.get::<_, String>(0)).map_err(|e| e.to_string())?;
            rows.collect::<Result<std::collections::HashSet<_>, _>>().map_err(|e| e.to_string())?
        };
        for t in payload.tasks {
            if existing_tasks.contains(&t.id) {
                summary.skipped_duplicates += 1;
            } else {
                self.upsert_task(&t)?;
                summary.tasks_imported += 1;
            }
        }

        let existing_notes: std::collections::HashSet<String> = self
            .list_notes()?
            .into_iter()
            .map(|n| n.id)
            .collect();
        for n in payload.notes {
            if existing_notes.contains(&n.id) {
                summary.skipped_duplicates += 1;
            } else {
                self.upsert_note(&n)?;
                summary.notes_imported += 1;
            }
        }

        let existing_cd: std::collections::HashSet<String> = self
            .list_countdowns()?
            .into_iter()
            .map(|c| c.id)
            .collect();
        for c in payload.countdowns {
            if existing_cd.contains(&c.id) {
                summary.skipped_duplicates += 1;
            } else {
                self.upsert_countdown(&c)?;
                summary.countdowns_imported += 1;
            }
        }

        Ok(summary)
    }

    pub fn export_events_ics(&self) -> Result<String, String> {
        let events = self.list_events()?;
        let mut lines = vec![
            "BEGIN:VCALENDAR".to_string(),
            "VERSION:2.0".to_string(),
            "PRODID:-//ICTC Studio//ICTC Calendar Widget//VI".to_string(),
            "CALSCALE:GREGORIAN".to_string(),
        ];
        for ev in events {
            let dt = ev
                .start_at
                .replace('-', "")
                .replace(':', "")
                .chars()
                .take(15)
                .collect::<String>();
            lines.push("BEGIN:VEVENT".into());
            lines.push(format!("UID:{}@ictc.vn", ev.id));
            lines.push(format!("DTSTART:{dt}"));
            lines.push(format!("SUMMARY:{}", ev.title.replace('\n', " ")));
            if !ev.location.is_empty() {
                lines.push(format!("LOCATION:{}", ev.location.replace('\n', " ")));
            }
            if !ev.description.is_empty() {
                lines.push(format!("DESCRIPTION:{}", ev.description.replace('\n', "\\n")));
            }
            lines.push("END:VEVENT".into());
        }
        lines.push("END:VCALENDAR".into());
        Ok(lines.join("\r\n"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::crypto::encrypt_secret;

    #[test]
    fn test_crud_and_backup_isolation_idempotency() {
        let db = Database::open_in_memory().expect("open");

        // Store a secret token in sync_sources and a license key in license_state
        let enc_tok = encrypt_secret("SUPER_SECRET_ICTC_TOKEN").unwrap();
        {
            let conn = db.conn.lock().unwrap();
            conn.execute(
                "INSERT INTO sync_sources (id, name, provider, endpoint_url, auth_token_enc, sync_interval_min, enabled)
                 VALUES ('s1', 'ICTC', 'ictc_api', 'https://ictc.vn', ?1, 15, 1)",
                params![enc_tok],
            )
            .unwrap();
            conn.execute(
                "UPDATE license_state SET license_key = 'ICTC.SECRET.KEY' WHERE id = 1",
                [],
            )
            .unwrap();
        }

        let ev = CalendarEvent {
            id: "ev-1".into(),
            title: "Họp giao ban ICTC".into(),
            description: "Nội dung họp".into(),
            start_at: "2026-12-31T09:00:00".into(),
            end_at: Some("2026-12-31T10:00:00".into()),
            all_day: false,
            calendar_type: "solar".into(),
            lunar_day: None,
            lunar_month: None,
            lunar_leap: false,
            recurrence: "weekly".into(),
            remind_before_min: Some(15),
            category: "work".into(),
            location: "Phòng họp A".into(),
            source: "local".into(),
            external_id: None,
            updated_at: "2026-12-31T08:00:00Z".into(),
            deleted_at: None,
        };
        db.upsert_event(&ev, false).unwrap();

        let task = TaskItem {
            id: "t-1".into(),
            title: "Gửi báo cáo quý".into(),
            description: "".into(),
            status: "todo".into(),
            priority: "p1".into(),
            due_at: Some("2026-12-31T17:00:00".into()),
            remind_at: Some("2026-12-31T16:30:00".into()),
            snoozed_until: None,
            tags: vec!["ICTC".into()],
            source: "local".into(),
            external_id: None,
            completed_at: None,
            updated_at: "2026-12-31T08:00:00Z".into(),
            deleted_at: None,
            checklists: vec![TaskChecklistItem {
                id: "cl-1".into(),
                task_id: "t-1".into(),
                content: "Kiểm tra số liệu".into(),
                is_done: false,
                sort_order: 0,
            }],
        };
        db.upsert_task(&task).unwrap();

        // Export JSON must NEVER contain secrets
        let backup = db.export_backup_json().unwrap();
        assert!(!backup.contains("SUPER_SECRET_ICTC_TOKEN"));
        assert!(!backup.contains(&enc_tok));
        assert!(!backup.contains("ICTC.SECRET.KEY"));

        // Import twice into fresh DB must be idempotent
        let db2 = Database::open_in_memory().unwrap();
        let first = db2.import_backup_json(&backup).unwrap();
        assert_eq!(first.events_imported, 1);
        assert_eq!(first.tasks_imported, 1);
        assert_eq!(first.skipped_duplicates, 0);

        let second = db2.import_backup_json(&backup).unwrap();
        assert_eq!(second.events_imported, 0);
        assert_eq!(second.tasks_imported, 0);
        assert_eq!(second.skipped_duplicates, 2);
        assert_eq!(db2.list_events().unwrap().len(), 1);
        assert_eq!(db2.list_tasks().unwrap().len(), 1);

        // ICS export check
        let ics = db.export_events_ics().unwrap();
        assert!(ics.contains("BEGIN:VCALENDAR"));
        assert!(ics.contains("SUMMARY:Họp giao ban ICTC"));
    }
}
