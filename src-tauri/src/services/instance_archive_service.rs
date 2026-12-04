use crate::error::{AppError, AppResult};
use crate::models::events::LaunchProgressEvent;
use crate::models::instance::{
    default_background, default_icon, CreateInstanceRequest, EngineKind, Instance, ModLoaderKind,
    UpdateInstanceRequest,
};
use crate::services::instance_service;
use crate::storage::paths::AppPaths;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use tauri::{AppHandle, Emitter};

const ARCHIVE_FORMAT: u32 = 1;
const MANIFEST_NAME: &str = "hydro-instance.json";
const GAME_PREFIX: &str = "game";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedInstanceArchive {
    pub path: String,
    pub size_bytes: u64,
}

fn default_auto_update_horizon() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct InstanceArchiveManifest {
    format: u32,
    name: String,
    minecraft_version: String,
    engine: EngineKind,
    loader: ModLoaderKind,
    loader_version: Option<String>,
    #[serde(default = "default_auto_update_horizon")]
    auto_update_horizon: bool,
    memory_mb_override: Option<u64>,
    /// Игнорируется при импорте: путь привязан к чужой машине.
    #[allow(dead_code)]
    java_path_override: Option<String>,
    #[serde(default)]
    jvm_args: Vec<String>,
    /// В архивах старых версий поля нет — тогда аргументов игры просто не было.
    #[serde(default)]
    game_args: Vec<String>,
    #[serde(default = "default_icon")]
    icon: String,
    #[serde(default = "default_background")]
    background: String,
}

#[derive(Debug, Clone)]
struct ArchiveFile {
    archive_path: String,
    source: PathBuf,
    size: u64,
}

/// Что складываем в полный архив: миры, моды и конфиги, без логов и скриншотов.
fn collect_archive_files(game_dir: &Path) -> Vec<ArchiveFile> {
    let mut files = Vec::new();

    for dir in [
        "mods",
        "config",
        "defaultconfigs",
        "saves",
        "resourcepacks",
        "shaderpacks",
        "horizon-mods",
        "horizon-native-mods",
    ] {
        let root = game_dir.join(dir);
        if !root.is_dir() {
            continue;
        }
        let mut stack = vec![(root, dir.to_string())];
        while let Some((current, prefix)) = stack.pop() {
            let Ok(entries) = std::fs::read_dir(&current) else {
                continue;
            };
            for entry in entries.flatten() {
                let path = entry.path();
                let Ok(file_type) = entry.file_type() else {
                    continue;
                };
                if file_type.is_symlink() {
                    continue;
                }
                let name = entry.file_name().to_string_lossy().to_string();
                let relative = format!("{prefix}/{name}");
                if file_type.is_dir() {
                    stack.push((path, relative));
                } else if let Ok(meta) = entry.metadata() {
                    files.push(ArchiveFile {
                        archive_path: format!("{GAME_PREFIX}/{relative}"),
                        source: path,
                        size: meta.len(),
                    });
                }
            }
        }
    }

    for name in ["options.txt", "servers.dat"] {
        let path = game_dir.join(name);
        if path.is_file() {
            if let Ok(meta) = std::fs::metadata(&path) {
                files.push(ArchiveFile {
                    archive_path: format!("{GAME_PREFIX}/{name}"),
                    source: path,
                    size: meta.len(),
                });
            }
        }
    }

    files.sort_by(|a, b| a.archive_path.cmp(&b.archive_path));
    files
}

/// Уже сжатые файлы не тратим время на повторное deflate.
fn already_compressed(path: &Path) -> bool {
    let extension = path
        .extension()
        .and_then(|ext| ext.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();
    matches!(
        extension.as_str(),
        "jar"
            | "zip"
            | "png"
            | "jpg"
            | "jpeg"
            | "webp"
            | "ogg"
            | "mca"
            | "mcr"
            | "hnmod"
            | "hmod"
            | "hshader"
            | "gz"
            | "xz"
            | "zst"
    )
}

fn write_archive(
    target: &Path,
    manifest: &[u8],
    files: &[ArchiveFile],
    on_progress: impl Fn(u64, u64, &str),
) -> AppResult<()> {
    use zip::write::SimpleFileOptions;

    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let output = std::fs::File::create(target)?;
    let mut zip = zip::ZipWriter::new(output);

    zip.start_file(
        MANIFEST_NAME,
        SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated),
    )?;
    zip.write_all(manifest)?;

    let total: u64 = files.iter().map(|file| file.size).sum::<u64>().max(1);
    let mut done = 0u64;
    for (index, file) in files.iter().enumerate() {
        let method = if already_compressed(&file.source) {
            zip::CompressionMethod::Stored
        } else {
            zip::CompressionMethod::Deflated
        };
        zip.start_file(
            file.archive_path.clone(),
            SimpleFileOptions::default().compression_method(method),
        )?;
        let mut input = std::fs::File::open(&file.source)?;
        std::io::copy(&mut input, &mut zip)?;
        done = done.saturating_add(file.size);
        if index % 16 == 0 || index + 1 == files.len() {
            on_progress(done, total, &file.archive_path);
        }
    }

    zip.finish()?;
    Ok(())
}

