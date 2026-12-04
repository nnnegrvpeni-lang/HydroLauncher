use crate::config::endpoints::ADOPTIUM_API_BASE_URL;
use crate::error::{AppError, AppResult};
use crate::models::java::JavaRuntime;
use crate::services::downloader::download_file_fresh;
use crate::storage::json_store::lock_key;
use crate::storage::paths::AppPaths;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime};
use tokio::process::Command;

/// `java -version` не должен вешать интерфейс: зависший процесс убиваем.
const PROBE_TIMEOUT: Duration = Duration::from_secs(10);
/// Повторно опрашивать ту же Java на каждом запуске незачем.
const PROBE_TTL: Duration = Duration::from_secs(10 * 60);

type ProbeCacheEntry = (Instant, Option<SystemTime>, JavaRuntime);
type ProbeCacheMap = Mutex<HashMap<PathBuf, ProbeCacheEntry>>;

fn probe_cache() -> &'static ProbeCacheMap {
    static CACHE: OnceLock<ProbeCacheMap> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn file_mtime(path: &Path) -> Option<SystemTime> {
    std::fs::metadata(path).ok().and_then(|m| m.modified().ok())
}

fn cached_probe(exec: &Path) -> Option<JavaRuntime> {
    let current_mtime = file_mtime(exec);
    let guard = probe_cache().lock().ok()?;
    let (checked_at, saved_mtime, runtime) = guard.get(exec)?;
    if checked_at.elapsed() < PROBE_TTL && *saved_mtime == current_mtime {
        Some(runtime.clone())
    } else {
        None
    }
}

fn cache_probe(exec: &Path, runtime: &JavaRuntime) {
    let mtime = file_mtime(exec);
    if let Ok(mut guard) = probe_cache().lock() {
        guard.insert(exec.to_path_buf(), (Instant::now(), mtime, runtime.clone()));
    }
}

pub struct JavaService {
    client: reqwest::Client,
}

impl JavaService {
    pub fn new() -> Self {
        Self {
            client: crate::services::downloader::build_client()
                .unwrap_or_else(|_| reqwest::Client::new()),
        }
    }

    pub async fn detect_system_runtimes(
        &self,
        extra_paths: &[String],
    ) -> AppResult<Vec<JavaRuntime>> {
        let mut candidates: Vec<PathBuf> = Vec::new();

        if let Ok(java_home) = std::env::var("JAVA_HOME") {
            let home = PathBuf::from(java_home);
            candidates.push(home.join("bin").join(java_exec_name()));
            candidates.push(home.join(java_exec_name()));
        }
        if let Ok(path_var) = std::env::var("PATH") {
            for dir in std::env::split_paths(&path_var) {
                candidates.push(dir.join(java_exec_name()));
            }
        }
        for extra in extra_paths {
            let path = PathBuf::from(extra.trim());
            if path.as_os_str().is_empty() {
                continue;
            }
            if path.is_dir() {
                candidates.push(path.join("bin").join(java_exec_name()));
                candidates.push(path.join(java_exec_name()));
            } else {
                candidates.push(path);
            }
        }
        candidates.extend(well_known_locations());

        let mut found: Vec<JavaRuntime> = Vec::new();
        let mut seen: Vec<PathBuf> = Vec::new();

        for candidate in candidates {
            if !candidate.is_file() {
                continue;
            }
            let canonical = candidate.canonicalize().unwrap_or(candidate.clone());
            if seen.contains(&canonical) {
                continue;
            }
            seen.push(canonical.clone());

            if let Ok(runtime) = probe_java(&candidate).await {
                found.push(runtime);
            }
        }

        Ok(found)
    }

    pub async fn list_managed_runtimes(
        &self,
        paths: &AppPaths,
        data_dir: &Path,
    ) -> AppResult<Vec<JavaRuntime>> {
        let runtimes_dir = paths.runtimes_dir(data_dir);
        if !tokio::fs::try_exists(&runtimes_dir).await? {
            return Ok(Vec::new());
        }

        let mut result = Vec::new();
        let mut entries = tokio::fs::read_dir(&runtimes_dir).await?;
        while let Some(entry) = entries.next_entry().await? {
            let entry_path = entry.path();
            if !entry_path.is_dir() {
                continue;
            }
            let home_dir = find_java_home_dir(&entry_path).unwrap_or(entry_path);
            let exec = home_dir.join("bin").join(java_exec_name());
            if exec.is_file() {
                if let Ok(mut runtime) = probe_java(&exec).await {
                    runtime.is_managed = true;
                    result.push(runtime);
                }
            }
        }
        Ok(result)
    }

