use crate::db::Database;
use crate::lunar;
use chrono::{DateTime, Datelike, Duration, Local, NaiveDate, NaiveDateTime, TimeZone};
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DueAlarm {
    pub id: String,
    pub target_type: String, // "event" | "task"
    pub target_id: String,
    pub occurrence_key: String,
    pub title: String,
    pub subtitle: String,
    pub scheduled_at: String,
    pub source: String,
}

fn parse_local_dt(s: &str) -> Option<DateTime<Local>> {
    if let Ok(dt) = DateTime::parse_from_rfc3339(s) {
        return Some(dt.with_timezone(&Local));
    }
    let trimmed = s.trim();
    for fmt in ["%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M"] {
        if let Ok(ndt) = NaiveDateTime::parse_from_str(trimmed, fmt) {
            return Local.from_local_datetime(&ndt).single();
        }
    }
    None
}

fn already_fired(db: &Database, target_type: &str, target_id: &str, occ_key: &str) -> bool {
    let Ok(conn) = db.conn.lock() else { return true };
    let existing: Option<String> = conn
        .query_row(
            "SELECT id FROM reminder_logs WHERE target_type=?1 AND target_id=?2 AND occurrence_key=?3",
            params![target_type, target_id, occ_key],
            |r| r.get(0),
        )
        .optional()
        .unwrap_or(None);
    existing.is_some()
}

fn record_fired(db: &Database, alarm: &DueAlarm) {
    if let Ok(conn) = db.conn.lock() {
        let _ = conn.execute(
            "INSERT OR IGNORE INTO reminder_logs (id, target_type, target_id, occurrence_key, status, fired_at)
             VALUES (?1, ?2, ?3, ?4, 'fired', ?5)",
            params![
                alarm.id,
                alarm.target_type,
                alarm.target_id,
                alarm.occurrence_key,
                Local::now().to_rfc3339()
            ],
        );
    }
}

fn next_solar_occurrence(start: DateTime<Local>, recurrence: &str, now: DateTime<Local>) -> Option<DateTime<Local>> {
    if recurrence == "none" || start >= now - Duration::minutes(60) {
        return Some(start);
    }
    let today = now.date_naive();
    let time = start.time();
    let cand_date = match recurrence {
        "daily" => Some(today),
        "weekly" => {
            let days_diff = (today - start.date_naive()).num_days();
            let rem = days_diff.rem_euclid(7);
            Some(today - Duration::days(rem))
        }
        "monthly" => {
            let d = start.day().min(28);
            NaiveDate::from_ymd_opt(today.year(), today.month(), d)
        }
        "yearly" => {
            let d = start.day().min(28);
            NaiveDate::from_ymd_opt(today.year(), start.month(), d)
        }
        _ => Some(start.date_naive()),
    }?;
    Local.from_local_datetime(&cand_date.and_time(time)).single()
}

