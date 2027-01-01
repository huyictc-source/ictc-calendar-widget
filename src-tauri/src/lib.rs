pub mod ai;
pub mod crypto;
pub mod db;
pub mod license;
pub mod lunar;
pub mod models;
pub mod reminder;
pub mod sync;
pub mod updater;
pub mod windows;

use chrono::Local;
use db::Database;
use license::{
    activate_license_with_pubkey, clear_license, embedded_pubkey_bytes,
    get_effective_license_status, LicenseStatusResponse, Plan,
};
use models::*;
use reminder::DueAlarm;
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_autostart::ManagerExt;

pub struct PendingAlarms(pub Mutex<Vec<DueAlarm>>);

fn emit_data_changed(app: &AppHandle) {
    let _ = app.emit("data-changed", ());
}

// --- EVENTS IPC ---
#[tauri::command]
fn cmd_list_events(db: State<Database>) -> Result<Vec<CalendarEvent>, String> {
    db.list_events()
}

#[tauri::command]
fn cmd_upsert_event(
    app: AppHandle,
    db: State<Database>,
    event: CalendarEvent,
) -> Result<(), String> {
    db.upsert_event(&event, false)?;
    emit_data_changed(&app);
    Ok(())
}

#[tauri::command]
fn cmd_delete_event(app: AppHandle, db: State<Database>, id: String) -> Result<(), String> {
    db.delete_event(&id, false)?;
    emit_data_changed(&app);
    Ok(())
}

// --- TASKS IPC ---
#[tauri::command]
fn cmd_list_tasks(db: State<Database>) -> Result<Vec<TaskItem>, String> {
    db.list_tasks()
}

#[tauri::command]
async fn cmd_upsert_task(
    app: AppHandle,
    db: State<'_, Database>,
    task: TaskItem,
) -> Result<(), String> {
    db.upsert_task(&task)?;
    if task.source == "ictc_api" {
        if let Some(ref ext_id) = task.external_id {
            let _ = sync::push_task_status_to_ictc(&db, ext_id, &task.status).await;
        }
    }
    emit_data_changed(&app);
    Ok(())
}

#[tauri::command]
fn cmd_delete_task(app: AppHandle, db: State<Database>, id: String) -> Result<(), String> {
    db.delete_task(&id)?;
    emit_data_changed(&app);
    Ok(())
}

// --- NOTES & COUNTDOWNS IPC ---
#[tauri::command]
fn cmd_list_notes(db: State<Database>) -> Result<Vec<StickyNote>, String> {
    db.list_notes()
}

#[tauri::command]
fn cmd_upsert_note(app: AppHandle, db: State<Database>, note: StickyNote) -> Result<(), String> {
    if note.pinned_widget {
        let lic = get_effective_license_status(&db)?;
        let current_pinned = db
            .list_notes()?
            .into_iter()
            .filter(|n| n.pinned_widget && n.id != note.id)
            .count();
        if current_pinned >= lic.entitlements.max_sticky_notes {
            return Err(format!(
                "Gói {} chỉ cho phép ghim tối đa {} Sticky Note. Nâng cấp Pro để ghim không giới hạn.",
                lic.state.plan.to_uppercase(),
                lic.entitlements.max_sticky_notes
            ));
        }
    }
    db.upsert_note(&note)?;
    emit_data_changed(&app);
    Ok(())
}

#[tauri::command]
fn cmd_delete_note(app: AppHandle, db: State<Database>, id: String) -> Result<(), String> {
    db.delete_note(&id)?;
    emit_data_changed(&app);
    Ok(())
}

#[tauri::command]
fn cmd_list_countdowns(db: State<Database>) -> Result<Vec<CountdownItem>, String> {
    db.list_countdowns()
}

#[tauri::command]
fn cmd_upsert_countdown(
    app: AppHandle,
    db: State<Database>,
    item: CountdownItem,
) -> Result<(), String> {
    db.upsert_countdown(&item)?;
    emit_data_changed(&app);
    Ok(())
}

#[tauri::command]
fn cmd_delete_countdown(app: AppHandle, db: State<Database>, id: String) -> Result<(), String> {
    db.delete_countdown(&id)?;
    emit_data_changed(&app);
    Ok(())
}