    /// Скачивает рантайм заново. Замок на мажорную версию не даёт двум
    /// запускам одновременно распаковывать архивы в одну папку.
    pub async fn download_runtime(
        &self,
        paths: &AppPaths,
        data_dir: &Path,
        major_version: u32,
    ) -> AppResult<JavaRuntime> {
        let _guard = lock_key(&format!("java-install:{major_version}")).await;
        self.download_runtime_locked(paths, data_dir, major_version)
            .await
    }

    async fn download_runtime_locked(
        &self,
        paths: &AppPaths,
        data_dir: &Path,
        major_version: u32,
    ) -> AppResult<JavaRuntime> {
        let download_url = adoptium_binary_url(major_version);
        let runtimes_dir = paths.runtimes_dir(data_dir);
        tokio::fs::create_dir_all(&runtimes_dir).await?;

        // Качаем и распаковываем во временную папку, чтобы не удалять рабочий
        // рантайм до подтверждения, что новый архив скачался и исправен.
        let stage_dir = runtimes_dir.join(format!(
            ".tmp-jdk-{}-{}",
            major_version,
            uuid::Uuid::new_v4()
        ));
        tokio::fs::create_dir_all(&stage_dir).await?;

        let archive_name = default_archive_name(major_version);
        let archive_path = stage_dir.join(&archive_name);
        if let Err(err) = download_file_fresh(&self.client, &download_url, &archive_path).await {
            let _ = tokio::fs::remove_dir_all(&stage_dir).await;
            return Err(err);
        }

        let archive_clone = archive_path.clone();
        let stage_clone = stage_dir.clone();
        let extract_result =
            tokio::task::spawn_blocking(move || extract_archive(&archive_clone, &stage_clone))
                .await
                .map_err(|e| AppError::Process(format!("Ошибка распаковки Java: {e}")));
        let _ = tokio::fs::remove_file(&archive_path).await;
        if let Err(err) = extract_result.and_then(|inner| inner) {
            let _ = tokio::fs::remove_dir_all(&stage_dir).await;
            return Err(err);
        }

        let staged_home = find_java_home_dir(&stage_dir)?;
        let staged_exec = staged_home.join("bin").join(java_exec_name());
        if !staged_exec.is_file() {
            let _ = tokio::fs::remove_dir_all(&stage_dir).await;
            return Err(AppError::JavaRequired(format!(
                "После распаковки JDK {} не найден исполняемый файл java",
                major_version
            )));
        }

        let dest_dir = runtimes_dir.join(format!("jdk-{}", major_version));
        if tokio::fs::try_exists(&dest_dir).await? {
            tokio::fs::remove_dir_all(&dest_dir).await?;
        }
        tokio::fs::rename(&stage_dir, &dest_dir).await?;

        let home_dir = find_java_home_dir(&dest_dir)?;
        let exec = home_dir.join("bin").join(java_exec_name());
        let mut runtime = probe_java(&exec).await?;
        runtime.is_managed = true;
        Ok(runtime)
    }

    /// Возвращает существующий управляемый рантайм нужной мажорной версии
    /// или скачивает и распаковывает его.
    pub async fn ensure_runtime(
        &self,
        paths: &AppPaths,
        data_dir: &Path,
        major_version: u32,
    ) -> AppResult<JavaRuntime> {
        if let Some(existing) = self
            .find_managed_runtime(paths, data_dir, major_version)
            .await?
        {
            return Ok(existing);
        }

        let _guard = lock_key(&format!("java-install:{major_version}")).await;
        // Пока ждали замок, рантайм мог скачать другой запуск.
        if let Some(existing) = self
            .find_managed_runtime(paths, data_dir, major_version)
            .await?
        {
            return Ok(existing);
        }
        self.download_runtime_locked(paths, data_dir, major_version)
            .await
    }

    async fn find_managed_runtime(
        &self,
        paths: &AppPaths,
        data_dir: &Path,
        major_version: u32,
    ) -> AppResult<Option<JavaRuntime>> {
        Ok(self
            .list_managed_runtimes(paths, data_dir)
            .await?
            .into_iter()
            .find(|runtime| runtime.major_version == major_version))
    }

    /// Определяет имя архива (если нужно отдельно от загрузки).
    #[allow(dead_code)]
    async fn resolve_archive_name(&self, _url: &str, major_version: u32) -> AppResult<String> {
        Ok(default_archive_name(major_version))
    }
}

impl Default for JavaService {
    fn default() -> Self {
        Self::new()
    }
}

