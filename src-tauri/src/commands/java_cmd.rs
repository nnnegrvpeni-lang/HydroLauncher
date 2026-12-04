use crate::commands::shared;
use crate::error::AppError;
use crate::models::java::JavaRuntime;
use crate::services::java_service::JavaService;
use crate::services::settings_service;
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub async fn get_java_runtimes(state: State<'_, AppState>) -> Result<Vec<JavaRuntime>, AppError> {
    let (paths, data_dir) = shared::resolve_data_dir(&state).await?;
    let custom_java_paths = {
        let guard = state.settings.lock().await;
        match &*guard {
            Some(s) => s.custom_java_paths.clone(),
            None => {
                settings_service::load_or_init_settings(&paths)
                    .await?
                    .custom_java_paths
            }
        }
    };
    let service = JavaService::new();

    let mut all = service.detect_system_runtimes(&custom_java_paths).await?;

    if let Ok(managed) = service.list_managed_runtimes(&paths, &data_dir).await {
        for runtime in managed {
            if !all.iter().any(|r| r.path == runtime.path) {
                all.push(runtime);
            }
        }
    }

    Ok(all)
}

#[tauri::command]
pub async fn download_java_runtime(
    state: State<'_, AppState>,
    major_version: u32,
) -> Result<JavaRuntime, AppError> {
    let (paths, data_dir) = shared::resolve_data_dir(&state).await?;
    let service = JavaService::new();

    service
        .download_runtime(&paths, &data_dir, major_version)
        .await
}
