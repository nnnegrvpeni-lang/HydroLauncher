import type { LauncherUpdateInfo } from '../api';

export function visibleUpdate(
  info: LauncherUpdateInfo | null,
  dismissedVersion: string | null,
): LauncherUpdateInfo | null {
  if (!info || !info.updateAvailable) return null;
  if (dismissedVersion && dismissedVersion === info.latestVersion) return null;
  return info;
}
