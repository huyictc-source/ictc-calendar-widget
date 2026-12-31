use crate::license::Plan;
use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use tauri_plugin_updater::UpdaterExt;

pub const DEFAULT_STABLE_ENDPOINT: &str =
    "https://github.com/huyictc-source/ictc-calendar-widget/releases/latest/download/latest.json";
pub const DEFAULT_ENTERPRISE_ENDPOINT: &str =
    "https://github.com/huyictc-source/ictc-calendar-widget/releases/latest/download/latest-enterprise.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub available: bool,
    pub current_version: String,
    pub latest_version: Option<String>,
    pub notes: Option<String>,
    pub channel: String,
    pub endpoint: String,
}

pub fn resolve_updater_endpoint(plan: &Plan, custom_override: Option<&str>) -> (String, String) {
    if let Some(custom) = custom_override {
        let trimmed = custom.trim();
        if !trimmed.is_empty() && (trimmed.starts_with("https://") || trimmed.starts_with("http://")) {
            return (trimmed.to_string(), "custom".to_string());
        }
    }
    match plan {
        Plan::Enterprise => (
            DEFAULT_ENTERPRISE_ENDPOINT.to_string(),
            "enterprise".to_string(),
        ),
        _ => (DEFAULT_STABLE_ENDPOINT.to_string(), "stable".to_string()),
    }
}

pub async fn check_for_update(
    app: &AppHandle,
    plan: &Plan,
    custom_override: Option<&str>,
) -> Result<UpdateCheckResult, String> {
    let (endpoint, channel) = resolve_updater_endpoint(plan, custom_override);
    let current_version = app.package_info().version.to_string();

    let parsed_url = tauri::Url::parse(&endpoint)
        .map_err(|e| format!("URL máy chủ cập nhật không hợp lệ: {e}"))?;

    let updater = app
        .updater_builder()
        .endpoints(vec![parsed_url])
        .map_err(|e| format!("Không thể cấu hình updater: {e}"))?
        .build()
        .map_err(|e| format!("Không thể khởi tạo updater: {e}"))?;

    match updater.check().await {
        Ok(Some(update)) => Ok(UpdateCheckResult {
            available: true,
            current_version,
            latest_version: Some(update.version.clone()),
            notes: update.body.clone(),
            channel,
            endpoint,
        }),
        Ok(None) => Ok(UpdateCheckResult {
            available: false,
            current_version,
            latest_version: None,
            notes: None,
            channel,
            endpoint,
        }),
        Err(e) => Err(format!("Không thể kiểm tra cập nhật từ {endpoint}: {e}")),
    }
}

pub async fn download_and_install_update(
    app: &AppHandle,
    plan: &Plan,
    custom_override: Option<&str>,
) -> Result<(), String> {
    let (endpoint, _) = resolve_updater_endpoint(plan, custom_override);
    let parsed_url = tauri::Url::parse(&endpoint)
        .map_err(|e| format!("URL máy chủ cập nhật không hợp lệ: {e}"))?;
    let updater = app
        .updater_builder()
        .endpoints(vec![parsed_url])
        .map_err(|e| e.to_string())?
        .build()
        .map_err(|e| e.to_string())?;

    if let Some(update) = updater.check().await.map_err(|e| e.to_string())? {
        update
            .download_and_install(|_, _| {}, || {})
            .await
            .map_err(|e| format!("Cài đặt bản cập nhật thất bại: {e}"))?;
        app.restart();
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_updater_channel_resolution() {
        let (u1, c1) = resolve_updater_endpoint(&Plan::Free, None);
        assert_eq!(u1, DEFAULT_STABLE_ENDPOINT);
        assert_eq!(c1, "stable");

        let (u2, c2) = resolve_updater_endpoint(&Plan::Enterprise, None);
        assert_eq!(u2, DEFAULT_ENTERPRISE_ENDPOINT);
        assert_eq!(c2, "enterprise");

        let (u3, c3) =
            resolve_updater_endpoint(&Plan::Enterprise, Some("https://intranet.ictc.vn/latest.json"));
        assert_eq!(u3, "https://intranet.ictc.vn/latest.json");
        assert_eq!(c3, "custom");
    }
}