/// Прямой redirect-endpoint Adoptium, отдающий архив последнего GA-релиза JRE.
fn adoptium_binary_url(major_version: u32) -> String {
    format!(
        "{}/binary/latest/{}/ga/{}/{}/jre/hotspot/normal/eclipse?project=jdk",
        ADOPTIUM_API_BASE_URL,
        major_version,
        adoptium_os(),
        adoptium_arch()
    )
}

fn adoptium_os() -> &'static str {
    match std::env::consts::OS {
        "windows" => "windows",
        "macos" => "mac",
        "linux" => "linux",
        other => other,
    }
}

fn adoptium_arch() -> &'static str {
    match std::env::consts::ARCH {
        "x86_64" => "x64",
        "x86" => "x32",
        "aarch64" => "aarch64",
        other => other,
    }
}

fn default_archive_name(major_version: u32) -> String {
    if std::env::consts::OS == "windows" {
        format!("temurin-{}.zip", major_version)
    } else {
        format!("temurin-{}.tar.gz", major_version)
    }
}

fn java_exec_name() -> &'static str {
    if std::env::consts::OS == "windows" {
        "java.exe"
    } else {
        "java"
    }
}

fn well_known_locations() -> Vec<PathBuf> {
    if std::env::consts::OS != "windows" {
        return Vec::new();
    }
    let mut result = Vec::new();
    let roots = [
        "C:\\Program Files\\Java",
        "C:\\Program Files (x86)\\Java",
        "C:\\Program Files\\Eclipse Adoptium",
        "C:\\Program Files\\Microsoft",
        "C:\\Program Files\\Amazon Corretto",
        "C:\\Program Files\\Zulu",
    ];
    for root in roots {
        if let Ok(entries) = std::fs::read_dir(root) {
            for entry in entries.flatten() {
                result.push(entry.path().join("bin").join(java_exec_name()));
            }
        }
    }
    result
}

pub async fn probe_java(exec: &Path) -> AppResult<JavaRuntime> {
    if let Some(cached) = cached_probe(exec) {
        return Ok(cached);
    }

    let command = async {
        let mut probe = Command::new(exec);
        probe.arg("-version").kill_on_drop(true);
        crate::services::process_ext::hide_console(&mut probe);
        probe.output().await
    };
    let output = tokio::time::timeout(PROBE_TIMEOUT, command)
        .await
        .map_err(|_| {
            AppError::Process(format!(
                "Java не ответила за {} секунд: {}",
                PROBE_TIMEOUT.as_secs(),
                exec.display()
            ))
        })?
        .map_err(|e| {
            AppError::Process(format!("Не удалось запустить '{}': {}", exec.display(), e))
        })?;

    if !output.status.success() {
        return Err(AppError::Process(format!(
            "Java '{}' завершилась с кодом {:?}",
            exec.display(),
            output.status.code()
        )));
    }

    // java -version пишет сведения о версии в stderr. Первой строкой может
    // быть предупреждение (JAVA_TOOL_OPTIONS, _JAVA_OPTIONS), поэтому ищем
    // именно строку с версией, а не берём первую попавшуюся.
    let stderr = String::from_utf8_lossy(&output.stderr);
    let version_line = first_version_line(&stderr);

    let (version, major) = parse_java_version(&version_line)?;

    let runtime = JavaRuntime {
        path: exec.to_string_lossy().into_owned(),
        version,
        major_version: major,
        vendor: detect_vendor(&version_line),
        arch: std::env::consts::ARCH.to_string(),
        is_managed: false,
    };
    cache_probe(exec, &runtime);
    Ok(runtime)
}

fn detect_vendor(version_line: &str) -> String {
    let lowered = version_line.to_lowercase();
    if lowered.contains("temurin") || lowered.contains("adoptium") {
        "Eclipse Temurin".into()
    } else if lowered.contains("corretto") {
        "Amazon Corretto".into()
    } else if lowered.contains("zulu") {
        "Azul Zulu".into()
    } else if lowered.contains("oracle") {
        "Oracle JDK".into()
    } else if lowered.contains("openjdk") {
        "OpenJDK".into()
    } else {
        "Unknown".into()
    }
}

fn first_version_line(output: &str) -> String {
    output
        .lines()
        .find(|line| line.to_ascii_lowercase().contains("version \""))
        .or_else(|| output.lines().next())
        .unwrap_or("")
        .trim()
        .to_string()
}

