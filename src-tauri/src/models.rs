use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarEvent {
    pub id: String,
    pub title: String,
    pub description: String,
    pub start_at: String,
    pub end_at: Option<String>,
    pub all_day: bool,
    pub calendar_type: String, // "solar" | "lunar"
    pub lunar_day: Option<u32>,
    pub lunar_month: Option<u32>,
    pub lunar_leap: bool,
    pub recurrence: String, // "none" | "daily" | "weekly" | "monthly" | "yearly"
    pub remind_before_min: Option<i64>,
    pub category: String,
    pub location: String,
    pub source: String, // "local" | "ictc_api" | "ictc_ics" | "ictc_demo"
    pub external_id: Option<String>,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskChecklistItem {
    pub id: String,
    pub task_id: String,
    pub content: String,
    pub is_done: bool,
    pub sort_order: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskItem {
    pub id: String,
    pub title: String,
    pub description: String,
    pub status: String,   // "todo" | "in_progress" | "done"
    pub priority: String, // "p1" | "p2" | "p3" | "p4"
    pub due_at: Option<String>,
    pub remind_at: Option<String>,
    pub snoozed_until: Option<String>,
    pub tags: Vec<String>,
    pub source: String, // "local" | "ictc_api" | "ictc_ics" | "ictc_demo"
    pub external_id: Option<String>,
    pub completed_at: Option<String>,
    pub updated_at: String,
    pub deleted_at: Option<String>,
    #[serde(default)]
    pub checklists: Vec<TaskChecklistItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StickyNote {
    pub id: String,
    pub title: String,
    pub content: String,
    pub color: String,
    pub pinned_widget: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CountdownItem {
    pub id: String,
    pub title: String,
    pub target_date: String,
    pub calendar_type: String, // "solar" | "lunar"
    pub color: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WidgetConfig {
    pub widget_id: String,
    pub widget_type: String,
    pub title: String,
    pub visible: bool,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub opacity: f64,
    pub always_on_top: bool,
    #[serde(default)]
    pub locked: bool,
    pub settings_json: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AttachmentItem {
    pub id: String,
    pub target_type: String, // "event" | "task"
    pub target_id: String,
    pub file_name: String,
    pub file_path: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncSource {
    pub id: String,
    pub name: String,
    pub provider: String, // "ictc_api" | "ictc_ics" | "ictc_demo"
    pub endpoint_url: String,
    pub has_token: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auth_token: Option<String>, // Write-only input; never returned to frontend
    pub sync_interval_min: i32,
    pub enabled: bool,
    pub last_sync_at: Option<String>,
    pub last_status: Option<String>,
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncLog {
    pub id: String,
    pub source_id: String,
    pub started_at: String,
    pub finished_at: String,
    pub status: String,
    pub items_pulled: i32,
    pub items_pushed: i32,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LicenseState {
    pub license_key: String,
    pub plan: String, // "free" | "pro" | "enterprise"
    pub holder_name: String,
    pub org_name: String,
    pub expires_at: Option<String>,
    pub activated_at: Option<String>,
    pub verified_offline: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: String, // "light" | "dark" | "system"
    pub autostart: bool,
    pub minimize_to_tray: bool,
    pub sound_enabled: bool,
    pub default_remind_min: i64,
    pub updater_endpoint: String,
    pub custom_org_logo: String,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: "tet2027".into(),
            autostart: false,
            minimize_to_tray: true,
            sound_enabled: true,
            default_remind_min: 15,
            updater_endpoint: String::new(),
            custom_org_logo: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportSummary {
    pub events_imported: usize,
    pub tasks_imported: usize,
    pub notes_imported: usize,
    pub countdowns_imported: usize,
    pub skipped_duplicates: usize,
}
