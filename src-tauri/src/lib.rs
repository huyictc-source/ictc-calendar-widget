pub mod crypto;
pub mod db;
pub mod lunar;
pub mod models;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            lunar::cmd_get_lunar_month,
            lunar::cmd_get_lunar_day,
            lunar::cmd_lunar_to_solar,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ICTC Calendar Widget");
}
