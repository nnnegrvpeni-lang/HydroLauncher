use crate::error::{AppError, AppResult};
use crate::services::launch_service::LaunchRegistry;
use crate::state::AppState;
use crate::storage::paths::AppPaths;
use std::path::PathBuf;
use tauri::State;

/// Не даёт менять файлы сборки, пока игра пишет в них.
pub async fn ensure_instance_idle(registry: &LaunchRegistry, instance_id: &str) -> AppResult<()> {
    if registry.contains(instance_id).await {
        return Err(AppError::Validation(
            "Дождитесь завершения запуска или остановите игру".into(),
        ));
    }
    Ok(())
}

/// Занимает слот сборки на время разрушительной операции. Проверка «сборка
/// свободна» и сама операция выполняются без окна, в которое мог бы вклиниться
/// запуск: иначе игра стартовала бы с файлами, которые сейчас перезаписываются.
pub async fn with_instance_reserved<T, F>(
    registry: &LaunchRegistry,
    instance_id: &str,
    action: F,
) -> AppResult<T>
where
    F: std::future::Future<Output = AppResult<T>>,
{
    if !registry.try_reserve_quiet(instance_id).await {
        return Err(AppError::Validation(
            "Дождитесь завершения запуска или остановите игру".into(),
        ));
    }
    let result = action.await;
    registry.release(instance_id).await;
    result
}

pub async fn resolve_data_dir(state: &State<'_, AppState>) -> AppResult<(AppPaths, PathBuf)> {
    let paths = AppPaths::discover()?;
    let data_dir = data_dir(&paths, state).await?;
    Ok((paths, data_dir))
}

/// Вычисляет актуальную папку данных: пользовательская настройка
/// или системная директория приложения по умолчанию.
pub async fn data_dir(paths: &AppPaths, state: &State<'_, AppState>) -> AppResult<PathBuf> {
    let cached = {
        let settings_guard = state.settings.lock().await;
        settings_guard.as_ref().map(|s| s.data_dir.clone())
    };
    let dir = match cached {
        Some(dir) => dir,
        None => {
            let loaded = crate::services::settings_service::load_or_init_settings(paths).await?;
            let mut settings_guard = state.settings.lock().await;
            let active = settings_guard.get_or_insert_with(|| {
                state.apply_window_prefs(&loaded);
                loaded.clone()
            });
            active.data_dir.clone()
        }
    };
    let data = PathBuf::from(dir);
    tokio::fs::create_dir_all(&data).await?;
    Ok(data)
}

/// Проверяет `instance_id` на обход путей и существование в `instances.json`.
pub async fn verify_instance(
    paths: &AppPaths,
    data_dir: &std::path::Path,
    instance_id: &str,
) -> AppResult<crate::models::instance::Instance> {
    let safe_id = crate::storage::paths::validate_single_segment(
        instance_id,
        "Некорректный идентификатор сборки",
    )?;
    let instances = crate::services::instance_service::load_instances(paths, data_dir).await?;
    instances
        .into_iter()
        .find(|item| item.id == safe_id)
        .ok_or_else(|| AppError::NotFound("Сборка не найдена".into()))
}
