mod analytics;

#[tauri::command]
fn record_behavior_event(
    app: tauri::AppHandle,
    payload: analytics::BehaviorEventPayload,
) -> Result<(), String> {
    analytics::record_behavior_event(&app, payload)
}

#[tauri::command]
fn list_behavior_events(
    app: tauri::AppHandle,
    limit: Option<u32>,
) -> Result<Vec<analytics::BehaviorEventRecord>, String> {
    analytics::list_behavior_events(&app, limit.unwrap_or(100))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![record_behavior_event, list_behavior_events])
        .setup(|app| {
            analytics::initialize_behavior_history(&app.handle())?;

            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