// --- WIDGETS IPC ---
#[tauri::command]
fn cmd_list_widgets(db: State<Database>) -> Result<Vec<WidgetConfig>, String> {
    db.list_widgets()
}

#[tauri::command]
async fn cmd_update_widget_config(
    app: AppHandle,
    db: State<'_, Database>,
    config: WidgetConfig,
) -> Result<(), String> {
    if config.visible {
        let lic = get_effective_license_status(&db)?;
        let other_visible = db
            .list_widgets()?
            .into_iter()
            .filter(|w| w.visible && w.widget_id != config.widget_id)
            .count();
        if other_visible >= lic.entitlements.max_widgets {
            return Err(format!(
                "Gói {} cho phép mở tối đa {} Desktop Widget cùng lúc. Nâng cấp Pro để mở không giới hạn.",
                lic.state.plan.to_uppercase(),
                lic.entitlements.max_widgets
            ));
        }
    }
    db.upsert_widget(&config)?;
    windows::open_or_sync_widget_window(&app, &config)?;
    emit_data_changed(&app);
    Ok(())
}

// --- SYNC IPC ---
#[tauri::command]
fn cmd_list_sync_sources(db: State<Database>) -> Result<Vec<SyncSource>, String> {
    sync::list_sync_sources(&db)
}

#[tauri::command]
fn cmd_upsert_sync_source(
    app: AppHandle,
    db: State<Database>,
    source: SyncSource,
) -> Result<(), String> {
    let lic = get_effective_license_status(&db)?;
    if source.provider == "ictc_ics" && !lic.entitlements.allow_ics_sync {
        return Err("Đồng bộ iCal (.ics) yêu cầu gói Pro hoặc ICTC Enterprise.".into());
    }
    if source.provider == "ictc_api" && !lic.entitlements.allow_ictc_api {
        return Err("Đồng bộ 2 chiều ICTC REST API yêu cầu gói ICTC Enterprise.".into());
    }
    sync::upsert_sync_source(&db, &source)?;
    emit_data_changed(&app);
    Ok(())
}

#[tauri::command]
fn cmd_delete_sync_source(app: AppHandle, db: State<Database>, id: String) -> Result<(), String> {
    sync::delete_sync_source(&db, &id)?;
    emit_data_changed(&app);
    Ok(())
}

#[tauri::command]
async fn cmd_run_sync(
    app: AppHandle,
    db: State<'_, Database>,
    source_id: String,
) -> Result<SyncLog, String> {
    let lic = get_effective_license_status(&db)?;
    let sources = sync::list_sync_sources(&db)?;
    if let Some(src) = sources.iter().find(|s| s.id == source_id) {
        if src.provider == "ictc_ics" && !lic.entitlements.allow_ics_sync {
            return Err("Đồng bộ iCal (.ics) yêu cầu gói Pro hoặc ICTC Enterprise.".into());
        }
        if src.provider == "ictc_api" && !lic.entitlements.allow_ictc_api {
            return Err("Đồng bộ 2 chiều ICTC REST API yêu cầu gói ICTC Enterprise.".into());
        }
    }
    let log = sync::sync_source_now(&db, &source_id).await?;
    emit_data_changed(&app);
    Ok(log)
}

#[tauri::command]
fn cmd_list_sync_logs(db: State<Database>) -> Result<Vec<SyncLog>, String> {
    sync::list_sync_logs(&db, 30)
}

// --- LICENSE IPC ---
#[tauri::command]
fn cmd_get_license_status(db: State<Database>) -> Result<LicenseStatusResponse, String> {
    get_effective_license_status(&db)
}

#[tauri::command]
fn cmd_activate_license(
    app: AppHandle,
    db: State<Database>,
    key: String,
) -> Result<LicenseStatusResponse, String> {
    let pubkey = embedded_pubkey_bytes()?;
    let res = activate_license_with_pubkey(&db, &key, &pubkey)?;
    emit_data_changed(&app);
    Ok(res)
}

#[tauri::command]
async fn cmd_clear_license(
    app: AppHandle,
    db: State<'_, Database>,
) -> Result<LicenseStatusResponse, String> {
    let res = clear_license(&db)?;
    if let Ok(widgets) = db.list_widgets() {
        for w in widgets {
            if !w.visible {
                let _ = windows::open_or_sync_widget_window(&app, &w);
            }
        }
    }
    emit_data_changed(&app);
    Ok(res)
}

