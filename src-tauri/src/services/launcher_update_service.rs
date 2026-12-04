//! Проверка обновлений самого лаунчера через GitHub Releases.
//!
//! Лаунчер ничего не скачивает автоматически: при наличии новой версии
//! интерфейс показывает тихую ссылку на страницу релиза.

use crate::config::endpoints::HYDRO_LATEST_RELEASE_API_URL;
use crate::error::AppResult;
use crate::services::downloader::{build_client, get_json_cached};
use serde::Deserialize;

#[derive(Debug, Deserialize)]
struct GitHubRelease {
    tag_name: String,
    html_url: String,
    published_at: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherUpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
    pub published_at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ParsedVersion {
    core: (u64, u64, u64),
    pre: Option<Vec<String>>,
}

impl Ord for ParsedVersion {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        self.core
            .cmp(&other.core)
            .then_with(|| match (&self.pre, &other.pre) {
                (None, None) => std::cmp::Ordering::Equal,
                (None, Some(_)) => std::cmp::Ordering::Greater,
                (Some(_), None) => std::cmp::Ordering::Less,
                (Some(a), Some(b)) => compare_prerelease(a, b),
            })
    }
}

impl PartialOrd for ParsedVersion {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}

fn compare_prerelease(a: &[String], b: &[String]) -> std::cmp::Ordering {
    for (left, right) in a.iter().zip(b.iter()) {
        let ord = match (left.parse::<u64>(), right.parse::<u64>()) {
            (Ok(ln), Ok(rn)) => ln.cmp(&rn),
            (Ok(_), Err(_)) => std::cmp::Ordering::Less,
            (Err(_), Ok(_)) => std::cmp::Ordering::Greater,
            (Err(_), Err(_)) => left.cmp(right),
        };
        if ord != std::cmp::Ordering::Equal {
            return ord;
        }
    }
    a.len().cmp(&b.len())
}

/// Разбирает `v0.1.2`, `0.1.2-beta.1` и подобные по SemVer (включая pre-release).
fn parse_version(raw: &str) -> Option<ParsedVersion> {
    let trimmed = raw.trim().trim_start_matches(['v', 'V']);
    let without_build = trimmed.split('+').next()?;
    let (core, pre) = match without_build.split_once('-') {
        Some((c, p)) if !p.trim().is_empty() => (
            c,
            Some(p.split('.').map(|s| s.trim().to_string()).collect()),
        ),
        _ => (without_build, None),
    };
    let mut parts = core.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next().unwrap_or("0").parse().ok()?;
    let patch = parts.next().unwrap_or("0").parse().ok()?;
    Some(ParsedVersion {
        core: (major, minor, patch),
        pre,
    })
}

pub async fn check_launcher_update() -> AppResult<LauncherUpdateInfo> {
    let current_version = env!("CARGO_PKG_VERSION").to_string();
    let client = build_client()?;
    let release: GitHubRelease = get_json_cached(&client, HYDRO_LATEST_RELEASE_API_URL).await?;
    let latest_version = release
        .tag_name
        .trim()
        .trim_start_matches(['v', 'V'])
        .to_string();

    let update_available = match (
        parse_version(&current_version),
        parse_version(&latest_version),
    ) {
        (Some(current), Some(latest)) => latest > current,
        _ => false,
    };

    Ok(LauncherUpdateInfo {
        current_version,
        latest_version,
        update_available,
        release_url: release.html_url,
        published_at: release.published_at,
    })
}

#[cfg(test)]
mod tests {
    use super::parse_version;

    #[test]
    fn parses_release_tags_and_compares_prereleases() {
        assert_eq!(parse_version("v0.1.2").unwrap().core, (0, 1, 2));
        assert_eq!(parse_version("0.2").unwrap().core, (0, 2, 0));
        assert!(parse_version("0.2.7").unwrap() > parse_version("0.2.7-beta.1").unwrap());
        assert!(parse_version("0.2.7-beta.2").unwrap() > parse_version("0.2.7-beta.1").unwrap());
        assert!(parse_version("nightly").is_none());
    }
}
