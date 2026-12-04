import { invoke } from './invoke';

export const THEME_CHANNEL = 'hydro://theme-changed';

export type ThemeMode = 'system' | 'dark' | 'night' | 'light';

/** Канал обновлений контента: стабильный скрывает бета- и альфа-сборки. */
export type ReleaseChannel = 'stable' | 'beta' | 'alpha';

export interface AppSettings {
  theme: ThemeMode;
  dataDir: string;
  defaultMemoryMb: number;
  maxConcurrentDownloads: number;
  closeOnLaunch: boolean;
  closeToTray: boolean;
  language: 'ru' | 'en';
  autoBackupWorlds: boolean;
  backupRetention: number;
  showSnapshots: boolean;
  customJavaPaths: string[];
  releaseChannel: ReleaseChannel;
}

export interface StorageCategory { id: string; sizeBytes: number }
export interface InstanceStorage {
  id: string; name: string; totalBytes: number; worldsBytes: number;
  modsBytes: number; backupsBytes: number; logsBytes: number;
}
export interface StorageReport {
  totalBytes: number; categories: StorageCategory[]; instances: InstanceStorage[];
}
export type DropKind = 'modpack' | 'instance' | 'prism' | 'world' | 'resourcepack' | 'mod' | 'unknown';
export interface DropItem {
  path: string; fileName: string; kind: DropKind; sizeBytes: number; isDir: boolean; hint: string | null;
}
export interface DropImportResult { kind: DropKind; instanceId: string; name: string }

export interface SystemInfo {
  totalMemoryMb: number;
  availableMemoryMb: number;
  /** Рекомендуемый лимит памяти, рассчитанный по объёму ОЗУ. */
  recommendedMemoryMb: number;
  cpuCores: number;
  osName: string;
  arch: string;
  defaultDataDir: string;
}

export type EngineKind = 'java' | 'horizon';
export type ModLoaderKind = 'vanilla' | 'fabric' | 'forge' | 'neoforge' | 'quilt';

export interface Instance {
  id: string;
  name: string;
  minecraftVersion: string;
  engine: EngineKind;
  loader: ModLoaderKind;
  loaderVersion: string | null;
  autoUpdateHorizon: boolean;
  memoryMbOverride: number | null;
  javaPathOverride: string | null;
  jvmArgs: string[];
  gameArgs: string[];
  /** ID иллюстрации из `public/instance-icons`; пустая строка — выбрать по id. */
  icon: string;
  /** ID градиентного фона; пустая строка — выбрать по id. */
  background: string;
  createdAt: string;
  lastPlayedAt: string | null;
  playTimeSeconds: number;
}

export interface CreateInstanceRequest {
  name: string;
  minecraftVersion: string;
  engine: EngineKind;
  loader: ModLoaderKind;
  loaderVersion?: string | null;
  icon?: string | null;
  background?: string | null;
}

export interface UpdateInstanceRequest {
  id: string;
  name: string;
  memoryMbOverride: number | null;
  javaPathOverride: string | null;
  jvmArgs: string[];
  gameArgs?: string[];
  loaderVersion?: string | null;
  autoUpdateHorizon?: boolean;
  icon?: string | null;
  background?: string | null;
}

export type AccountKind = 'offline' | 'microsoft';