/// `app` необязателен: CLI импортирует и экспортирует архивы без окна и
/// событий прогресса, а десктопный интерфейс передаёт `AppHandle`.
pub async fn export_instance(
    app: Option<&AppHandle>,
    paths: &AppPaths,
    data_dir: &Path,
    instance: &Instance,
    target: &Path,
) -> AppResult<ExportedInstanceArchive> {
    let game_dir = paths.instance_game_dir(data_dir, &instance.id);
    let manifest = InstanceArchiveManifest {
        format: ARCHIVE_FORMAT,
        name: instance.name.clone(),
        minecraft_version: instance.minecraft_version.clone(),
        engine: instance.engine,
        loader: instance.loader,
        loader_version: instance.loader_version.clone(),
        auto_update_horizon: instance.auto_update_horizon,
        memory_mb_override: instance.memory_mb_override,
        java_path_override: instance.java_path_override.clone(),
        jvm_args: instance.jvm_args.clone(),
        game_args: instance.game_args.clone(),
        icon: instance.icon.clone(),
        background: instance.background.clone(),
    };
    let manifest_bytes = serde_json::to_vec_pretty(&manifest)?;

    let target_owned = target.to_path_buf();
    let app_for_task = app.cloned();
    let instance_id = instance.id.clone();
    let written = tokio::task::spawn_blocking(move || {
        let files = collect_archive_files(&game_dir);
        write_archive(
            &target_owned,
            &manifest_bytes,
            &files,
            |done, total, name| {
                let percent = if total == 0 {
                    0.0
                } else {
                    (done as f64 / total as f64) * 100.0
                };
                let relative = name.trim_start_matches("game/");
                if let Some(app) = app_for_task.as_ref() {
                    let _ = app.emit(
                        "launch://progress",
                        LaunchProgressEvent {
                            instance_id: instance_id.clone(),
                            stage: "archive".to_string(),
                            message: format!("Экспорт сборки: {relative}"),
                            current: done,
                            total,
                            percent,
                        },
                    );
                }
            },
        )
    })
    .await
    .map_err(|e| AppError::Process(format!("Не удалось экспортировать сборку: {e}")))?;

    if let Err(err) = written {
        let _ = tokio::fs::remove_file(target).await;
        return Err(err);
    }

    if let Some(app) = app {
        let _ = app.emit(
            "launch://progress",
            LaunchProgressEvent {
                instance_id: instance.id.clone(),
                stage: "done".to_string(),
                message: "Экспорт завершён".to_string(),
                current: 1,
                total: 1,
                percent: 100.0,
            },
        );
    }

    let size_bytes = tokio::fs::metadata(target).await?.len();
    Ok(ExportedInstanceArchive {
        path: target.to_string_lossy().into_owned(),
        size_bytes,
    })
}

fn extract_game_files(
    mut archive: zip::ZipArchive<std::fs::File>,
    game_dir: &Path,
    on_progress: impl Fn(usize, usize),
) -> AppResult<()> {
    // Архив приходит извне: ограничиваем распаковку, чтобы повреждённый или
    // специально собранный файл не заполнил диск.
    const MAX_EXTRACT_BYTES: u64 = 8 * 1024 * 1024 * 1024;
    const MAX_EXTRACT_ENTRIES: usize = 200_000;

    let total = archive.len();
    let mut extracted_entries = 0usize;
    let mut extracted_bytes = 0u64;
    for index in 0..total {
        let mut entry = archive.by_index(index)?;
        let Some(relative) = entry.enclosed_name() else {
            continue;
        };

        let mut components = relative.components();
        let is_game = matches!(
            components.next(),
            Some(Component::Normal(name)) if name == std::ffi::OsStr::new(GAME_PREFIX)
        );
        if !is_game {
            continue;
        }
        let rest: PathBuf = components.collect();
        if rest.as_os_str().is_empty() {
            continue;
        }

        extracted_entries += 1;
        if extracted_entries > MAX_EXTRACT_ENTRIES {
            return Err(AppError::Validation(
                "В архиве сборки слишком много файлов".into(),
            ));
        }

        let out_path = game_dir.join(&rest);
        if entry.is_dir() {
            std::fs::create_dir_all(&out_path)?;
            continue;
        }
        if crate::storage::archive::is_zip_symlink(&entry) {
            continue;
        }
        if let Some(parent) = out_path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let mut out_file = std::fs::File::create(&out_path)?;
        let remaining = MAX_EXTRACT_BYTES.saturating_sub(extracted_bytes);
        let written = crate::storage::archive::copy_bounded(
            &mut entry,
            &mut out_file,
            remaining,
            "Архив сборки больше допустимого размера",
        )
        .inspect_err(|_| {
            drop(std::fs::remove_file(&out_path));
        })?;
        extracted_bytes = extracted_bytes.saturating_add(written);

        if index % 16 == 0 || index + 1 == total {
            on_progress(index + 1, total);
        }
    }
    Ok(())
}

