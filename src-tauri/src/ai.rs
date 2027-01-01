use crate::db::Database;
use chrono::{Datelike, Duration, Local, NaiveDate};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FreeSlot {
    pub date: String,
    pub weekday_label: String,
    pub start_time: String,
    pub end_time: String,
    pub duration_min: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeeklyReportResponse {
    pub week_range: String,
    pub total_events: usize,
    pub ictc_events: usize,
    pub completed_tasks: usize,
    pub active_tasks: usize,
    pub overdue_tasks: usize,
    pub markdown: String,
    pub used_llm: bool,
}

fn vn_weekday(d: NaiveDate) -> &'static str {
    match d.weekday() {
        chrono::Weekday::Mon => "Thứ Hai",
        chrono::Weekday::Tue => "Thứ Ba",
        chrono::Weekday::Wed => "Thứ Tư",
        chrono::Weekday::Thu => "Thứ Năm",
        chrono::Weekday::Fri => "Thứ Sáu",
        chrono::Weekday::Sat => "Thứ Bảy",
        chrono::Weekday::Sun => "Chủ nhật",
    }
}

fn parse_hm_minutes(iso: &str) -> Option<i32> {
    if iso.len() < 16 {
        return None;
    }
    let h: i32 = iso.get(11..13)?.parse().ok()?;
    let m: i32 = iso.get(14..16)?.parse().ok()?;
    Some(h * 60 + m)
}

fn fmt_hm(total_min: i32) -> String {
    format!("{:02}:{:02}", total_min / 60, total_min % 60)
}

/// Deterministic Smart Free-Slot Finder: scans working hours 08:00-17:30 across the next 5 workdays
/// and returns available gaps >= `min_duration_min` (zero AI cost, instant).
pub fn find_free_slots(db: &Database, start_date: NaiveDate, min_duration_min: i32) -> Result<Vec<FreeSlot>, String> {
    let events = db.list_events()?;
    let mut slots = Vec::new();
    let min_dur = min_duration_min.max(30);

    for offset in 0..7 {
        let day = start_date + Duration::days(offset);
        if matches!(day.weekday(), chrono::Weekday::Sat | chrono::Weekday::Sun) {
            continue;
        }
        let ymd = day.format("%Y-%m-%d").to_string();
        let mut busy: Vec<(i32, i32)> = events
            .iter()
            .filter(|e| e.start_at.starts_with(&ymd) && !e.all_day)
            .filter_map(|e| {
                let s = parse_hm_minutes(&e.start_at)?;
                let end = e
                    .end_at
                    .as_deref()
                    .and_then(parse_hm_minutes)
                    .unwrap_or(s + 60);
                Some((s.max(8 * 60), end.min(17 * 60 + 30)))
            })
            .collect();
        // Lunch break 12:00 - 13:30
        busy.push((12 * 60, 13 * 60 + 30));
        busy.sort_by_key(|b| b.0);

        let mut cursor = 8 * 60;
        let day_end = 17 * 60 + 30;
        for (bs, be) in busy {
            if bs > cursor && (bs - cursor) >= min_dur {
                slots.push(FreeSlot {
                    date: ymd.clone(),
                    weekday_label: vn_weekday(day).into(),
                    start_time: fmt_hm(cursor),
                    end_time: fmt_hm(bs),
                    duration_min: bs - cursor,
                });
            }
            if be > cursor {
                cursor = be;
            }
        }
        if day_end > cursor && (day_end - cursor) >= min_dur {
            slots.push(FreeSlot {
                date: ymd,
                weekday_label: vn_weekday(day).into(),
                start_time: fmt_hm(cursor),
                end_time: fmt_hm(day_end),
                duration_min: day_end - cursor,
            });
        }
    }

    Ok(slots)
}