// --- SETTINGS & BACKUP IPC ---
#[tauri::command]
fn cmd_get_settings(db: State<Database>) -> Result<AppSettings, String> {
    db.get_settings()
}

#[tauri::command]
fn cmd_save_settings(
    app: AppHandle,
    db: State<Database>,
    settings: AppSettings,
) -> Result<(), String> {
    let autostart = app.autolaunch();
    if settings.autostart {
        let _ = autostart.enable();
    } else {
        let _ = autostart.disable();
    }
    db.save_settings(&settings)?;
    emit_data_changed(&app);
    Ok(())
}

#[tauri::command]
fn cmd_export_backup_json(db: State<Database>) -> Result<String, String> {
    db.export_backup_json()
}

#[tauri::command]
fn cmd_import_backup_json(
    app: AppHandle,
    db: State<Database>,
    json: String,
) -> Result<ImportSummary, String> {
    let summary = db.import_backup_json(&json)?;
    emit_data_changed(&app);
    Ok(summary)
}

#[tauri::command]
fn cmd_export_events_ics(db: State<Database>) -> Result<String, String> {
    db.export_events_ics()
}

#[tauri::command]
fn cmd_write_text_file(path: String, content: String) -> Result<(), String> {
    let lower = path.to_lowercase();
    if !(lower.ends_with(".json") || lower.ends_with(".ics") || lower.ends_with(".md")) {
        return Err("Chỉ cho phép lưu các định dạng tệp .json, .ics hoặc .md.".into());
    }
    std::fs::write(&path, content).map_err(|e| format!("Không thể lưu file ({path}): {e}"))
}

#[tauri::command]
fn cmd_find_free_slots(db: State<Database>, min_duration_min: Option<i32>) -> Result<Vec<ai::FreeSlot>, String> {
    ai::find_free_slots(&db, Local::now().date_naive(), min_duration_min.unwrap_or(60))
}

#[tauri::command]
async fn cmd_generate_weekly_report(
    db: State<'_, Database>,
    ai_endpoint: Option<String>,
    ai_api_key: Option<String>,
    ai_model: Option<String>,
) -> Result<ai::WeeklyReportResponse, String> {
    ai::generate_weekly_report(
        &db,
        ai_endpoint.as_deref(),
        ai_api_key.as_deref(),
        ai_model.as_deref(),
    )
    .await
}

#[tauri::command]
fn cmd_list_attachments(
    db: State<Database>,
    target_type: String,
    target_id: String,
) -> Result<Vec<AttachmentItem>, String> {
    db.list_attachments(&target_type, &target_id)
}

#[tauri::command]
fn cmd_add_attachment(
    app: AppHandle,
    db: State<Database>,
    item: AttachmentItem,
) -> Result<(), String> {
    db.add_attachment(&item)?;
    emit_data_changed(&app);
    Ok(())
}

#[tauri::command]
fn cmd_delete_attachment(app: AppHandle, db: State<Database>, id: String) -> Result<(), String> {
    db.delete_attachment(&id)?;
    emit_data_changed(&app);
    Ok(())
}

#[tauri::command]
fn cmd_rollover_overdue_tasks(app: AppHandle, db: State<Database>) -> Result<usize, String> {
    let today = Local::now().format("%Y-%m-%d").to_string();
    let count = db.rollover_overdue_tasks(&today)?;
    emit_data_changed(&app);
    Ok(count)
}

#[tauri::command]
fn cmd_open_path_or_url(target: String) -> Result<(), String> {
    let trimmed = target.trim();
    if trimmed.is_empty() {
        return Err("Đường dẫn trống.".into());
    }
    let is_http = trimmed.starts_with("https://") || trimmed.starts_with("http://");
    let is_local_file = std::path::Path::new(trimmed).exists();
    if !is_http && !is_local_file {
        return Err("Chỉ cho phép mở đường dẫn web (http/https) hoặc tệp cục bộ hợp lệ.".into());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        // Use rundll32 FileProtocolHandler directly (no cmd.exe shell parsing -> safe with '&' in Teams/Zoom URLs)
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", trimmed])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Không thể mở ({trimmed}): {e}"))?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = trimmed;
        Ok(())
    }
}