pub fn evaluate_due_reminders(db: &Database, now: DateTime<Local>) -> Vec<DueAlarm> {
    let mut due = Vec::new();
    let window_past = now - Duration::minutes(60);

    // 0. Evaluate snoozed Event alarms stored in reminder_logs
    let snoozed_events: Vec<(String, String, String)> = {
        let Ok(conn) = db.conn.lock() else { return due };
        let mut st = match conn.prepare(
            "SELECT id, target_id, snoozed_until FROM reminder_logs
             WHERE target_type = 'event' AND status = 'snoozed' AND snoozed_until IS NOT NULL",
        ) {
            Ok(s) => s,
            Err(_) => return due,
        };
        let rows = st
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .ok()
            .map(|it| it.flatten().collect())
            .unwrap_or_default();
        rows
    };

    for (log_id, ev_id, snoozed_str) in snoozed_events {
        if let Some(sn_dt) = parse_local_dt(&snoozed_str) {
            if sn_dt <= now && sn_dt >= window_past {
                if let Ok(events) = db.list_events() {
                    if let Some(ev) = events.into_iter().find(|e| e.id == ev_id) {
                        let occ_key = format!("snooze:{}", sn_dt.format("%Y-%m-%dT%H:%M"));
                        if !already_fired(db, "event", &ev.id, &occ_key) {
                            let alarm = DueAlarm {
                                id: Uuid::new_v4().to_string(),
                                target_type: "event".into(),
                                target_id: ev.id.clone(),
                                occurrence_key: occ_key,
                                title: ev.title.clone(),
                                subtitle: format!("Nhắc lại • {}", ev.location),
                                scheduled_at: sn_dt.format("%H:%M %d/%m/%Y").to_string(),
                                source: ev.source.clone(),
                            };
                            record_fired(db, &alarm);
                            if let Ok(conn) = db.conn.lock() {
                                let _ = conn.execute(
                                    "UPDATE reminder_logs SET status='fired', snoozed_until=NULL WHERE id=?1",
                                    params![log_id],
                                );
                            }
                            due.push(alarm);
                        }
                    }
                }
            }
        }
    }

    // 1. Evaluate Events (Solar & Lunar recurrence)
    if let Ok(events) = db.list_events() {
        for ev in events {
            let remind_min = match ev.remind_before_min {
                Some(m) if m >= 0 => m,
                _ => continue,
            };

            let event_dt = if ev.calendar_type == "lunar" {
                if let (Some(ld), Some(lm)) = (ev.lunar_day, ev.lunar_month) {
                    let occ_date = lunar::next_lunar_occurrence(
                        ld,
                        lm,
                        ev.lunar_leap,
                        &ev.recurrence,
                        now.date_naive(),
                    );
                    let time_part = parse_local_dt(&ev.start_at)
                        .map(|dt| dt.time())
                        .unwrap_or_else(|| chrono::NaiveTime::from_hms_opt(8, 0, 0).unwrap());
                    occ_date.and_then(|d| {
                        Local.from_local_datetime(&d.and_time(time_part)).single()
                    })
                } else {
                    parse_local_dt(&ev.start_at)
                }
            } else {
                parse_local_dt(&ev.start_at)
                    .and_then(|dt| next_solar_occurrence(dt, &ev.recurrence, now))
            };

            if let Some(ev_dt) = event_dt {
                let fire_at = ev_dt - Duration::minutes(remind_min);
                if fire_at <= now && fire_at >= window_past {
                    let occ_key = fire_at.format("%Y-%m-%dT%H:%M").to_string();
                    if !already_fired(db, "event", &ev.id, &occ_key) {
                        let alarm = DueAlarm {
                            id: Uuid::new_v4().to_string(),
                            target_type: "event".into(),
                            target_id: ev.id.clone(),
                            occurrence_key: occ_key,
                            title: ev.title.clone(),
                            subtitle: if ev.location.is_empty() {
                                format!("Lịch lúc {}", ev_dt.format("%H:%M %d/%m/%Y"))
                            } else {
                                format!("{} • {}", ev_dt.format("%H:%M"), ev.location)
                            },
                            scheduled_at: ev_dt.format("%H:%M %d/%m/%Y").to_string(),
                            source: ev.source.clone(),
                        };
                        record_fired(db, &alarm);
                        due.push(alarm);
                    }
                }
            }
        }
    }

    // 2. Evaluate Tasks (remind_at & snoozed_until)
    if let Ok(tasks) = db.list_tasks() {
        for t in tasks {
            if t.status == "done" {
                continue;
            }
            let effective_trigger = t
                .snoozed_until
                .as_deref()
                .and_then(parse_local_dt)
                .or_else(|| t.remind_at.as_deref().and_then(parse_local_dt));

            if let Some(trigger_dt) = effective_trigger {
                if trigger_dt <= now && trigger_dt >= window_past {
                    let occ_key = trigger_dt.format("%Y-%m-%dT%H:%M").to_string();
                    if !already_fired(db, "task", &t.id, &occ_key) {
                        let alarm = DueAlarm {
                            id: Uuid::new_v4().to_string(),
                            target_type: "task".into(),
                            target_id: t.id.clone(),
                            occurrence_key: occ_key,
                            title: t.title.clone(),
                            subtitle: format!("Đầu việc • Ưu tiên {}", t.priority.to_uppercase()),
                            scheduled_at: trigger_dt.format("%H:%M %d/%m/%Y").to_string(),
                            source: t.source.clone(),
                        };
                        record_fired(db, &alarm);
                        due.push(alarm);
                    }
                }
            }
        }
    }

    due
}