/// Generates a structured Vietnamese ICTC Weekly Progress Report (100% deterministic offline baseline,
/// optionally refined by an OpenAI-compatible AI Gateway if endpoint & key are supplied).
pub async fn generate_weekly_report(
    db: &Database,
    ai_endpoint: Option<&str>,
    ai_api_key: Option<&str>,
    ai_model: Option<&str>,
) -> Result<WeeklyReportResponse, String> {
    let today = Local::now().date_naive();
    let days_from_mon = today.weekday().num_days_from_monday() as i64;
    let monday = today - Duration::days(days_from_mon);
    let sunday = monday + Duration::days(6);
    let mon_s = monday.format("%Y-%m-%d").to_string();
    let sun_s = sunday.format("%Y-%m-%d").to_string();
    let today_s = today.format("%Y-%m-%d").to_string();
    let week_range = format!(
        "{} – {}",
        monday.format("%d/%m/%Y"),
        sunday.format("%d/%m/%Y")
    );

    let events = db.list_events()?;
    let tasks = db.list_tasks()?;

    let week_events: Vec<_> = events
        .iter()
        .filter(|e| {
            let d = e.start_at.get(0..10).unwrap_or("");
            d >= mon_s.as_str() && d <= sun_s.as_str()
        })
        .collect();
    let ictc_events = week_events.iter().filter(|e| e.source != "local").count();
    let completed: Vec<_> = tasks.iter().filter(|t| t.status == "done").collect();
    let active: Vec<_> = tasks.iter().filter(|t| t.status != "done").collect();
    let overdue: Vec<_> = active
        .iter()
        .filter(|t| {
            t.due_at
                .as_deref()
                .and_then(|s| s.get(0..10))
                .map(|d| d < today_s.as_str())
                .unwrap_or(false)
        })
        .collect();

    let mut md = String::new();
    md.push_str(&format!("# BÁO CÁO TIẾN ĐỘ CÔNG VIỆC TUẦN ({week_range})\n\n"));
    md.push_str("## 1. Tổng quan chỉ số\n");
    md.push_str(&format!(
        "- **Lịch họp & công tác trong tuần:** {} sự kiện ({} từ hệ sinh thái ICTC)\n",
        week_events.len(),
        ictc_events
    ));
    md.push_str(&format!(
        "- **Đầu việc đã hoàn thành:** {}\n",
        completed.len()
    ));
    md.push_str(&format!(
        "- **Đầu việc đang thực hiện:** {} ({} việc quá hạn cần ưu tiên)\n\n",
        active.len(),
        overdue.len()
    ));

    md.push_str("## 2. Lịch họp & sự kiện trọng tâm\n");
    if week_events.is_empty() {
        md.push_str("- Không có sự kiện ghi nhận trong tuần này.\n");
    } else {
        for ev in &week_events {
            let tag = if ev.source != "local" { " [ICTC]" } else { "" };
            md.push_str(&format!(
                "- **{}** — {}{}\n",
                ev.start_at.replace('T', " ").chars().take(16).collect::<String>(),
                ev.title,
                tag
            ));
        }
    }

    md.push_str("\n## 3. Đầu việc đã hoàn thành\n");
    if completed.is_empty() {
        md.push_str("- Chưa có đầu việc đánh dấu hoàn thành.\n");
    } else {
        for tk in &completed {
            md.push_str(&format!("- [x] **{}** ({})\n", tk.title, tk.priority.to_uppercase()));
        }
    }

    md.push_str("\n## 4. Kế hoạch & Việc cần ưu tiên tiếp theo\n");
    if active.is_empty() {
        md.push_str("- Đã hoàn thành toàn bộ đầu việc hiện có.\n");
    } else {
        for tk in active.iter().take(10) {
            let due = tk.due_at.as_deref().unwrap_or("Chưa gắn hạn");
            md.push_str(&format!(
                "- [ ] **{}** ({}) — Hạn: {}\n",
                tk.title,
                tk.priority.to_uppercase(),
                due.replace('T', " ").chars().take(16).collect::<String>()
            ));
        }
    }

    // Optional AI Gateway polish when user supplies endpoint + API key
    let mut used_llm = false;
    if let (Some(ep), Some(key)) = (ai_endpoint, ai_api_key) {
        let ep_t = ep.trim();
        let key_t = key.trim();
        if ep_t.starts_with("https://") && !key_t.is_empty() {
            let model = ai_model
                .filter(|m| !m.trim().is_empty())
                .unwrap_or("gpt-4o-mini");
            let client = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(20))
                .build()
                .map_err(|e| e.to_string())?;
            let body = serde_json::json!({
                "model": model,
                "messages": [
                    {
                        "role": "system",
                        "content": "Bạn là Trợ lý hành chính ICTC. Hãy biên tập lại báo cáo tuần dưới đây thành văn phong hành chính Việt Nam súc tích, chuyên nghiệp, giữ nguyên toàn bộ số liệu và đầu mục Markdown."
                    },
                    {
                        "role": "user",
                        "content": md
                    }
                ],
                "temperature": 0.3
            });
            if let Ok(resp) = client
                .post(ep_t)
                .bearer_auth(key_t)
                .json(&body)
                .send()
                .await
            {
                if resp.status().is_success() {
                    if let Ok(v) = resp.json::<serde_json::Value>().await {
                        if let Some(content) = v["choices"][0]["message"]["content"].as_str() {
                            if !content.trim().is_empty() {
                                md = content.trim().to_string();
                                used_llm = true;
                            }
                        }
                    }
                }
            }
        }
    }

    Ok(WeeklyReportResponse {
        week_range,
        total_events: week_events.len(),
        ictc_events,
        completed_tasks: completed.len(),
        active_tasks: active.len(),
        overdue_tasks: overdue.len(),
        markdown: md,
        used_llm,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{CalendarEvent, TaskItem};

    #[tokio::test]
    async fn test_free_slots_and_weekly_report() {
        let db = Database::open_in_memory().unwrap();
        let monday = NaiveDate::from_ymd_opt(2027, 1, 4).unwrap(); // Monday
        db.upsert_event(
            &CalendarEvent {
                id: "ev-ai-1".into(),
                title: "Họp giao ban ICTC".into(),
                description: "".into(),
                start_at: "2027-01-04T09:00:00".into(),
                end_at: Some("2027-01-04T11:00:00".into()),
                all_day: false,
                calendar_type: "solar".into(),
                lunar_day: None,
                lunar_month: None,
                lunar_leap: false,
                recurrence: "none".into(),
                remind_before_min: Some(15),
                category: "ictc".into(),
                location: "".into(),
                source: "ictc_demo".into(),
                external_id: None,
                updated_at: "2027-01-04T07:00:00Z".into(),
                deleted_at: None,
            },
            true,
        )
        .unwrap();

        let slots = find_free_slots(&db, monday, 60).unwrap();
        assert!(slots.iter().any(|s| s.date == "2027-01-04" && s.start_time == "08:00" && s.end_time == "09:00"));
        assert!(slots.iter().any(|s| s.date == "2027-01-04" && s.start_time == "13:30" && s.end_time == "17:30"));

        db.upsert_task(&TaskItem {
            id: "tk-ai-1".into(),
            title: "Hoàn thiện tài liệu v2.0".into(),
            description: "".into(),
            status: "done".into(),
            priority: "p1".into(),
            due_at: Some("2027-01-04T16:00:00".into()),
            remind_at: None,
            snoozed_until: None,
            tags: vec![],
            source: "local".into(),
            external_id: None,
            completed_at: Some("2027-01-04T15:00:00Z".into()),
            updated_at: "2027-01-04T15:00:00Z".into(),
            deleted_at: None,
            checklists: vec![],
        })
        .unwrap();

        let report = generate_weekly_report(&db, None, None, None).await.unwrap();
        assert_eq!(report.completed_tasks, 1);
        assert!(report.markdown.contains("BÁO CÁO TIẾN ĐỘ CÔNG VIỆC TUẦN"));
        assert!(report.markdown.contains("Hoàn thiện tài liệu v2.0"));
        assert!(!report.used_llm);
    }
}