export interface OfflineAccount {
  id: string;
  kind: AccountKind;
  username: string;
  uuid: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface AccountsStore {
  activeAccountId: string | null;
  accounts: OfflineAccount[];
}

export type SkinVariant = 'classic' | 'slim';

export interface CapeInfo {
  id: string;
  name: string;
  active: boolean;
}

export interface SkinProfile {
  accountId: string;
  id: string;
  name: string;
  variant: SkinVariant;
  textureUrl: string | null;
  textureDataUrl: string | null;
  capes: CapeInfo[];
}

export interface JavaRuntime {
  path: string;
  version: string;
  majorVersion: number;
  vendor: string;
  arch: string;
  isManaged: boolean;
}

export interface VersionSummary {
  id: string;
  type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha';
  url: string;
  time: string;
  releaseTime: string;
  sha1: string | null;
}

export interface VersionManifest {
  latest: { release: string; snapshot: string };
  versions: VersionSummary[];
}

export interface VersionCatalog {
  manifest: VersionManifest;
}

export interface LaunchProgress {
  instanceId: string;
  stage: string;
  message: string;
  current: number;
  total: number;
  percent: number;
}

export interface GameLog {
  instanceId: string;
  stream: string;
  line: string;
  timestamp: string;
}

export interface GameState {
  instanceId: string;
  state: 'idle' | 'preparing' | 'launching' | 'running' | 'exited' | 'crashed';
  exitCode: number | null;
}

export type JobStatus =
  | 'queued'
  | 'running'
  | 'paused'
  | 'canceling'
  | 'succeeded'
  | 'failed'
  | 'canceled';

export type JobKind = 'prepare' | 'modInstall' | 'modpack' | 'import';

export interface JobRetry {
  /** Команда бэкенда для повтора с теми же аргументами. */
  command: string;
  args: Record<string, unknown>;
}

export interface DownloadJob {
  id: string;
  kind: JobKind;
  title: string;
  instanceId: string | null;
  status: JobStatus;
  message: string;
  current: number;
  total: number;
  percent: number;
  error: string | null;
  retry: JobRetry | null;
  createdAt: string;
  updatedAt: string;
}

export interface ModrinthSearchHit {
  projectId: string;
  projectType?: string;
  slug: string;
  title: string;
  description: string;
  author: string;
  iconUrl: string | null;
  downloads: number;
  categories: string[];
  versions: string[];
}

export interface ModrinthSearchResult {
  hits: ModrinthSearchHit[];
  totalHits: number;
}

export interface SearchModrinthRequest {
  query: string;
  projectType?: string;
  category?: string;
  loader?: ModLoaderKind;
  gameVersion?: string;
  limit?: number;
  offset?: number;
}

export interface InstalledModFile {
  fileName: string;
  kind: 'mod' | 'shader' | 'resourcepack';
  sizeBytes: number;
  projectId: string | null;
  title: string | null;
  iconUrl: string | null;
  versionId: string | null;
  versionNumber: string | null;
  /** SHA-1 на момент установки. */
  sha1: string | null;
}

export interface ModrinthGalleryImage {
  url: string;
  title: string | null;
  description: string | null;
}

export interface ModrinthProjectDetails {
  id: string;
  projectType?: string;
  slug: string;
  title: string;
  description: string;
  body: string;
  iconUrl: string | null;
  downloads: number;
  followers: number;
  categories: string[];
  loaders: string[];
  gameVersions: string[];
  sourceUrl: string | null;
  gallery: ModrinthGalleryImage[];
}

export interface ModrinthVersionInfo {
  id: string;
  name: string;
  versionNumber: string;
  versionType: string;
  gameVersions: string[];
  loaders: string[];
  datePublished: string;
  downloads: number;
}

export interface SearchHorizonModsRequest {
  query: string;
  kind?: string;
  category?: string;
  limit?: number;
  offset?: number;
}

export interface HorizonModSearchHit {
  id: string;
  kind: string;
  name: string;
  summary: string;
  author: string;
  icon: string | null;
  downloads: number;
  categories: string[];
  latestVersion: string | null;
}

export interface HorizonModsSearchResult {
  hits: HorizonModSearchHit[];
  totalHits: number;
}

export interface HorizonModVersionInfo {
  version: string;
  published: string;
  game: string;
  fileName: string;
  fileSize: number;
}

export interface HorizonModDetails {
  id: string;
  kind: string;
  name: string;
  summary: string;
  description: string;
  author: string;
  icon: string | null;
  downloads: number;
  categories: string[];
  screenshots: string[];
  source: string | null;
  license: string | null;
  versions: HorizonModVersionInfo[];
}

export interface QuickPlayWorld {
  folderName: string;
  modifiedMs: number;
  iconDataUrl: string | null;
}

export interface QuickPlayServer {
  id: string;
  name: string;
  address: string;
  favorite: boolean;
}

export interface ServerStatus {
  online: boolean;
  playersOnline: number;
  playersMax: number;
  latencyMs: number;
  version: string | null;
  motd: string | null;
}

export interface InstanceQuickPlay {
  worlds: QuickPlayWorld[];
  servers: QuickPlayServer[];
}

export interface InstanceWorld {
  folderName: string;
  modifiedMs: number;
  sizeBytes: number;
  iconDataUrl: string | null;
}

export interface WorldBackupEntry {
  worldFolder: string;
  fileName: string;
  createdMs: number;
  sizeBytes: number;
}

export interface ExportedInstanceArchive {
  path: string;
  sizeBytes: number;
}

export interface ExportedMrpack {
  path: string;
  sizeBytes: number;
}

export interface HorizonCleanupResult {
  removedTags: string[];
  freedBytes: number;
}

export interface QuickPlayTarget {
  kind: 'world' | 'server';
  value: string;
}

export interface ModUpdateInfo {
  fileName: string;
  projectId: string;
  currentVersionId: string;
  currentVersionNumber: string;
  latestVersionId: string;
  latestVersionNumber: string;
  /** `release`, `beta` или `alpha`. */
  latestChannel: string;
  latestFileSize: number;
  latestPublished: string | null;
  /** Локальный файл заменён вручную и будет перезаписан обновлением. */
  localModified: boolean;
}

export interface InstanceScreenshot {
  fileName: string;
  modifiedMs: number;
  sizeBytes: number;
  dataUrl: string | null;
}

export interface HorizonReleaseSummary {
  tagName: string;
  name: string;
  publishedAt: string | null;
}

export interface HorizonUpdateInfo {
  installed: boolean;
  updateAvailable: boolean;
  tagName: string;
  installedTag: string | null;
  currentUpdatedAt: string | null;
  latestUpdatedAt: string | null;
}

export interface InstalledHorizonBinary {
  tagName: string;
  updatedAt: string | null;
  assetSize: number;
}

export interface LauncherUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseUrl: string;
  publishedAt: string | null;
}