fn parse_java_version(version_line: &str) -> AppResult<(String, u32)> {
    // Примеры: 'java version "17.0.11"' | 'openjdk version "21.0.3"'
    let quoted = version_line
        .split('"')
        .nth(1)
        .ok_or_else(|| {
            AppError::JavaRequired(format!(
                "Не удалось разобрать версию Java: {}",
                version_line
            ))
        })?
        .to_string();

    let major: u32 = if quoted.starts_with("1.") {
        // Старая схема: 1.8.0_401 — это Java 8, а не Java 1. Иначе поиск
        // установленной Java 8 по majorVersion из манифеста не сработает.
        quoted
            .split('.')
            .nth(1)
            .and_then(|v| v.split(['-', '+', '_']).next())
            .and_then(|v| v.parse().ok())
            .ok_or_else(|| {
                AppError::JavaRequired(format!("Некорректный номер версии Java: {}", quoted))
            })?
    } else {
        quoted
            .split('.')
            .next()
            .and_then(|v| v.split(['-', '+', '_']).next())
            .and_then(|v| v.parse().ok())
            .ok_or_else(|| {
                AppError::JavaRequired(format!("Некорректный номер версии Java: {}", quoted))
            })?
    };

    Ok((quoted, major))
}

fn extract_archive(archive_path: &Path, dest_dir: &Path) -> AppResult<()> {
    let name = archive_path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();

    if name.ends_with(".zip") {
        let file = std::fs::File::open(archive_path)?;
        let mut zip = zip::ZipArchive::new(std::io::BufReader::new(file))?;
        zip.extract(dest_dir)?;
        return Ok(());
    }

    if name.ends_with(".tar.gz") {
        let gz = flate2::read::GzDecoder::new(std::fs::File::open(archive_path)?);
        let mut archive = tar::Archive::new(gz);
        archive.unpack(dest_dir)?;
        return Ok(());
    }

    Err(AppError::Validation(format!(
        "Неизвестный формат архива Java-рантайма: {}",
        name
    )))
}

fn find_java_home_dir(dest_dir: &Path) -> AppResult<PathBuf> {
    if dest_dir.join("bin").is_dir() {
        return Ok(dest_dir.to_path_buf());
    }
    if dest_dir.join("Contents/Home/bin").is_dir() {
        return Ok(dest_dir.join("Contents/Home"));
    }
    let entries = std::fs::read_dir(dest_dir)?;
    for entry in entries {
        let path = entry?.path();
        if path.join("bin").is_dir() {
            return Ok(path);
        }
        if path.join("Contents/Home/bin").is_dir() {
            return Ok(path.join("Contents/Home"));
        }
    }
    Ok(dest_dir.to_path_buf())
}

#[cfg(test)]
mod tests {
    use super::{detect_vendor, first_version_line, parse_java_version};

    #[test]
    fn skips_warning_lines_before_the_version() {
        let output = "Picked up JAVA_TOOL_OPTIONS: -Xmx1G\nopenjdk version \"21.0.5\" 2024-10-15\nOpenJDK Runtime Environment\n";
        assert_eq!(
            first_version_line(output),
            "openjdk version \"21.0.5\" 2024-10-15"
        );
    }

    #[test]
    fn falls_back_to_the_first_line_without_a_version_match() {
        assert_eq!(first_version_line("unexpected output"), "unexpected output");
        assert_eq!(first_version_line(""), "");
    }

    #[test]
    fn parses_current_and_legacy_version_schemes() {
        assert_eq!(
            parse_java_version("openjdk version \"21.0.5\" 2024-10-15").unwrap(),
            ("21.0.5".into(), 21)
        );
        assert_eq!(
            parse_java_version("java version \"17.0.11\" 2024-04-16").unwrap(),
            ("17.0.11".into(), 17)
        );
        // 1.8 — это Java 8: иначе установленная Java 8 не находится по
        // majorVersion из манифеста и лаунчер качает её заново.
        assert_eq!(
            parse_java_version("java version \"1.8.0_401\"").unwrap(),
            ("1.8.0_401".into(), 8)
        );
        assert_eq!(
            parse_java_version("openjdk version \"21-ea\"").unwrap(),
            ("21-ea".into(), 21)
        );
        assert_eq!(
            parse_java_version("openjdk version \"21.0.5+11\"").unwrap(),
            ("21.0.5+11".into(), 21)
        );
    }

    #[test]
    fn rejects_lines_without_a_quoted_version() {
        assert!(parse_java_version("Picked up JAVA_TOOL_OPTIONS: -Xmx1G").is_err());
        assert!(parse_java_version("openjdk version \"next\"").is_err());
    }

    #[test]
    fn detects_vendors_case_insensitively() {
        assert_eq!(
            detect_vendor("openjdk version \"21\" 2024-10-15 LTS"),
            "OpenJDK"
        );
        assert_eq!(
            detect_vendor("OpenJDK Runtime Environment Temurin-21.0.5+11"),
            "Eclipse Temurin"
        );
        assert_eq!(detect_vendor("java version \"1.8.0_401\""), "Unknown");
    }
}