pub fn snooze_alarm(
    db: &Database,
    target_type: &str,
    target_id: &str,
    minutes: i64,
    now: DateTime<Local>,
) -> Result<(), String> {
    let next_time = (now + Duration::minutes(minutes))
        .format("%Y-%m-%dT%H:%M:%S")
        .to_string();
    let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
    if target_type == "task" {
        conn.execute(
            "UPDATE tasks SET snoozed_until = ?1, updated_at = ?2 WHERE id = ?3",
            params![next_time, now.to_rfc3339(), target_id],
        )
        .map_err(|e| e.to_string())?;
    } else {
        // Record snoozed_until on the latest event reminder log so evaluate_due_reminders re-fires it
        conn.execute(
            "UPDATE reminder_logs SET status = 'snoozed', snoozed_until = ?1
             WHERE id = (SELECT id FROM reminder_logs WHERE target_type='event' AND target_id=?2 ORDER BY fired_at DESC LIMIT 1)",
            params![next_time, target_id],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn complete_alarm(
    db: &Database,
    target_type: &str,
    target_id: &str,
    occurrence_key: &str,
) -> Result<(), String> {
    let now = Local::now().to_rfc3339();
    let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
    conn.execute(
        "UPDATE reminder_logs SET status = 'done' WHERE target_type=?1 AND target_id=?2 AND occurrence_key=?3",
        params![target_type, target_id, occurrence_key],
    )
    .map_err(|e| e.to_string())?;
    if target_type == "task" {
        conn.execute(
            "UPDATE tasks SET status='done', completed_at=?1, snoozed_until=NULL, updated_at=?1 WHERE id=?2",
            params![now, target_id],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::TaskItem;

    #[test]
    fn test_dedup_and_snooze_refire() {
        let db = Database::open_in_memory().unwrap();
        let base = Local.with_ymd_and_hms(2026, 12, 31, 9, 0, 0).unwrap();

        let task = TaskItem {
            id: "tk-alarm-1".into(),
            title: "Nộp báo cáo ICTC".into(),
            description: "".into(),
            status: "todo".into(),
            priority: "p1".into(),
            due_at: Some("2026-12-31T09:30:00".into()),
            remind_at: Some("2026-12-31T09:00:00".into()),
            snoozed_until: None,
            tags: vec![],
            source: "local".into(),
            external_id: None,
            completed_at: None,
            updated_at: base.to_rfc3339(),
            deleted_at: None,
            checklists: vec![],
        };
        db.upsert_task(&task).unwrap();

        // First evaluation at 09:00:00 fires once
        let first = evaluate_due_reminders(&db, base);
        assert_eq!(first.len(), 1);
        assert_eq!(first[0].target_id, "tk-alarm-1");

        // Second evaluation 15 seconds later MUST NOT duplicate (Review Focus #2)
        let second = evaluate_due_reminders(&db, base + Duration::seconds(15));
        assert_eq!(second.len(), 0);

        // Snooze for 15 minutes
        snooze_alarm(&db, "task", "tk-alarm-1", 15, base).unwrap();

        // At 09:10 -> suppressed
        assert_eq!(
            evaluate_due_reminders(&db, base + Duration::minutes(10)).len(),
            0
        );

        // At 09:15 -> re-fires once
        let refired = evaluate_due_reminders(&db, base + Duration::minutes(15));
        assert_eq!(refired.len(), 1);

        // At 09:15:30 -> deduped again
        assert_eq!(
            evaluate_due_reminders(&db, base + Duration::minutes(15) + Duration::seconds(30)).len(),
            0
        );
    }
}
