use crate::error::AppError;
use crate::models::settings::{AppSettings, SystemInfo};
use crate::services::settings_service;
use crate::state::AppState;
use crate::storage::paths::AppPaths;
use std::path::PathBuf;
use tauri::State;

#[tauri::command]
pub async fn get_settings(state: State<'_, AppState>) -> Result<AppSettings, AppError> {
    let paths = AppPaths::discover()?;
    let settings = settings_service::load_or_init_settings(&paths).await?;
    state.apply_window_prefs(&settings);
    {
        let mut current = state.settings.lock().await;
        *current = Some(settings.clone());
    }
    Ok(settings)
}

#[tauri::command]
pub async fn save_settings_cmd(
    state: State<'_, AppState>,
    registry: State<'_, crate::services::launch_service::LaunchRegistry>,
    jobs: State<'_, crate::services::jobs::JobsRegistry>,
    settings: AppSettings,
) -> Result<AppSettings, AppError> {
    let paths = AppPaths::discover()?;

    // Папку данных нельзя менять на ходу: запущенная игра или идущие загрузки
    // продолжают писать в старую.
    if registry.has_active().await || jobs.has_active().await {
        let current_dir = {
            let current = state.settings.lock().await;
            current.as_ref().map(|saved| saved.data_dir.clone())
        };
        let current_dir = match current_dir {
            Some(dir) => dir,
            None => {
                settings_service::load_or_init_settings(&paths)
                    .await?
                    .data_dir
            }
        };
        if settings.data_dir.trim() != current_dir.trim() {
            return Err(AppError::Validation(
                "Дождитесь завершения запуска или активных загрузок".into(),
            ));
        }
    }

    let saved = settings_service::save_settings(&paths, settings).await?;
    state.apply_window_prefs(&saved);
    {
        let mut current = state.settings.lock().await;
        *current = Some(saved.clone());
    }
    jobs.ensure_loaded(std::path::Path::new(&saved.data_dir))
        .await;
    Ok(saved)
}

#[tauri::command]
pub async fn get_system_info() -> Result<SystemInfo, AppError> {
    let paths = AppPaths::discover()?;
    let mut info = settings_service::collect_system_info(&paths);
    if let Ok(settings) = settings_service::load_or_init_settings(&paths).await {
        info.default_data_dir = settings.data_dir;
    }
    Ok(info)
}

#[tauri::command]
pub async fn pick_directory() -> Result<Option<String>, AppError> {
    let file = tokio::task::spawn_blocking(|| {
        rfd::FileDialog::new()
            .set_title("Выберите папку для данных лаунчера")
            .pick_folder()
    })
    .await
    .map_err(|err| AppError::Process(format!("Ошибка диалога выбора папки: {err}")))?;
    Ok(file.map(|p| p.to_string_lossy().into_owned()))
}

