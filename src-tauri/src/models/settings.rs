use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum ThemeMode {
    System,
    Night,
    Light,
    #[default]
    #[serde(other)]
    Dark,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    Ru,
    #[default]
    #[serde(other)]
    En,
}

fn default_language() -> Language {
    Language::En
}

fn default_backup_retention() -> usize {
    5
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum ReleaseChannel {
    Beta,
    Alpha,
    #[default]
    #[serde(other)]
    Stable,
}

impl ReleaseChannel {
    pub fn allows(self, version_type: &str) -> bool {
        match self {
            ReleaseChannel::Stable => version_type == "release",
            ReleaseChannel::Beta => version_type == "release" || version_type == "beta",
            ReleaseChannel::Alpha => true,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::ReleaseChannel;

    #[test]
    fn stable_channel_hides_prereleases() {
        assert!(ReleaseChannel::Stable.allows("release"));
        assert!(!ReleaseChannel::Stable.allows("beta"));
        assert!(!ReleaseChannel::Stable.allows("alpha"));
    }

    #[test]
    fn beta_channel_allows_beta_but_not_alpha() {
        assert!(ReleaseChannel::Beta.allows("release"));
        assert!(ReleaseChannel::Beta.allows("beta"));
        assert!(!ReleaseChannel::Beta.allows("alpha"));
    }

    #[test]
    fn alpha_channel_allows_everything() {
        for version_type in ["release", "beta", "alpha"] {
            assert!(ReleaseChannel::Alpha.allows(version_type));
        }
    }

    #[test]
    fn default_settings_use_english_language() {
        let settings = super::AppSettings::default();
        assert_eq!(settings.language, super::Language::En);

        let parsed: super::AppSettings = serde_json::from_str("{}").unwrap();
        assert_eq!(parsed.language, super::Language::En);

        let unknown: super::AppSettings = serde_json::from_str(r#"{"language":"xx"}"#).unwrap();
        assert_eq!(unknown.language, super::Language::En);

        let russian: super::AppSettings = serde_json::from_str(r#"{"language":"ru"}"#).unwrap();
        assert_eq!(russian.language, super::Language::Ru);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    pub theme: ThemeMode,
    pub data_dir: String,
    pub default_memory_mb: u64,
    pub max_concurrent_downloads: usize,
    pub close_on_launch: bool,
    pub close_to_tray: bool,
    pub language: Language,
    pub auto_backup_worlds: bool,
    pub backup_retention: usize,
    pub show_snapshots: bool,
    pub custom_java_paths: Vec<String>,
    pub release_channel: ReleaseChannel,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: ThemeMode::default(),
            data_dir: String::new(),
            default_memory_mb: 0,
            max_concurrent_downloads: 0,
            close_on_launch: false,
            close_to_tray: false,
            language: default_language(),
            auto_backup_worlds: false,
            backup_retention: default_backup_retention(),
            show_snapshots: false,
            custom_java_paths: Vec::new(),
            release_channel: ReleaseChannel::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemInfo {
    pub total_memory_mb: u64,
    pub available_memory_mb: u64,
    pub recommended_memory_mb: u64,
    pub cpu_cores: usize,
    pub os_name: String,
    pub arch: String,
    pub default_data_dir: String,
}