#[tauri::command]
async fn cmd_toggle_quick_capture(app: AppHandle) -> Result<(), String> {
    windows::toggle_quick_capture_window(&app)
}

// --- ALARMS IPC ---
#[tauri::command]
fn cmd_get_pending_alarms(pending: State<PendingAlarms>) -> Vec<DueAlarm> {
    pending.0.lock().map(|v| v.clone()).unwrap_or_default()
}

#[tauri::command]
fn cmd_snooze_alarm(
    app: AppHandle,
    db: State<Database>,
    pending: State<PendingAlarms>,
    alarm_id: String,
    target_type: String,
    target_id: String,
    minutes: i64,
) -> Result<(), String> {
    reminder::snooze_alarm(&db, &target_type, &target_id, minutes, Local::now())?;
    if let Ok(mut list) = pending.0.lock() {
        list.retain(|a| a.id != alarm_id);
    }
    emit_data_changed(&app);
    Ok(())
}

#[tauri::command]
async fn cmd_complete_alarm(
    app: AppHandle,
    db: State<'_, Database>,
    pending: State<'_, PendingAlarms>,
    alarm_id: String,
    target_type: String,
    target_id: String,
    occurrence_key: String,
) -> Result<(), String> {
    reminder::complete_alarm(&db, &target_type, &target_id, &occurrence_key)?;
    if target_type == "task" {
        if let Ok(tasks) = db.list_tasks() {
            if let Some(t) = tasks.into_iter().find(|x| x.id == target_id && x.source == "ictc_api") {
                if let Some(ref ext_id) = t.external_id {
                    let _ = sync::push_task_status_to_ictc(&db, ext_id, "done").await;
                }
            }
        }
    }
    if let Ok(mut list) = pending.0.lock() {
        list.retain(|a| a.id != alarm_id);
    }
    emit_data_changed(&app);
    Ok(())
}

#[tauri::command]
fn cmd_dismiss_alarm(pending: State<PendingAlarms>, alarm_id: String) {
    if let Ok(mut list) = pending.0.lock() {
        list.retain(|a| a.id != alarm_id);
    }
}

#[tauri::command]
async fn cmd_test_alarm(app: AppHandle, pending: State<'_, PendingAlarms>) -> Result<(), String> {
    let alarm = DueAlarm {
        id: uuid::Uuid::new_v4().to_string(),
        target_type: "task".into(),
        target_id: "demo-test".into(),
        occurrence_key: Local::now().format("%Y-%m-%dT%H:%M").to_string(),
        title: "Kiểm tra thông báo ICTC Calendar Widget".into(),
        subtitle: "Âm thanh và cửa sổ báo thức đang hoạt động tốt".into(),
        scheduled_at: Local::now().format("%H:%M %d/%m/%Y").to_string(),
        source: "ictc_demo".into(),
    };
    if let Ok(mut list) = pending.0.lock() {
        list.push(alarm.clone());
    }
    windows::open_alarm_popup(&app, &alarm)
}

// --- UPDATER IPC ---
#[tauri::command]
async fn cmd_check_update(
    app: AppHandle,
    db: State<'_, Database>,
) -> Result<updater::UpdateCheckResult, String> {
    let lic = get_effective_license_status(&db)?;
    let settings = db.get_settings()?;
    let plan = Plan::from_str_lossy(&lic.state.plan);
    updater::check_for_update(&app, &plan, Some(&settings.updater_endpoint)).await
}