#[tauri::command]
pub async fn validate_data_dir(path: String) -> Result<String, AppError> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation("Путь не может быть пустым".into()));
    }
    let p = PathBuf::from(trimmed);
    let existed = tokio::fs::try_exists(&p).await?;
    tokio::fs::create_dir_all(&p).await?;
    let test_file = p.join(format!(".hydro-write-test-{}", uuid::Uuid::new_v4()));
    if let Err(err) = tokio::fs::write(&test_file, b"ok").await {
        if !existed {
            let _ = tokio::fs::remove_dir(&p).await;
        }
        return Err(err.into());
    }
    let _ = tokio::fs::remove_file(&test_file).await;
    Ok(p.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn open_data_dir(state: State<'_, AppState>) -> Result<(), AppError> {
    let (_, data_dir) = crate::commands::shared::resolve_data_dir(&state).await?;
    tokio::fs::create_dir_all(&data_dir).await?;

    #[cfg(target_os = "windows")]
    std::process::Command::new("explorer")
        .arg(&data_dir)
        .spawn()
        .map_err(|e| AppError::Process(format!("Не удалось открыть папку: {e}")))?;

    #[cfg(target_os = "macos")]
    std::process::Command::new("open")
        .arg(&data_dir)
        .spawn()
        .map_err(|e| AppError::Process(format!("Не удалось открыть папку: {e}")))?;

    #[cfg(target_os = "linux")]
    std::process::Command::new("xdg-open")
        .arg(&data_dir)
        .spawn()
        .map_err(|e| AppError::Process(format!("Не удалось открыть папку: {e}")))?;

    Ok(())
}

#[tauri::command]
pub async fn check_launcher_update(
) -> Result<crate::services::launcher_update_service::LauncherUpdateInfo, AppError> {
    crate::services::launcher_update_service::check_launcher_update().await
}

/// Ссылки на веб-страницы, которые открываются из интерфейса.
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppLinks {
    pub modrinth_project: String,
    pub horizon_mod: String,
    pub repo: String,
    pub issues: String,
}

#[tauri::command]
pub fn get_app_links() -> AppLinks {
    use crate::config::endpoints::{
        HORIZON_WEB_MOD_URL, HYDRO_ISSUES_URL, HYDRO_REPO_URL, MODRINTH_WEB_PROJECT_URL,
    };
    AppLinks {
        modrinth_project: MODRINTH_WEB_PROJECT_URL.to_string(),
        horizon_mod: HORIZON_WEB_MOD_URL.to_string(),
        repo: HYDRO_REPO_URL.to_string(),
        issues: HYDRO_ISSUES_URL.to_string(),
    }
}

/// Выход из лаунчера: по желанию сначала останавливает запущенные игры.
#[tauri::command]
pub async fn quit_app(
    app: tauri::AppHandle,
    registry: State<'_, crate::services::launch_service::LaunchRegistry>,
    stop_games: bool,
) -> Result<(), AppError> {
    if stop_games {
        // Ждём, пока игра действительно завершится, а watcher успеет дописать
        // статистику и лог. Фиксированная пауза этого не гарантировала.
        registry
            .stop_all_and_wait(std::time::Duration::from_secs(5))
            .await;
    }
    app.exit(0);
    Ok(())
}

/// Открывает внешнюю ссылку в системном браузере. Разрешены только безопасные https-URL.
#[tauri::command]
pub async fn open_external_url(url: String) -> Result<(), AppError> {
    let target = validate_https_url(&url)?;

    #[cfg(target_os = "windows")]
    std::process::Command::new("explorer")
        .arg(&target)
        .spawn()
        .map_err(|e| AppError::Process(format!("Не удалось открыть ссылку: {e}")))?;

    #[cfg(target_os = "macos")]
    std::process::Command::new("open")
        .arg(&target)
        .spawn()
        .map_err(|e| AppError::Process(format!("Не удалось открыть ссылку: {e}")))?;

    #[cfg(target_os = "linux")]
    std::process::Command::new("xdg-open")
        .arg(&target)
        .spawn()
        .map_err(|e| AppError::Process(format!("Не удалось открыть ссылку: {e}")))?;

    Ok(())
}

fn validate_https_url(raw: &str) -> Result<String, AppError> {
    let target = raw.trim();
    if target.is_empty()
        || target.len() > 2048
        || target
            .chars()
            .any(|c| c.is_control() || c.is_whitespace() || matches!(c, '"' | '\'' | '`'))
    {
        return Err(AppError::Validation("Некорректная внешняя ссылка".into()));
    }
    let parsed = reqwest::Url::parse(target)
        .map_err(|_| AppError::Validation("Разрешены только корректные https-ссылки".into()))?;
    if parsed.scheme() != "https" || !parsed.has_host() || !parsed.username().is_empty() {
        return Err(AppError::Validation("Разрешены только https-ссылки".into()));
    }
    Ok(parsed.to_string())
}

#[cfg(test)]
mod tests {
    use super::validate_https_url;

    #[test]
    fn validates_external_https_urls() {
        assert_eq!(
            validate_https_url("https://github.com/nnnegrvpeni-lang/HydroLauncher/releases")
                .unwrap(),
            "https://github.com/nnnegrvpeni-lang/HydroLauncher/releases"
        );
        assert!(validate_https_url("http://example.com").is_err());
        assert!(validate_https_url("javascript:alert(1)").is_err());
        assert!(validate_https_url("https://example.com/?q=\"calc\"").is_err());
        assert!(validate_https_url("https://user:pass@example.com").is_err());
    }
}
