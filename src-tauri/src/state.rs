use crate::models::settings::AppSettings;
use std::sync::atomic::{AtomicBool, Ordering};
use tokio::sync::Mutex;

pub struct AppState {
    pub settings: Mutex<Option<AppSettings>>,
    // Mirrored atomically so sync window-close hooks don't block on the async mutex.
    close_to_tray: AtomicBool,
    close_on_launch: AtomicBool,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            settings: Mutex::new(None),
            close_to_tray: AtomicBool::new(false),
            close_on_launch: AtomicBool::new(false),
        }
    }

    pub fn apply_window_prefs(&self, settings: &AppSettings) {
        self.close_to_tray
            .store(settings.close_to_tray, Ordering::Relaxed);
        self.close_on_launch
            .store(settings.close_on_launch, Ordering::Relaxed);
    }

    pub fn close_to_tray(&self) -> bool {
        self.close_to_tray.load(Ordering::Relaxed)
    }

    pub fn close_on_launch(&self) -> bool {
        self.close_on_launch.load(Ordering::Relaxed)
    }
}

impl Default for AppState {
    fn default() -> Self {
        Self::new()
    }
}