pub async fn unique_name(paths: &AppPaths, data_dir: &Path, base: &str) -> AppResult<String> {
    let existing: HashSet<String> = instance_service::load_instances(paths, data_dir)
        .await?
        .into_iter()
        .map(|instance| instance.name.to_lowercase())
        .collect();

    let base = base.trim();
    let base: String = if base.is_empty() {
        "Импорт".to_string()
    } else {
        base.chars().take(80).collect()
    };
    if !existing.contains(&base.to_lowercase()) {
        return Ok(base);
    }

    for index in 2..1000 {
        let candidate = if index == 2 {
            format!("{base} (импорт)")
        } else {
            format!("{base} (импорт {index})")
        };
        if !existing.contains(&candidate.to_lowercase()) {
            return Ok(candidate);
        }
    }
    Err(AppError::Validation(
        "Слишком много сборок с одинаковым названием".into(),
    ))
}

pub async fn import_instance(
    app: Option<&AppHandle>,
    paths: &AppPaths,
    data_dir: &Path,
    source: &Path,
) -> AppResult<Instance> {
    if !tokio::fs::try_exists(source).await.unwrap_or(false) {
        return Err(AppError::NotFound("Архив сборки не найден".into()));
    }

    let source_owned = source.to_path_buf();
    let (archive, manifest) = tokio::task::spawn_blocking(move || -> AppResult<_> {
        if !source_owned.is_file() {
            return Err(AppError::NotFound("Архив сборки не найден".into()));
        }
        let file = std::fs::File::open(&source_owned)?;
        let mut archive = zip::ZipArchive::new(file)
            .map_err(|e| AppError::Validation(format!("Некорректный архив сборки: {e}")))?;

        let manifest: InstanceArchiveManifest = {
            let mut entry = archive.by_name(MANIFEST_NAME).map_err(|_| {
                AppError::Validation(
                    "В архиве нет hydro-instance.json — это не экспорт HydroLauncher".into(),
                )
            })?;
            let bytes = crate::storage::archive::read_bounded(
                &mut entry,
                1024 * 1024,
                "Манифест сборки слишком большой",
            )?;
            serde_json::from_slice(&bytes)
                .map_err(|e| AppError::Validation(format!("Некорректный манифест сборки: {e}")))?
        };
        Ok((archive, manifest))
    })
    .await
    .map_err(|e| AppError::Process(format!("Не удалось открыть архив сборки: {e}")))??;

    if manifest.format != ARCHIVE_FORMAT {
        return Err(AppError::Validation(
            "Неподдерживаемая версия архива сборки".into(),
        ));
    }
    if manifest.minecraft_version.trim().is_empty() {
        return Err(AppError::Validation(
            "В манифесте не указана версия Minecraft".into(),
        ));
    }

    let name = unique_name(paths, data_dir, &manifest.name).await?;
    let created = instance_service::create_instance(
        paths,
        data_dir,
        CreateInstanceRequest {
            name,
            minecraft_version: manifest.minecraft_version.clone(),
            engine: manifest.engine,
            loader: manifest.loader,
            loader_version: manifest.loader_version.clone(),
            icon: Some(manifest.icon.clone()),
            background: Some(manifest.background.clone()),
        },
    )
    .await?;

    let updated = match instance_service::update_instance(
        paths,
        data_dir,
        UpdateInstanceRequest {
            id: created.id.clone(),
            name: created.name.clone(),
            memory_mb_override: manifest.memory_mb_override,
            // Java с чужой машины не применяем: путь почти наверняка чужой,
            // а подставлять его в запуск процесса небезопасно.
            java_path_override: None,
            jvm_args: manifest.jvm_args,
            game_args: manifest.game_args,
            loader_version: manifest.loader_version,
            auto_update_horizon: manifest.auto_update_horizon,
            icon: None,
            background: None,
        },
    )
    .await
    {
        Ok(instance) => instance,
        Err(err) => {
            // Не оставляем полуимпортированную сборку с настройками по умолчанию.
            let _ = instance_service::delete_instance(paths, data_dir, &created.id).await;
            return Err(err);
        }
    };

    let game_dir = paths.instance_game_dir(data_dir, &updated.id);
    let app_for_task = app.cloned();
    let instance_id = updated.id.clone();
    let extracted = tokio::task::spawn_blocking(move || {
        extract_game_files(archive, &game_dir, |done, total| {
            let percent = if total == 0 {
                0.0
            } else {
                (done as f64 / total as f64) * 100.0
            };
            if let Some(app) = app_for_task.as_ref() {
                let _ = app.emit(
                    "launch://progress",
                    LaunchProgressEvent {
                        instance_id: instance_id.clone(),
                        stage: "archive".to_string(),
                        message: "Импорт сборки…".to_string(),
                        current: done as u64,
                        total: total as u64,
                        percent,
                    },
                );
            }
        })
    })
    .await
    .map_err(|e| AppError::Process(format!("Не удалось распаковать сборку: {e}")))?;

    if let Err(err) = extracted {
        let _ = instance_service::delete_instance(paths, data_dir, &updated.id).await;
        return Err(err);
    }

    if let Some(app) = app {
        let _ = app.emit(
            "launch://progress",
            LaunchProgressEvent {
                instance_id: updated.id.clone(),
                stage: "done".to_string(),
                message: "Импорт завершён".to_string(),
                current: 1,
                total: 1,
                percent: 100.0,
            },
        );
    }

    Ok(updated)
}

