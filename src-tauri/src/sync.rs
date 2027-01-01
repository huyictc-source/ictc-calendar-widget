use crate::crypto::{decrypt_secret, encrypt_secret};
use crate::db::Database;
use crate::models::{CalendarEvent, SyncLog, SyncSource, TaskItem};
use chrono::{Local, Utc};
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncedEventDto {
    pub external_id: String,
    pub title: String,
    #[serde(default)]
    pub description: String,
    pub start_at: String,
    pub end_at: Option<String>,
    #[serde(default)]
    pub all_day: bool,
    #[serde(default)]
    pub location: String,
    #[serde(default)]
    pub category: String,
    #[serde(default)]
    pub deleted: bool,
    #[serde(default)]
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncedTaskDto {
    pub external_id: String,
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default = "default_todo")]
    pub status: String,
    #[serde(default = "default_p2")]
    pub priority: String,
    pub due_at: Option<String>,
    pub remind_at: Option<String>,
    #[serde(default)]
    pub deleted: bool,
    #[serde(default)]
    pub deleted_at: Option<String>,
}

fn default_todo() -> String {
    "todo".into()
}
fn default_p2() -> String {
    "p2".into()
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct IctcScheduleResponse {
    #[serde(default)]
    events: Vec<SyncedEventDto>,
    #[serde(default)]
    tasks: Vec<SyncedTaskDto>,
}

pub fn list_sync_sources(db: &Database) -> Result<Vec<SyncSource>, String> {
    let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
    let mut stmt = conn
        .prepare(
            "SELECT id, name, provider, endpoint_url, auth_token_enc, sync_interval_min,
                    enabled, last_sync_at, last_status, last_error
             FROM sync_sources ORDER BY id ASC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            let enc: String = r.get(4)?;
            Ok(SyncSource {
                id: r.get(0)?,
                name: r.get(1)?,
                provider: r.get(2)?,
                endpoint_url: r.get(3)?,
                has_token: !enc.is_empty(),
                auth_token: None,
                sync_interval_min: r.get(5)?,
                enabled: r.get::<_, i32>(6)? != 0,
                last_sync_at: r.get(7)?,
                last_status: r.get(8)?,
                last_error: r.get(9)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

pub fn upsert_sync_source(db: &Database, src: &SyncSource) -> Result<(), String> {
    let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
    let existing_enc: String = conn
        .query_row(
            "SELECT auth_token_enc FROM sync_sources WHERE id = ?1",
            params![src.id],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?
        .unwrap_or_default();

    let new_enc = match &src.auth_token {
        Some(raw) if !raw.is_empty() => encrypt_secret(raw)?,
        _ => existing_enc,
    };

    conn.execute(
        "INSERT INTO sync_sources (id, name, provider, endpoint_url, auth_token_enc, sync_interval_min, enabled)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT(id) DO UPDATE SET
            name=excluded.name, provider=excluded.provider, endpoint_url=excluded.endpoint_url,
            auth_token_enc=excluded.auth_token_enc, sync_interval_min=excluded.sync_interval_min,
            enabled=excluded.enabled",
        params![
            src.id,
            src.name,
            src.provider,
            src.endpoint_url,
            new_enc,
            src.sync_interval_min,
            src.enabled as i32
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn delete_sync_source(db: &Database, id: &str) -> Result<(), String> {
    let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
    conn.execute("DELETE FROM sync_sources WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn list_sync_logs(db: &Database, limit: i32) -> Result<Vec<SyncLog>, String> {
    let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
    let mut stmt = conn
        .prepare(
            "SELECT id, source_id, started_at, finished_at, status, items_pulled, items_pushed, message
             FROM sync_logs ORDER BY started_at DESC LIMIT ?1",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![limit], |r| {
            Ok(SyncLog {
                id: r.get(0)?,
                source_id: r.get(1)?,
                started_at: r.get(2)?,
                finished_at: r.get(3)?,
                status: r.get(4)?,
                items_pulled: r.get(5)?,
                items_pushed: r.get(6)?,
                message: r.get(7)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

fn parse_ics_datetime(val: &str) -> (String, bool) {
    let trimmed = val.trim();
    let is_utc = trimmed.ends_with('Z');
    let clean = trimmed.trim_end_matches('Z');
    if clean.len() == 8 && clean.chars().all(|c| c.is_ascii_digit()) {
        return (
            format!("{}-{}-{}T08:00:00", &clean[0..4], &clean[4..6], &clean[6..8]),
            true,
        );
    }
    if clean.len() >= 15 && clean.as_bytes()[8] == b'T' {
        let iso = format!(
            "{}-{}-{}T{}:{}:{}",
            &clean[0..4],
            &clean[4..6],
            &clean[6..8],
            &clean[9..11],
            &clean[11..13],
            &clean[13..15]
        );
        if is_utc {
            if let Ok(ndt) = chrono::NaiveDateTime::parse_from_str(&iso, "%Y-%m-%dT%H:%M:%S") {
                let utc_dt = chrono::DateTime::<Utc>::from_naive_utc_and_offset(ndt, Utc);
                let local_dt = utc_dt.with_timezone(&Local);
                return (local_dt.format("%Y-%m-%dT%H:%M:%S").to_string(), false);
            }
        }
        return (iso, false);
    }
    (clean.to_string(), false)
}

pub fn parse_ics_content(ics: &str) -> Result<(Vec<SyncedEventDto>, Vec<SyncedTaskDto>), String> {
    if !ics.contains("BEGIN:VCALENDAR") {
        return Err("Nội dung iCal (.ics) không hợp lệ: thiếu BEGIN:VCALENDAR".into());
    }
    // Unfold RFC 5545 folded lines (CRLF + space/tab)
    let unfolded = ics
        .replace("\r\n ", "")
        .replace("\r\n\t", "")
        .replace("\n ", "")
        .replace("\n\t", "");

    let mut events = Vec::new();
    let mut tasks = Vec::new();
    let mut mode: Option<&str> = None;
    let mut uid = String::new();
    let mut summary = String::new();
    let mut description = String::new();
    let mut location = String::new();
    let mut dtstart = String::new();
    let mut dtend: Option<String> = None;
    let mut due: Option<String> = None;
    let mut status = "todo".to_string();
    let mut all_day = false;
    let mut in_valarm = false;

    for raw_line in unfolded.lines() {
        let line = raw_line.trim();
        if line == "BEGIN:VALARM" {
            in_valarm = true;
            continue;
        }
        if line == "END:VALARM" {
            in_valarm = false;
            continue;
        }
        if in_valarm {
            continue;
        }
        if line == "BEGIN:VEVENT" {
            mode = Some("VEVENT");
            uid.clear();
            summary.clear();
            description.clear();
            location.clear();
            dtstart.clear();
            dtend = None;
            all_day = false;
            continue;
        }
        if line == "BEGIN:VTODO" {
            mode = Some("VTODO");
            uid.clear();
            summary.clear();
            description.clear();
            due = None;
            status = "todo".into();
            continue;
        }
        if line == "END:VEVENT" && mode == Some("VEVENT") {
            if !summary.is_empty() && !dtstart.is_empty() {
                let ext = if uid.is_empty() {
                    format!("ics-{}-{}", dtstart, summary.len())
                } else {
                    uid.clone()
                };
                events.push(SyncedEventDto {
                    external_id: ext,
                    title: summary.clone(),
                    description: description.clone(),
                    start_at: dtstart.clone(),
                    end_at: dtend.clone(),
                    all_day,
                    location: location.clone(),
                    category: "ictc".into(),
                    deleted: false,
                    deleted_at: None,
                });
            }
            mode = None;
            continue;
        }
        if line == "END:VTODO" && mode == Some("VTODO") {
            if !summary.is_empty() {
                let ext = if uid.is_empty() {
                    format!("ics-todo-{}", summary.len())
                } else {
                    uid.clone()
                };
                tasks.push(SyncedTaskDto {
                    external_id: ext,
                    title: summary.clone(),
                    description: description.clone(),
                    status: status.clone(),
                    priority: "p2".into(),
                    due_at: due.clone(),
                    remind_at: due.clone(),
                    deleted: false,
                    deleted_at: None,
                });
            }
            mode = None;
            continue;
        }

        if mode.is_some() {
            if let Some((key_full, val)) = line.split_once(':') {
                let key = key_full.split(';').next().unwrap_or(key_full).to_uppercase();
                let val_clean = val.replace("\\n", "\n").replace("\\,", ",");
                match key.as_str() {
                    "UID" => uid = val_clean,
                    "SUMMARY" => summary = val_clean,
                    "DESCRIPTION" => description = val_clean,
                    "LOCATION" => location = val_clean,
                    "DTSTART" => {
                        let (iso, ad) = parse_ics_datetime(&val_clean);
                        dtstart = iso;
                        all_day = ad;
                    }
                    "DTEND" => {
                        let (iso, _) = parse_ics_datetime(&val_clean);
                        dtend = Some(iso);
                    }
                    "DUE" => {
                        let (iso, _) = parse_ics_datetime(&val_clean);
                        due = Some(iso);
                    }
                    "STATUS" => {
                        status = if val_clean.eq_ignore_ascii_case("COMPLETED") {
                            "done".into()
                        } else if val_clean.eq_ignore_ascii_case("IN-PROCESS") {
                            "in_progress".into()
                        } else {
                            "todo".into()
                        };
                    }
                    _ => {}
                }
            }
        }
    }

    Ok((events, tasks))
}

fn generate_demo_ictc_payload() -> (Vec<SyncedEventDto>, Vec<SyncedTaskDto>) {
    let today = Local::now().date_naive();
    let d0 = today.format("%Y-%m-%d").to_string();
    let d1 = (today + chrono::Duration::days(1))
        .format("%Y-%m-%d")
        .to_string();
    let d2 = (today + chrono::Duration::days(2))
        .format("%Y-%m-%d")
        .to_string();

    let events = vec![
        SyncedEventDto {
            external_id: "ictc-demo-ev-1".into(),
            title: "Họp giao ban Trung tâm ICTC".into(),
            description: "Rà soát tiến độ các dự án chuyển đổi số và hạ tầng tuần này.".into(),
            start_at: format!("{d0}T09:00:00"),
            end_at: Some(format!("{d0}T10:30:00")),
            all_day: false,
            location: "Phòng họp tầng 3 — ICTC".into(),
            category: "ictc".into(),
            deleted: false,
            deleted_at: None,
        },
        SyncedEventDto {
            external_id: "ictc-demo-ev-2".into(),
            title: "Nghiệm thu phân hệ Lịch công tác ICTC".into(),
            description: "Trình diễn kết nối desktop widget với cổng thông tin nội bộ.".into(),
            start_at: format!("{d1}T14:00:00"),
            end_at: Some(format!("{d1}T15:30:00")),
            all_day: false,
            location: "Hội trường B".into(),
            category: "ictc".into(),
            deleted: false,
            deleted_at: None,
        },
        SyncedEventDto {
            external_id: "ictc-demo-ev-3".into(),
            title: "Tập huấn an toàn thông tin định kỳ".into(),
            description: "Toàn thể cán bộ kỹ thuật ICTC tham dự.".into(),
            start_at: format!("{d2}T08:30:00"),
            end_at: Some(format!("{d2}T11:30:00")),
            all_day: false,
            location: "Trực tuyến Microsoft Teams".into(),
            category: "ictc".into(),
            deleted: false,
            deleted_at: None,
        },
    ];

    let tasks = vec![
        SyncedTaskDto {
            external_id: "ictc-demo-task-1".into(),
            title: "Nộp báo cáo tiến độ tuần ICTC".into(),
            description: "Tổng hợp KPI và gửi Ban Giám đốc trước 17h00.".into(),
            status: "in_progress".into(),
            priority: "p1".into(),
            due_at: Some(format!("{d0}T17:00:00")),
            remind_at: Some(format!("{d0}T16:30:00")),
            deleted: false,
            deleted_at: None,
        },
        SyncedTaskDto {
            external_id: "ictc-demo-task-2".into(),
            title: "Kiểm tra chứng thư số & bản cập nhật máy trạm".into(),
            description: "Đảm bảo gói cài đặt v1.0.0 ký số hợp lệ trên nhánh Enterprise.".into(),
            status: "todo".into(),
            priority: "p2".into(),
            due_at: Some(format!("{d1}T11:30:00")),
            remind_at: Some(format!("{d1}T10:30:00")),
            deleted: false,
            deleted_at: None,
        },
    ];

    (events, tasks)
}

fn apply_synced_items(
    db: &Database,
    provider: &str,
    events: Vec<SyncedEventDto>,
    tasks: Vec<SyncedTaskDto>,
) -> Result<i32, String> {
    let now = Utc::now().to_rfc3339();
    let mut pulled = 0;

    for e in events {
        let local_id = format!("{provider}:{}", e.external_id);
        let ev = CalendarEvent {
            id: local_id,
            title: e.title,
            description: e.description,
            start_at: e.start_at,
            end_at: e.end_at,
            all_day: e.all_day,
            calendar_type: "solar".into(),
            lunar_day: None,
            lunar_month: None,
            lunar_leap: false,
            recurrence: "none".into(),
            remind_before_min: Some(15),
            category: if e.category.is_empty() { "ictc".into() } else { e.category },
            location: e.location,
            source: provider.into(),
            external_id: Some(e.external_id),
            updated_at: now.clone(),
            deleted_at: if e.deleted {
                Some(e.deleted_at.unwrap_or_else(|| now.clone()))
            } else {
                e.deleted_at
            },
        };
        db.upsert_event(&ev, true)?;
        pulled += 1;
    }

    let existing_tasks: std::collections::HashMap<String, TaskItem> = db
        .list_tasks()?
        .into_iter()
        .map(|t| (t.id.clone(), t))
        .collect();

    // Also check soft-deleted task IDs so locally deleted synced tasks are NOT resurrected
    let deleted_task_ids: std::collections::HashSet<String> = {
        let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
        let mut st = conn
            .prepare("SELECT id FROM tasks WHERE deleted_at IS NOT NULL")
            .map_err(|e| e.to_string())?;
        let rows = st
            .query_map([], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<std::collections::HashSet<_>, _>>()
            .map_err(|e| e.to_string())?
    };

    for t in tasks {
        let local_id = format!("{provider}:{}", t.external_id);
        if deleted_task_ids.contains(&local_id) && !t.deleted {
            continue;
        }
        let prev = existing_tasks.get(&local_id);
        // Preserve local checklists, snooze, completed_at, and local 'done' completion state
        let preserved_status = match prev {
            Some(existing) if existing.status == "done" && t.status != "done" => existing.status.clone(),
            _ => t.status,
        };
        let task = TaskItem {
            id: local_id,
            title: t.title,
            description: t.description,
            status: preserved_status,
            priority: t.priority,
            due_at: t.due_at,
            remind_at: t.remind_at,
            snoozed_until: prev.and_then(|p| p.snoozed_until.clone()),
            tags: prev
                .map(|p| p.tags.clone())
                .filter(|tg| !tg.is_empty())
                .unwrap_or_else(|| vec!["ICTC".into()]),
            source: provider.into(),
            external_id: Some(t.external_id),
            completed_at: prev.and_then(|p| p.completed_at.clone()),
            updated_at: now.clone(),
            deleted_at: if t.deleted {
                Some(t.deleted_at.unwrap_or_else(|| now.clone()))
            } else {
                t.deleted_at
            },
            checklists: prev.map(|p| p.checklists.clone()).unwrap_or_default(),
        };
        db.upsert_task(&task)?;
        pulled += 1;
    }

    Ok(pulled)
}

pub async fn sync_source_now(db: &Database, source_id: &str) -> Result<SyncLog, String> {
    let started_at = Utc::now().to_rfc3339();
    let (provider, endpoint_url, token_enc, last_sync_at) = {
        let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
        conn.query_row(
            "SELECT provider, endpoint_url, auth_token_enc, last_sync_at FROM sync_sources WHERE id = ?1",
            params![source_id],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, Option<String>>(3)?,
                ))
            },
        )
        .map_err(|_| format!("Không tìm thấy nguồn đồng bộ {source_id}"))?
    };

    let fetch_result: Result<(Vec<SyncedEventDto>, Vec<SyncedTaskDto>), String> =
        match provider.as_str() {
            "ictc_demo" => Ok(generate_demo_ictc_payload()),
            "ictc_ics" | "google_ics" => {
                if endpoint_url.trim().is_empty() {
                    Err("Thiếu URL file .ics".into())
                } else {
                    let client = reqwest::Client::builder()
                        .timeout(std::time::Duration::from_secs(15))
                        .build()
                        .map_err(|e| e.to_string())?;
                    match client.get(&endpoint_url).send().await {
                        Ok(resp) if resp.status().is_success() => match resp.text().await {
                            Ok(body) => parse_ics_content(&body),
                            Err(e) => Err(format!("Lỗi đọc nội dung .ics: {e}")),
                        },
                        Ok(resp) => Err(format!("Máy chủ trả mã lỗi HTTP {}", resp.status())),
                        Err(e) => Err(format!("Không thể kết nối URL .ics: {e}")),
                    }
                }
            }
            "ictc_api" => {
                if endpoint_url.trim().is_empty() {
                    Err("Thiếu Base URL hệ sinh thái ICTC".into())
                } else {
                    let token = decrypt_secret(&token_enc)?;
                    let base = endpoint_url.trim_end_matches('/');
                    let url = match last_sync_at {
                        Some(ref since) if !since.is_empty() => {
                            let encoded = since.replace('+', "%2B");
                            format!("{base}/api/v1/schedule?since={encoded}")
                        }
                        _ => format!("{base}/api/v1/schedule"),
                    };
                    let client = reqwest::Client::builder()
                        .timeout(std::time::Duration::from_secs(15))
                        .build()
                        .map_err(|e| e.to_string())?;
                    let mut req = client
                        .get(&url)
                        .header("X-Client-App", "ictc-calendar-widget/1.0.0");
                    if !token.is_empty() {
                        req = req.bearer_auth(token);
                    }
                    match req.send().await {
                        Ok(resp) if resp.status().is_success() => {
                            match resp.json::<IctcScheduleResponse>().await {
                                Ok(parsed) => Ok((parsed.events, parsed.tasks)),
                                Err(e) => Err(format!("JSON phản hồi từ ICTC không hợp lệ: {e}")),
                            }
                        }
                        Ok(resp) => Err(format!("ICTC API trả lỗi HTTP {}", resp.status())),
                        Err(e) => Err(format!("Lỗi kết nối ICTC API: {e}")),
                    }
                }
            }
            other => Err(format!("Provider không hỗ trợ: {other}")),
        };

    let finished_at = Utc::now().to_rfc3339();
    let log = match fetch_result {
        Ok((events, tasks)) => {
            let pulled = apply_synced_items(db, &provider, events, tasks)?;
            let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
            conn.execute(
                "UPDATE sync_sources SET last_sync_at=?1, last_status='ok', last_error=NULL WHERE id=?2",
                params![finished_at, source_id],
            )
            .map_err(|e| e.to_string())?;
            SyncLog {
                id: Uuid::new_v4().to_string(),
                source_id: source_id.into(),
                started_at,
                finished_at,
                status: "ok".into(),
                items_pulled: pulled,
                items_pushed: 0,
                message: format!("Đồng bộ thành công {pulled} mục từ {provider}."),
            }
        }
        Err(err_msg) => {
            // Review Focus #5: Preserve existing synced data, log error cleanly
            let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
            conn.execute(
                "UPDATE sync_sources SET last_status='error', last_error=?1 WHERE id=?2",
                params![err_msg, source_id],
            )
            .map_err(|e| e.to_string())?;
            SyncLog {
                id: Uuid::new_v4().to_string(),
                source_id: source_id.into(),
                started_at,
                finished_at,
                status: "error".into(),
                items_pulled: 0,
                items_pushed: 0,
                message: err_msg,
            }
        }
    };

    {
        let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
        conn.execute(
            "INSERT INTO sync_logs (id, source_id, started_at, finished_at, status, items_pulled, items_pushed, message)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
            params![
                log.id,
                log.source_id,
                log.started_at,
                log.finished_at,
                log.status,
                log.items_pulled,
                log.items_pushed,
                log.message
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    Ok(log)
}

pub async fn push_task_status_to_ictc(
    db: &Database,
    external_id: &str,
    new_status: &str,
) -> Result<(), String> {
    let source = {
        let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
        conn.query_row(
            "SELECT endpoint_url, auth_token_enc FROM sync_sources WHERE provider = 'ictc_api' AND enabled = 1 LIMIT 1",
            [],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?
    };

    if let Some((endpoint_url, token_enc)) = source {
        if endpoint_url.trim().is_empty() {
            return Ok(());
        }
        let token = decrypt_secret(&token_enc)?;
        let url = format!(
            "{}/api/v1/tasks/{}/status",
            endpoint_url.trim_end_matches('/'),
            external_id
        );
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .build()
            .map_err(|e| e.to_string())?;
        let mut req = client
            .post(&url)
            .header("X-Client-App", "ictc-calendar-widget/1.0.0")
            .json(&serde_json::json!({ "status": new_status, "updatedAt": Utc::now().to_rfc3339() }));
        if !token.is_empty() {
            req = req.bearer_auth(token);
        }
        let _ = req.send().await;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_demo_sync_and_ics_resilience() {
        let db = Database::open_in_memory().unwrap();
        let log = sync_source_now(&db, "ictc-demo-default").await.unwrap();
        assert_eq!(log.status, "ok");
        assert_eq!(log.items_pulled, 5);
        assert_eq!(db.list_events().unwrap().len(), 3);
        assert_eq!(db.list_tasks().unwrap().len(), 2);

        // ICTC-sourced event must be read-only for user edits
        let mut ev = db.list_events().unwrap()[0].clone();
        ev.title = "Sửa trộm".into();
        assert!(db.upsert_event(&ev, false).is_err());

        // Valid ICS parse
        let sample_ics = "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:u1\r\nDTSTART:20261231T093000\r\nSUMMARY:Họp tổng kết năm\r\nLOCATION:Phòng 201\r\nEND:VEVENT\r\nBEGIN:VTODO\r\nUID:t1\r\nSUMMARY:Chốt biên bản\r\nSTATUS:COMPLETED\r\nEND:VTODO\r\nEND:VCALENDAR";
        let (evs, tks) = parse_ics_content(sample_ics).unwrap();
        assert_eq!(evs.len(), 1);
        assert_eq!(evs[0].title, "Họp tổng kết năm");
        assert_eq!(tks.len(), 1);
        assert_eq!(tks[0].status, "done");

        // Malformed ICS must fail cleanly without wiping existing data (Review Focus #5)
        assert!(parse_ics_content("NOT A CALENDAR").is_err());
        assert_eq!(db.list_events().unwrap().len(), 3);

        // Re-syncing ICTC demo MUST preserve local checklists & done status
        let mut t0 = db.list_tasks().unwrap()[0].clone();
        t0.status = "done".into();
        t0.checklists.push(crate::models::TaskChecklistItem {
            id: "cl-local-1".into(),
            task_id: t0.id.clone(),
            content: "Kiểm tra số liệu".into(),
            is_done: true,
            sort_order: 0,
        });
        db.upsert_task(&t0).unwrap();
        let _ = sync_source_now(&db, "ictc-demo-default").await.unwrap();
        let after = db.list_tasks().unwrap().into_iter().find(|x| x.id == t0.id).unwrap();
        assert_eq!(after.status, "done");
        assert_eq!(after.checklists.len(), 1);
    }
}
