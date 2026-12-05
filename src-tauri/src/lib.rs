mod sidecar;

use sidecar::{BackendConnection, SidecarManager};
use tauri::{Manager, RunEvent};

#[tauri::command]
fn get_backend_connection(state: tauri::State<'_, SidecarManager>) -> BackendConnection {
    state.connection.clone()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let sidecar = SidecarManager::spawn().expect("Failed to start PyForge Python Core Engine");

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(sidecar)
        .invoke_handler(tauri::generate_handler![get_backend_connection])
        .build(tauri::generate_context!())
        .expect("Failed to build PyForge desktop application");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            if let Some(manager) = app_handle.try_state::<SidecarManager>() {
                manager.shutdown();
            }
        }
    });
}