/// Импорт папки, полученной распаковкой архива HydroLauncher: манифест лежит
/// рядом с `game/`, поэтому файлы просто копируются в новую сборку.
pub async fn import_instance_folder(
    paths: &AppPaths,
    data_dir: &Path,
    source: &Path,
) -> AppResult<Instance> {
    if !source.is_dir() {
        return Err(AppError::NotFound("Папка сборки не найдена".into()));
    }
    let game_source = source.join(GAME_PREFIX);
    if !game_source.is_dir() {
        return Err(AppError::Validation(
            "В папке нет game/ — это не экспорт HydroLauncher".into(),
        ));
    }

    let manifest_path = source.join(MANIFEST_NAME);
    let bytes = tokio::fs::read(&manifest_path).await.map_err(|_| {
        AppError::Validation(
            "В папке нет hydro-instance.json — это не экспорт HydroLauncher".into(),
        )
    })?;
    let manifest: InstanceArchiveManifest = serde_json::from_slice(&bytes)
        .map_err(|e| AppError::Validation(format!("Некорректный манифест сборки: {e}")))?;

    if manifest.format != ARCHIVE_FORMAT {
        return Err(AppError::Validation(
            "Неподдерживаемая версия архива сборки".into(),
        ));
    }
    if manifest.minecraft_version.trim().is_empty() {
        return Err(AppError::Validation(
            "В манифесте не указана версия Minecraft".into(),
        ));
    }

    let name = unique_name(paths, data_dir, &manifest.name).await?;
    let created = instance_service::create_instance(
        paths,
        data_dir,
        CreateInstanceRequest {
            name,
            minecraft_version: manifest.minecraft_version.clone(),
            engine: manifest.engine,
            loader: manifest.loader,
            loader_version: manifest.loader_version.clone(),
            icon: Some(manifest.icon.clone()),
            background: Some(manifest.background.clone()),
        },
    )
    .await?;

    let updated = match instance_service::update_instance(
        paths,
        data_dir,
        UpdateInstanceRequest {
            id: created.id.clone(),
            name: created.name.clone(),
            memory_mb_override: manifest.memory_mb_override,
            // Чужой путь к Java не переносим: он почти наверняка не существует
            // на этой машине.
            java_path_override: None,
            jvm_args: manifest.jvm_args,
            game_args: manifest.game_args,
            loader_version: manifest.loader_version,
            auto_update_horizon: manifest.auto_update_horizon,
            icon: None,
            background: None,
        },
    )
    .await
    {
        Ok(instance) => instance,
        Err(err) => {
            let _ = instance_service::delete_instance(paths, data_dir, &created.id).await;
            return Err(err);
        }
    };

    let game_dir = paths.instance_game_dir(data_dir, &updated.id);
    if let Err(err) = instance_service::copy_dir_recursive(&game_source, &game_dir).await {
        let _ = instance_service::delete_instance(paths, data_dir, &updated.id).await;
        return Err(err);
    }

    Ok(updated)
}

#[cfg(test)]
mod tests {
    use super::already_compressed;
    use std::path::Path;
    #[test]
    fn detects_already_compressed_files() {
        assert!(already_compressed(Path::new("mod.jar")));
        assert!(already_compressed(Path::new("icon.PNG")));
        assert!(already_compressed(Path::new("region.mca")));
        assert!(!already_compressed(Path::new("options.txt")));
        assert!(!already_compressed(Path::new("config.json")));
    }
}
