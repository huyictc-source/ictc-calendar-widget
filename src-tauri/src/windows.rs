use crate::db::Database;
use crate::models::WidgetConfig;
use crate::reminder::DueAlarm;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

pub fn open_or_sync_widget_window(app: &AppHandle, cfg: &WidgetConfig) -> Result<(), String> {
    let label = cfg.widget_id.clone();
    if let Some(win) = app.get_webview_window(&label) {
        if cfg.visible {
            let _ = win.set_always_on_top(cfg.always_on_top);
            let _ = win.set_ignore_cursor_events(cfg.locked);
            let _ = win.show();
            let _ = win.emit("widget-config-updated", cfg);
        } else {
            let _ = win.hide();
        }
        return Ok(());
    }

    if !cfg.visible {
        return Ok(());
    }

    let route_hash = format!("#/widget/{}/{}", cfg.widget_type, cfg.widget_id);
    let init_script = format!("window.__ICTC_ROUTE__ = {:?};", route_hash);
    let win = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
        .initialization_script(&init_script)
        .title(&cfg.title)
        .inner_size(cfg.width as f64, cfg.height as f64)
        .position(cfg.x as f64, cfg.y as f64)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .skip_taskbar(true)
        .always_on_top(cfg.always_on_top)
        .resizable(true)
        .build()
        .map_err(|e| format!("Không thể tạo cửa sổ widget {label}: {e}"))?;

    let _ = win.set_ignore_cursor_events(cfg.locked);

    let app_clone = app.clone();
    let wid = cfg.widget_id.clone();
    let win_clone = win.clone();
    win.on_window_event(move |event| match event {
        tauri::WindowEvent::Moved(pos) => {
            if pos.x < -10000 || pos.y < -10000 {
                return;
            }
            let scale = win_clone.scale_factor().unwrap_or(1.0);
            let lx = (pos.x as f64 / scale).round() as i32;
            let ly = (pos.y as f64 / scale).round() as i32;
            if let Some(db) = app_clone.try_state::<Database>() {
                if let Ok(mut list) = db.list_widgets() {
                    if let Some(w) = list.iter_mut().find(|w| w.widget_id == wid) {
                        w.x = lx;
                        w.y = ly;
                        let _ = db.upsert_widget(w);
                    }
                }
            }
        }
        tauri::WindowEvent::Resized(size) => {
            if size.width < 120 || size.height < 40 {
                return;
            }
            let scale = win_clone.scale_factor().unwrap_or(1.0);
            let lw = (size.width as f64 / scale).round() as u32;
            let lh = (size.height as f64 / scale).round() as u32;
            if let Some(db) = app_clone.try_state::<Database>() {
                if let Ok(mut list) = db.list_widgets() {
                    if let Some(w) = list.iter_mut().find(|w| w.widget_id == wid) {
                        w.width = lw;
                        w.height = lh;
                        let _ = db.upsert_widget(w);
                    }
                }
            }
        }
        _ => {}
    });

    Ok(())
}

pub fn restore_visible_widgets(app: &AppHandle, db: &Database) {
    if let Ok(widgets) = db.list_widgets() {
        for w in widgets {
            if w.visible {
                let _ = open_or_sync_widget_window(app, &w);
            }
        }
    }
}

pub fn open_alarm_popup(app: &AppHandle, alarm: &DueAlarm) -> Result<(), String> {
    let label = format!("alarm-{}", alarm.id.chars().take(8).collect::<String>());
    if let Some(win) = app.get_webview_window(&label) {
        let _ = win.show();
        let _ = win.set_focus();
        return Ok(());
    }
    let route_hash = format!("#/alarm/{}", alarm.id);
    let init_script = format!("window.__ICTC_ROUTE__ = {:?};", route_hash);
    WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
        .initialization_script(&init_script)
        .title("Nhắc việc — ICTC Calendar Widget")
        .inner_size(390.0, 250.0)
        .center()
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .resizable(false)
        .build()
        .map_err(|e| format!("Không thể mở cửa sổ báo thức: {e}"))?;
    Ok(())
}

pub fn toggle_quick_capture_window(app: &AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("quick-capture") {
        if win.is_visible().unwrap_or(false) {
            let _ = win.hide();
        } else {
            let _ = win.center();
            let _ = win.show();
            let _ = win.set_focus();
        }
        return Ok(());
    }
    let init_script = "window.__ICTC_ROUTE__ = \"#/quick-capture\";";
    WebviewWindowBuilder::new(app, "quick-capture", WebviewUrl::App("index.html".into()))
        .initialization_script(init_script)
        .title("Nhập nhanh — ICTC Calendar Widget")
        .inner_size(580.0, 148.0)
        .center()
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .resizable(false)
        .build()
        .map_err(|e| format!("Không thể mở thanh nhập nhanh: {e}"))?;
    Ok(())
}