#[tauri::command]
async fn cmd_install_update(app: AppHandle, db: State<'_, Database>) -> Result<(), String> {
    let lic = get_effective_license_status(&db)?;
    let settings = db.get_settings()?;
    let plan = Plan::from_str_lossy(&lic.state.plan);
    updater::download_and_install_update(&app, &plan, Some(&settings.updater_endpoint)).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                        let app_handle = app.clone();
                        tauri::async_runtime::spawn(async move {
                            let _ = windows::toggle_quick_capture_window(&app_handle);
                        });
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .expect("cannot resolve app data dir");
            std::fs::create_dir_all(&data_dir).ok();
            let db_path = data_dir.join("ictc_calendar_widget.db");
            let db = Database::open(db_path).expect("cannot initialize SQLite database");

            // Enforce license limits gracefully on startup
            if let Ok(lic) = get_effective_license_status(&db) {
                let _ = license::enforce_plan_limits(&db, &Plan::from_str_lossy(&lic.state.plan));
            }

            app.manage(db);
            app.manage(PendingAlarms(Mutex::new(Vec::new())));

            // Restore visible desktop widgets off the main UI thread (prevents Windows WebView2 deadlock)
            let restore_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_millis(700)).await;
                if let Some(db) = restore_handle.try_state::<Database>() {
                    windows::restore_visible_widgets(&restore_handle, &db);
                }
            });

            // System Tray setup
            let open_item = MenuItem::with_id(app, "open_hub", "Mở ICTC Calendar Widget", true, None::<&str>)?;
            let quick_item = MenuItem::with_id(app, "quick_capture", "Nhập nhanh (Ctrl+Shift+Space)", true, None::<&str>)?;
            let toggle_widgets = MenuItem::with_id(app, "toggle_widgets", "Ẩn/Hiện tất cả Widget", true, None::<&str>)?;
            let unlock_widgets = MenuItem::with_id(app, "unlock_widgets", "Mở khóa vị trí tất cả Widget", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Thoát hoàn toàn", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &quick_item, &toggle_widgets, &unlock_widgets, &quit_item])?;

            // Register Global Shortcut Ctrl+Shift+Space
            {
                use tauri_plugin_global_shortcut::GlobalShortcutExt;
                let _ = app.global_shortcut().register("CommandOrControl+Shift+Space");
            }

            let _tray = TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .tooltip("ICTC Calendar Widget")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open_hub" => {
                        if let Some(win) = app.get_webview_window("hub") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                    "quick_capture" => {
                        let app_h = app.clone();
                        tauri::async_runtime::spawn(async move {
                            let _ = windows::toggle_quick_capture_window(&app_h);
                        });
                    }
                    "unlock_widgets" => {
                        let app_h = app.clone();
                        tauri::async_runtime::spawn(async move {
                            if let Some(db) = app_h.try_state::<Database>() {
                                if let Ok(widgets) = db.list_widgets() {
                                    for mut w in widgets {
                                        if w.locked {
                                            w.locked = false;
                                            let _ = db.upsert_widget(&w);
                                            let _ = windows::open_or_sync_widget_window(&app_h, &w);
                                        }
                                    }
                                    emit_data_changed(&app_h);
                                }
                            }
                        });
                    }
                    "toggle_widgets" => {
                        let app_h = app.clone();
                        tauri::async_runtime::spawn(async move {
                            if let Some(db) = app_h.try_state::<Database>() {
                                if let Ok(widgets) = db.list_widgets() {
                                    let any_visible = widgets.iter().any(|w| w.visible);
                                    let max_w = get_effective_license_status(&db)
                                        .map(|l| l.entitlements.max_widgets)
                                        .unwrap_or(2);
                                    let mut shown = 0usize;
                                    for mut w in widgets {
                                        if any_visible {
                                            if w.visible {
                                                w.visible = false;
                                                let _ = db.upsert_widget(&w);
                                                let _ = windows::open_or_sync_widget_window(&app_h, &w);
                                            }
                                        } else if shown < max_w {
                                            w.visible = true;
                                            shown += 1;
                                            let _ = db.upsert_widget(&w);
                                            let _ = windows::open_or_sync_widget_window(&app_h, &w);
                                        }
                                    }
                                    emit_data_changed(&app_h);
                                }
                            }
                        });
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        if let Some(win) = tray.app_handle().get_webview_window("hub") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                })
                .build(app)?;

            // Hide hub window when started with --minimized (autostart)
            if std::env::args().any(|a| a == "--minimized") {
                if let Some(hub) = app.get_webview_window("hub") {
                    let _ = hub.hide();
                }
            }

            // Close-to-tray behavior on main Hub window
            if let Some(hub) = app.get_webview_window("hub") {
                let app_handle = app.handle().clone();
                hub.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        let minimize = app_handle
                            .try_state::<Database>()
                            .and_then(|db| db.get_settings().ok())
                            .map(|s| s.minimize_to_tray)
                            .unwrap_or(true);
                        if minimize {
                            api.prevent_close();
                            if let Some(w) = app_handle.get_webview_window("hub") {
                                let _ = w.hide();
                            }
                        }
                    }
                });
            }

            // 15-second background Reminder Daemon
            let daemon_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let mut ticker = tokio::time::interval(std::time::Duration::from_secs(15));
                loop {
                    ticker.tick().await;
                    if let (Some(db), Some(pending)) = (
                        daemon_handle.try_state::<Database>(),
                        daemon_handle.try_state::<PendingAlarms>(),
                    ) {
                        let due = reminder::evaluate_due_reminders(&db, Local::now());
                        for alarm in due {
                            if let Ok(mut list) = pending.0.lock() {
                                list.push(alarm.clone());
                            }
                            let _ = windows::open_alarm_popup(&daemon_handle, &alarm);
                        }
                    }
                }
            });

            // 60-second automatic background ICTC Sync scheduler
            let sync_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let mut ticker = tokio::time::interval(std::time::Duration::from_secs(60));
                ticker.tick().await; // skip immediate tick at t=0
                loop {
                    ticker.tick().await;
                    if let Some(db) = sync_handle.try_state::<Database>() {
                        if let (Ok(lic), Ok(sources)) =
                            (get_effective_license_status(&db), sync::list_sync_sources(&db))
                        {
                            let now_utc = chrono::Utc::now();
                            for src in sources {
                                if !src.enabled {
                                    continue;
                                }
                                if src.provider == "ictc_ics" && !lic.entitlements.allow_ics_sync {
                                    continue;
                                }
                                if src.provider == "ictc_api" && !lic.entitlements.allow_ictc_api {
                                    continue;
                                }
                                let due = match src.last_sync_at.as_deref() {
                                    None => true,
                                    Some(ts) => chrono::DateTime::parse_from_rfc3339(ts)
                                        .map(|dt| {
                                            (now_utc - dt.with_timezone(&chrono::Utc)).num_minutes()
                                                >= src.sync_interval_min as i64
                                        })
                                        .unwrap_or(true),
                                };
                                if due {
                                    if sync::sync_source_now(&db, &src.id).await.is_ok() {
                                        emit_data_changed(&sync_handle);
                                    }
                                }
                            }
                        }
                    }
                }
            });

            // 10-second post-startup automatic Auto-Update check
            let update_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_secs(10)).await;
                if let Some(db) = update_handle.try_state::<Database>() {
                    if let (Ok(lic), Ok(settings)) =
                        (get_effective_license_status(&db), db.get_settings())
                    {
                        let plan = Plan::from_str_lossy(&lic.state.plan);
                        if let Ok(res) = updater::check_for_update(
                            &update_handle,
                            &plan,
                            Some(&settings.updater_endpoint),
                        )
                        .await
                        {
                            if res.available {
                                let _ = update_handle.emit("update-available", res);
                            }
                        }
                    }
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            lunar::cmd_get_lunar_month,
            lunar::cmd_get_lunar_day,
            lunar::cmd_lunar_to_solar,
            cmd_list_events,
            cmd_upsert_event,
            cmd_delete_event,
            cmd_list_tasks,
            cmd_upsert_task,
            cmd_delete_task,
            cmd_list_notes,
            cmd_upsert_note,
            cmd_delete_note,
            cmd_list_countdowns,
            cmd_upsert_countdown,
            cmd_delete_countdown,
            cmd_list_widgets,
            cmd_update_widget_config,
            cmd_list_sync_sources,
            cmd_upsert_sync_source,
            cmd_delete_sync_source,
            cmd_run_sync,
            cmd_list_sync_logs,
            cmd_get_license_status,
            cmd_activate_license,
            cmd_clear_license,
            cmd_get_settings,
            cmd_save_settings,
            cmd_export_backup_json,
            cmd_import_backup_json,
            cmd_export_events_ics,
            cmd_write_text_file,
            cmd_find_free_slots,
            cmd_generate_weekly_report,
            cmd_list_attachments,
            cmd_add_attachment,
            cmd_delete_attachment,
            cmd_rollover_overdue_tasks,
            cmd_open_path_or_url,
            cmd_toggle_quick_capture,
            cmd_get_pending_alarms,
            cmd_snooze_alarm,
            cmd_complete_alarm,
            cmd_dismiss_alarm,
            cmd_test_alarm,
            cmd_check_update,
            cmd_install_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ICTC Calendar Widget");
}