/** Веб-ссылки, которые открываются из интерфейса (заданы в endpoints.rs). */
export interface AppLinks {
  modrinthProject: string;
  horizonMod: string;
  repo: string;
  issues: string;
}

export const api = {
  // Аккаунты
  getAccounts: () => invoke<AccountsStore>('get_accounts'),
  createAccount: (username: string) => invoke<AccountsStore>('create_account', { username }),
  setActiveAccount: (accountId: string) => invoke<AccountsStore>('set_active_account', { accountId }),
  renameAccount: (accountId: string, username: string) =>
    invoke<AccountsStore>('rename_account', { accountId, username }),
  deleteAccount: (accountId: string) => invoke<AccountsStore>('delete_account', { accountId }),
  getActiveAccount: () => invoke<OfflineAccount | null>('get_active_account'),
  microsoftLogin: () => invoke<AccountsStore>('microsoft_login'),

  // Скины и плащи
  getSkin: (accountId: string) => invoke<SkinProfile>('get_skin', { accountId }),
  uploadSkin: (accountId: string, filePath: string, variant: SkinVariant) =>
    invoke<SkinProfile>('upload_skin', { accountId, filePath, variant }),
  resetSkin: (accountId: string) => invoke<SkinProfile>('reset_skin', { accountId }),
  equipCape: (accountId: string, capeId: string) =>
    invoke<SkinProfile>('equip_cape', { accountId, capeId }),
  removeCape: (accountId: string) => invoke<SkinProfile>('remove_cape', { accountId }),
  pickSkinFile: () => invoke<string | null>('pick_skin_file'),

  // Сборки
  getInstances: () => invoke<Instance[]>('get_instances'),
  createInstance: (request: CreateInstanceRequest) => invoke<Instance>('create_instance', { request }),
  updateInstance: (request: UpdateInstanceRequest) => invoke<Instance>('update_instance', { request }),
  deleteInstance: (instanceId: string) => invoke<void>('delete_instance', { instanceId }),
  duplicateInstance: (instanceId: string) =>
    invoke<Instance>('duplicate_instance', { instanceId }),
  openInstanceFolder: (instanceId: string, subfolder?: 'mods' | 'game') =>
    invoke<void>('open_instance_folder', { instanceId, subfolder }),
  getInstanceQuickPlay: (instanceId: string) =>
    invoke<InstanceQuickPlay>('get_instance_quick_play', { instanceId }),
  addQuickServer: (instanceId: string, name: string, address: string) =>
    invoke<QuickPlayServer[]>('add_quick_server', { instanceId, name, address }),
  removeQuickServer: (instanceId: string, serverId: string) =>
    invoke<QuickPlayServer[]>('remove_quick_server', { instanceId, serverId }),
  toggleQuickServerFavorite: (instanceId: string, serverId: string) =>
    invoke<QuickPlayServer[]>('toggle_quick_server_favorite', { instanceId, serverId }),
  pingServer: (address: string) => invoke<ServerStatus>('ping_server', { address }),
  getInstanceScreenshots: (instanceId: string) =>
    invoke<InstanceScreenshot[]>('get_instance_screenshots', { instanceId }),
  deleteInstanceScreenshot: (instanceId: string, fileName: string) =>
    invoke<void>('delete_instance_screenshot', { instanceId, fileName }),
  openScreenshotFile: (instanceId: string, fileName: string) =>
    invoke<void>('open_screenshot_file', { instanceId, fileName }),
  readInstanceLog: (instanceId: string, maxLines?: number) =>
    invoke<string[]>('read_instance_log', { instanceId, maxLines }),
  openInstanceLog: (instanceId: string) =>
    invoke<void>('open_instance_log', { instanceId }),
  listInstanceWorlds: (instanceId: string) =>
    invoke<InstanceWorld[]>('list_instance_worlds', { instanceId }),
  backupInstanceWorld: (instanceId: string, folderName: string) =>
    invoke<WorldBackupEntry>('backup_instance_world', { instanceId, folderName }),
  listWorldBackups: (instanceId: string) =>
    invoke<WorldBackupEntry[]>('list_world_backups', { instanceId }),
  restoreWorldBackup: (instanceId: string, folderName: string, fileName: string) =>
    invoke<void>('restore_world_backup', { instanceId, folderName, fileName }),
  deleteWorldBackup: (instanceId: string, folderName: string, fileName: string) =>
    invoke<void>('delete_world_backup', { instanceId, folderName, fileName }),
  deleteInstanceWorld: (instanceId: string, folderName: string) =>
    invoke<void>('delete_instance_world', { instanceId, folderName }),
  exportInstanceArchive: (instanceId: string) =>
    invoke<ExportedInstanceArchive | null>('export_instance_archive', { instanceId }),
  pickInstanceArchive: () => invoke<string | null>('pick_instance_archive'),
  importInstanceArchive: (filePath: string) =>
    invoke<Instance>('import_instance_archive', { filePath }),

  // Настройки
  getSettings: () => invoke<AppSettings>('get_settings'),
  saveSettings: (settings: AppSettings) => invoke<AppSettings>('save_settings_cmd', { settings }),
  getSystemInfo: () => invoke<SystemInfo>('get_system_info'),
  pickDirectory: () => invoke<string | null>('pick_directory'),
  validateDataDir: (path: string) => invoke<string>('validate_data_dir', { path }),
  openDataDir: () => invoke<void>('open_data_dir'),
  checkLauncherUpdate: () => invoke<LauncherUpdateInfo>('check_launcher_update'),
  getAppLinks: () => invoke<AppLinks>('get_app_links'),
  openExternalUrl: (url: string) => invoke<void>('open_external_url', { url }),
  quitApp: (stopGames: boolean) => invoke<void>('quit_app', { stopGames }),

  // Java
  getJavaRuntimes: () => invoke<JavaRuntime[]>('get_java_runtimes'),
  downloadJavaRuntime: (majorVersion: number) =>
    invoke<JavaRuntime>('download_java_runtime', { majorVersion }),
  ensureJavaRuntime: (majorVersion: number) =>
    invoke<JavaRuntime>('ensure_java_runtime', { majorVersion }),

  // Версии и запуск
  getVersionCatalog: () => invoke<VersionCatalog>('get_version_catalog'),
  getInstallStatus: (versionId: string) => invoke<boolean>('get_install_status', { versionId }),
  prepareInstance: (instanceId: string) => invoke<void>('prepare_instance', { instanceId }),
  launchInstance: (instanceId: string, quickPlay?: QuickPlayTarget) =>
    invoke<void>('launch_instance', { instanceId, quickPlay }),
  terminateInstance: (instanceId: string) => invoke<boolean>('terminate_instance', { instanceId }),
  getRunningInstances: () => invoke<string[]>('get_running_instances'),

  // Очередь задач установки
  listJobs: () => invoke<DownloadJob[]>('list_jobs'),
  pauseJob: (jobId: string) => invoke<void>('pause_job', { jobId }),
  resumeJob: (jobId: string) => invoke<void>('resume_job', { jobId }),
  cancelJob: (jobId: string) => invoke<void>('cancel_job', { jobId }),
  dismissJob: (jobId: string) => invoke<void>('dismiss_job', { jobId }),
  retryJob: (job: DownloadJob): Promise<unknown> => {
    if (!job.retry) return Promise.resolve();
    return invoke<unknown>(job.retry.command, job.retry.args);
  },
  getLoaderVersions: (loader: ModLoaderKind, minecraftVersion: string) =>
    invoke<string[]>('get_loader_versions', { loader, minecraftVersion }),
  getLoaderSupportedMcVersions: (loader: ModLoaderKind) =>
    invoke<string[]>('get_loader_supported_mc_versions', { loader }),
  listHorizonReleases: () => invoke<HorizonReleaseSummary[]>('list_horizon_releases'),
  listInstalledHorizonBinaries: () =>
    invoke<InstalledHorizonBinary[]>('list_installed_horizon_binaries'),
  checkHorizonUpdate: (tag?: string) => invoke<HorizonUpdateInfo>('check_horizon_update', { tag }),
  updateHorizonBinaries: (instanceId?: string, tag?: string) =>
    invoke<HorizonUpdateInfo>('update_horizon_binaries', { instanceId, tag }),
  cleanupHorizonCache: () => invoke<HorizonCleanupResult>('cleanup_horizon_cache'),
  getStorageReport: () => invoke<StorageReport>('get_storage_report'),
  cleanupStorage: (kind: 'cache' | 'logs') => invoke<number>('cleanup_storage', { kind }),
  inspectDropPaths: (paths: string[]) => invoke<DropItem[]>('inspect_drop_paths', { paths }),
  importDropInstance: (path: string) => invoke<Instance>('import_drop_instance', { path }),
  importDropContent: (instanceId: string, path: string) =>
    invoke<DropImportResult>('import_drop_content', { instanceId, path }),

  // Моды (Modrinth)
  searchModrinthMods: (request: SearchModrinthRequest) =>
    invoke<ModrinthSearchResult>('search_modrinth_mods', { request }),
  getModrinthProject: (projectId: string) =>
    invoke<ModrinthProjectDetails>('get_modrinth_project', { projectId }),
  getModrinthVersions: (projectId: string, loader?: ModLoaderKind, gameVersion?: string) =>
    invoke<ModrinthVersionInfo[]>('get_modrinth_versions', {
      projectId,
      loader,
      gameVersion,
    }),
  installModrinthMod: (instanceId: string, projectId: string, versionId?: string) =>
    invoke<InstalledModFile>('install_modrinth_mod', { instanceId, projectId, versionId }),
  getInstalledMods: (instanceId: string) =>
    invoke<InstalledModFile[]>('get_installed_mods', { instanceId }),
  removeInstalledMod: (instanceId: string, fileName: string) =>
    invoke<void>('remove_installed_mod', { instanceId, fileName }),
  toggleInstalledMod: (instanceId: string, fileName: string) =>
    invoke<string>('toggle_installed_mod', { instanceId, fileName }),
  checkModUpdates: (instanceId: string) =>
    invoke<ModUpdateInfo[]>('check_mod_updates', { instanceId }),
  installModrinthModpack: (projectId: string, customName?: string) =>
    invoke<Instance>('install_modrinth_modpack', { projectId, customName }),
  importMrpackFile: (filePath: string, customName?: string) =>
    invoke<Instance>('import_mrpack_file', { filePath, customName }),
  exportInstanceMrpack: (instanceId: string) =>
    invoke<ExportedMrpack | null>('export_instance_mrpack', { instanceId }),
  pickMrpackFile: () => invoke<string | null>('pick_mrpack_file'),
  pickLocalMod: () => invoke<string | null>('pick_local_mod'),
  installLocalMod: (instanceId: string, filePath: string) =>
    invoke<InstalledModFile>('install_local_mod', { instanceId, filePath }),

  // Моды (Horizon)
  searchHorizonMods: (request: SearchHorizonModsRequest) =>
    invoke<HorizonModsSearchResult>('search_horizon_mods', { request }),
  getHorizonModDetails: (projectId: string) =>
    invoke<HorizonModDetails>('get_horizon_mod_details', { projectId }),
  installHorizonMod: (instanceId: string, projectId: string, version?: string) =>
    invoke<InstalledModFile>('install_horizon_mod', { instanceId, projectId, version }),
};
