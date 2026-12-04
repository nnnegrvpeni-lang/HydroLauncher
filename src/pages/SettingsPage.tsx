import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FolderOpen,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Shirt,
  Trash2,
} from 'lucide-react';
import { AccountAvatar } from '../components/AccountAvatar';
import { QuickAccountModal } from '../components/QuickAccountModal';
import { Button, IconButton } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { SelectMenu } from '../components/ui/SelectMenu';
import { Switch } from '../components/ui/Switch';
import { LANGUAGE_OPTIONS, useI18n, type Language } from '../i18n';
import { localizeError } from '../i18n/errors';
import { useAccountsStore } from '../stores/accountsStore';
import { useInstancesStore } from '../stores/instancesStore';
import { useJobsStore } from '../stores/jobsStore';
import { useLinksStore } from '../stores/linksStore';
import { useNotifyStore } from '../stores/notifyStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useUpdateStore } from '../stores/updateStore';
import { api, type JavaRuntime, type OfflineAccount, type ReleaseChannel, type ThemeMode, type StorageReport } from '../api';
import { cn } from '../utils/cn';
import { formatBytes, formatMemory } from '../utils/format';

type TabId = 'profiles' | 'launch' | 'java' | 'storage';

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'profiles', label: 'Профили и вид' },
  { id: 'launch', label: 'Память и запуск' },
  { id: 'java', label: 'Java' },
  { id: 'storage', label: 'Хранилище' },
];

export function SettingsPage({ onOpenSkins }: { onOpenSkins: (accountId: string) => void }) {
  const [tab, setTab] = useState<TabId>('profiles');
  const { t } = useI18n();

  return (
    <div className="mx-auto max-w-[780px] px-8 py-7">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            {t('Настройки')}
          </h1>
          <p className="mt-0.5 text-xs text-muted">
            {t('Профили игроков, тема оформления, память и файлы лаунчера')}
          </p>
        </div>

        <div className="inline-flex gap-1 rounded-[10px] border border-line bg-surface/55 p-1 backdrop-blur-xl">
          {TABS.map((tabItem) => {
            const active = tab === tabItem.id;
            return (
              <button
                key={tabItem.id}
                onClick={() => setTab(tabItem.id)}
                className={cn(
                  'rounded-[7px] border px-3 py-1 text-xs font-medium transition-colors duration-150',
                  active
                    ? 'keycap-surface text-ink'
                    : 'border-transparent text-muted hover:text-ink',
                )}
              >
                {t(tabItem.label)}
              </button>
            );
          })}
        </div>
      </header>

      <div className="mt-6 space-y-5">
        {tab === 'profiles' && (
          <>
            <AccountsGroup onOpenSkins={onOpenSkins} />
            <AppearanceGroup />
            <AboutGroup />
          </>
        )}
        {tab === 'launch' && (
          <>
            <PerformanceGroup />
            <ContentGroup />
          </>
        )}
        {tab === 'java' && <JavaGroup />}
        {tab === 'storage' && <StorageGroup />}
      </div>
    </div>
  );
}

function Group({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="deck-surface overflow-hidden rounded-[14px]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line px-5 py-3.5">
        <div>
          <h2 className="text-[13.5px] font-semibold text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
        </div>
        {action}
      </div>
      <div className="divide-y divide-line">{children}</div>
    </section>
  );
}

function AccountsGroup({ onOpenSkins }: { onOpenSkins: (accountId: string) => void }) {
  const store = useAccountsStore((s) => s.store);
  const setActive = useAccountsStore((s) => s.setActive);
  const remove = useAccountsStore((s) => s.remove);
  const { t } = useI18n();
  const [addOpen, setAddOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<OfflineAccount | null>(null);

  const accounts = store?.accounts ?? [];

  return (
    <Group
      title={t('Профили')}
      description={t('Офлайн-профили и аккаунты Microsoft')}
      action={
        <Button size="sm" variant="secondary" onClick={() => setAddOpen(true)}>
          <Plus size={13} />
          {t('Добавить')}
        </Button>
      }
    >
      {accounts.length === 0 ? (
        <p className="px-5 py-6 text-center text-xs text-muted">
          {t('Нет созданных профилей.')}
        </p>
      ) : (
        accounts.map((account) => {
          const isActive = account.id === (store?.activeAccountId ?? accounts[0]?.id);
          return (
            <div
              key={account.id}
              className={cn(
                'flex items-center gap-3 px-5 py-3 transition-colors',
                isActive ? 'bg-surface-2/50' : 'hover:bg-surface-2/30',
              )}
            >
              <AccountAvatar
                username={account.username}
                active={isActive}
                size={30}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[13px] font-medium text-ink">
                    {account.username}
                  </span>
                  {isActive && (
                    <span className="text-[11px] font-medium text-muted">
                      {t('· текущий')}
                    </span>
                  )}
                  {account.kind === 'microsoft' && (
                    <span className="text-[11px] text-faint">Microsoft</span>
                  )}
                </div>
                <p className="truncate font-mono text-[11px] text-faint">{account.uuid}</p>
              </div>

              {!isActive && (
                <Button size="sm" variant="ghost" onClick={() => void setActive(account.id)}>
                  <Check size={12} />
                  {t('Выбрать')}
                </Button>
              )}

              {account.kind === 'microsoft' && (
                <Button size="sm" variant="ghost" onClick={() => onOpenSkins(account.id)}>
                  <Shirt size={12} />
                  {t('Скин')}
                </Button>
              )}

              <IconButton
                onClick={() => setPendingDelete(account)}
                title={t('Удалить профиль')}
                className="text-muted hover:bg-danger/12 hover:text-danger"
              >
                <Trash2 size={13.5} />
              </IconButton>
            </div>
          );
        })
      )}

      <QuickAccountModal open={addOpen} onClose={() => setAddOpen(false)} />

      <Modal
        open={pendingDelete !== null}
        title={t('Удалить профиль?')}
        subtitle={pendingDelete?.username}
        onClose={() => setPendingDelete(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPendingDelete(null)}>
              {t('Отмена')}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (pendingDelete) {
                  void remove(pendingDelete.id);
                  setPendingDelete(null);
                }
              }}
            >
              {t('Удалить')}
            </Button>
          </>
        }
      >
        <p className="text-[13px] leading-relaxed text-muted">
          {t(
            'Профиль будет удалён из списка лаунчера. Миры и файлы сборок останутся на месте.',
          )}
        </p>
      </Modal>
    </Group>
  );
}

function AppearanceGroup() {
  const settings = useSettingsStore((s) => s.settings);
  const save = useSettingsStore((s) => s.save);
  const { t } = useI18n();

  const options: Array<{ value: ThemeMode; label: string }> = [
    { value: 'dark', label: 'Сумерки' },
    { value: 'night', label: 'Ночь' },
    { value: 'light', label: 'День' },
  ];

  const currentTheme = settings?.theme === 'system' ? 'dark' : settings?.theme;

  return (
    <Group
      title={t('Оформление')}
      description={t('Тема поверхности окна и мира на фоне')}
    >
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
        <span className="text-[13px] text-ink">{t('Цветовая тема')}</span>
        <div className="inline-flex rounded-[7px] border border-line bg-bg-well p-0.5">
          {options.map((option) => {
            const active = currentTheme === option.value;
            return (
              <button
                key={option.value}
                onClick={() => {
                  if (settings) void save({ ...settings, theme: option.value });
                }}
                className={cn(
                  'rounded-[5px] border px-3 py-1 text-xs font-medium transition-colors duration-150',
                  active
                    ? 'keycap-surface text-ink'
                    : 'border-transparent text-muted hover:text-ink',
                )}
              >
                {t(option.label)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
        <div>
          <p className="text-[13px] text-ink">{t('Язык интерфейса')}</p>
          <p className="mt-0.5 text-xs text-muted">
            {t('Переключается сразу, без перезапуска')}
          </p>
        </div>
        <div className="inline-flex rounded-[7px] border border-line bg-bg-well p-0.5">
          {LANGUAGE_OPTIONS.map((option) => {
            const active = (settings?.language ?? 'ru') === option.value;
            return (
              <button
                key={option.value}
                onClick={() => {
                  if (settings) {
                    void save({ ...settings, language: option.value as Language });
                  }
                }}
                className={cn(
                  'rounded-[5px] border px-3 py-1 text-xs font-medium transition-colors duration-150',
                  active
                    ? 'keycap-surface text-ink'
                    : 'border-transparent text-muted hover:text-ink',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    </Group>
  );
}

function PerformanceGroup() {
  const settings = useSettingsStore((s) => s.settings);
  const save = useSettingsStore((s) => s.save);
  const systemInfo = useSettingsStore((s) => s.systemInfo);
  const { t, tf } = useI18n();
  const [draftMemory, setDraftMemory] = useState(settings?.defaultMemoryMb ?? 2048);

  useEffect(() => {
    if (settings) {
      setDraftMemory(settings.defaultMemoryMb);
    }
  }, [settings]);

  if (!settings) return null;

  const maxMb = systemInfo?.totalMemoryMb ?? 8192;
  const step = 512;
  const sliderMax = Math.max(step, Math.floor(maxMb / step) * step);
  const recommended = systemInfo?.recommendedMemoryMb ?? 0;
  const isRecommended = recommended > 0 && draftMemory === recommended;

  const commitMemory = (nextMb: number) => {
    if (nextMb !== settings.defaultMemoryMb) {
      void save({ ...settings, defaultMemoryMb: nextMb });
    }
  };

  return (
    <Group
      title={t('Память и запуск')}
      description={t('Параметры по умолчанию для сборок без собственного лимита')}
      action={
        <span className="rounded-[5px] border border-line-strong bg-bg-well px-2.5 py-1 font-mono text-xs font-medium text-ink tabular-nums">
          {formatMemory(draftMemory)}
        </span>
      }
    >
      <div className="px-5 py-4">
        <input
          type="range"
          min={step}
          max={sliderMax}
          step={step}
          value={Math.min(draftMemory, sliderMax)}
          onChange={(e) => setDraftMemory(Number(e.target.value))}
          onPointerUp={() => commitMemory(draftMemory)}
          onKeyUp={() => commitMemory(draftMemory)}
          onBlur={() => commitMemory(draftMemory)}
          className="hl-range"
          aria-label={t('Память по умолчанию')}
        />
        <div className="mt-1 flex justify-between font-mono text-[11px] text-faint">
          <span>{formatMemory(step)}</span>
          <span>{formatMemory(sliderMax)}</span>
        </div>

        {recommended > 0 && (
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-xs text-muted">
              {tf('Рекомендуем {memory} для {total} ОЗУ', {
                memory: formatMemory(recommended),
                total: formatMemory(maxMb),
              })}
            </span>
            <button
              type="button"
              onClick={() => {
                setDraftMemory(recommended);
                void save({ ...settings, defaultMemoryMb: recommended });
              }}
              className={cn(
                'shrink-0 rounded-[6px] px-2 py-1 text-[11.5px] font-medium text-accent transition-colors hover:bg-accent/10',
                isRecommended && 'invisible',
              )}
            >
              {t('Применить')}
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-4 px-5 py-3.5">
        <div>
          <p className="text-[13px] font-medium text-ink">
            {t('Сворачивать лаунчер при запуске игры')}
          </p>
          <p className="text-xs text-muted">
            {t('Окно свернётся в панель задач и вернётся после выхода из игры')}
          </p>
        </div>
        <Switch
          checked={settings.closeOnLaunch}
          onChange={(checked) => void save({ ...settings, closeOnLaunch: checked })}
          label={t('Сворачивать лаунчер при запуске игры')}
        />
      </div>

      <div className="flex items-center justify-between gap-4 px-5 py-3.5">
        <div>
          <p className="text-[13px] font-medium text-ink">
            {t('Сворачивать в трей при закрытии')}
          </p>
          <p className="text-xs text-muted">
            {t(
              'Крестик скрывает окно, лаунчер остаётся в трее. Выход — через меню трея',
            )}
          </p>
        </div>
        <Switch
          checked={settings.closeToTray}
          onChange={(checked) => void save({ ...settings, closeToTray: checked })}
          label={t('Сворачивать в трей при закрытии')}
        />
      </div>

      <div className="flex items-center justify-between gap-4 px-5 py-3.5">
        <div>
          <p className="text-[13px] font-medium text-ink">
            {t('Показывать снапшоты при создании сборки')}
          </p>
          <p className="text-xs text-muted">
            {t('Включает тестовые версии в каталог выбора')}
          </p>
        </div>
        <Switch
          checked={settings.showSnapshots}
          onChange={(checked) => void save({ ...settings, showSnapshots: checked })}
          label={t('Показывать снапшоты')}
        />
      </div>
    </Group>
  );
}

function ContentGroup() {
  const settings = useSettingsStore((s) => s.settings);
  const save = useSettingsStore((s) => s.save);
  const { t } = useI18n();

  if (!settings) return null;

  const channels: Array<{ id: ReleaseChannel; label: string; hint: string }> = [
    {
      id: 'stable',
      label: 'Стабильный',
      hint: 'Только проверенные релизы — бета- и альфа-сборки скрыты',
    },
    {
      id: 'beta',
      label: 'Бета',
      hint: 'Релизы и бета-сборки, без альфа-версий',
    },
    {
      id: 'alpha',
      label: 'Альфа',
      hint: 'Все версии, включая экспериментальные альфа-сборки',
    },
  ];
  const current = channels.find((channel) => channel.id === settings.releaseChannel) ?? channels[0];

  return (
    <Group
      title={t('Обновления модов')}
      description={t('Какие версии предлагать при проверке обновлений и установке')}
    >
      <div className="px-5 py-4">
        <div className="inline-flex rounded-[9px] border border-line bg-bg-well/70 p-1">
          {channels.map((channel) => (
            <button
              key={channel.id}
              type="button"
              onClick={() => void save({ ...settings, releaseChannel: channel.id })}
              aria-pressed={settings.releaseChannel === channel.id}
              className={cn(
                'rounded-[6px] px-3 py-1 text-xs font-medium transition-colors duration-150',
                settings.releaseChannel === channel.id
                  ? 'bg-surface-2 text-ink'
                  : 'text-muted hover:text-ink',
              )}
            >
              {t(channel.label)}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">{t(current.hint)}</p>
      </div>
    </Group>
  );
}

function JavaGroup() {
  const settings = useSettingsStore((s) => s.settings);
  const save = useSettingsStore((s) => s.save);
  const notify = useNotifyStore((s) => s.push);
  const { t, language } = useI18n();
  const [runtimes, setRuntimes] = useState<JavaRuntime[]>([]);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const savedPathsText = (settings?.customJavaPaths ?? []).join('\n');
  const [pathsText, setPathsText] = useState(savedPathsText);
  const [pathsFocused, setPathsFocused] = useState(false);

  useEffect(() => {
    if (!pathsFocused) {
      setPathsText(savedPathsText);
    }
  }, [savedPathsText, pathsFocused]);

  const commitJavaPaths = (text: string) => {
    if (!settings) return;
    const nextPaths = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const prevPaths = settings.customJavaPaths ?? [];
    if (
      nextPaths.length === prevPaths.length &&
      nextPaths.every((p, idx) => p === prevPaths[idx])
    ) {
      return;
    }
    void save({ ...settings, customJavaPaths: nextPaths }).catch((err) => {
      notify(localizeError(String(err), language), 'error');
    });
  };

  const load = async () => {
    setLoading(true);
    try {
      setRuntimes(await api.getJavaRuntimes());
      setLoaded(true);
    } catch (err) {
      notify(localizeError(String(err), language), 'error');
    } finally {
      setLoading(false);
    }
  };

  const download = async (major: number) => {
    setDownloading(major);
    try {
      await api.downloadJavaRuntime(major);
      await load();
    } catch (err) {
      notify(localizeError(String(err), language), 'error');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <Group
      title={t('Java')}
      description={t('Поиск установленных JVM и загрузка Eclipse Temurin')}
      action={
        <Button size="sm" variant="secondary" onClick={() => void load()} disabled={loading}>
          {loading ? (
            <Loader2 size={12.5} className="animate-spin" />
          ) : (
            <RefreshCw size={12.5} />
          )}
          {t('Найти на ПК')}
        </Button>
      }
    >
      {loaded && runtimes.length === 0 && (
        <p className="px-5 py-4 text-xs text-muted">
          {t('Системная Java не найдена — можно установить ниже.')}
        </p>
      )}

      {runtimes.length > 0 && (
        <div className="divide-y divide-line">
          {runtimes.map((runtime) => (
            <div
              key={runtime.path}
              className="flex items-center justify-between gap-3 px-5 py-3"
            >
              <div className="flex items-center gap-2 font-mono text-xs">
                <span className="font-medium text-ink">
                  Java {runtime.majorVersion}
                </span>
                <span className="text-faint">·</span>
                <span className="font-sans text-muted">{runtime.vendor}</span>
                {runtime.isManaged && (
                  <>
                    <span className="text-faint">·</span>
                    <span className="font-sans text-muted">{t('управляемая')}</span>
                  </>
                )}
              </div>
              <span
                className="max-w-[280px] truncate font-mono text-[11px] text-faint"
                title={runtime.path}
              >
                {runtime.path}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <span className="text-[13px] text-ink">{t('Быстрая установка Temurin')}</span>
        <div className="flex gap-2">
          {[17, 21, 25].map((major) => (
            <Button
              key={major}
              size="sm"
              variant="secondary"
              onClick={() => void download(major)}
              disabled={downloading !== null}
            >
              {downloading === major ? (
                <Loader2 size={12.5} className="animate-spin" />
              ) : (
                <Download size={12.5} />
              )}
              Java {major}
            </Button>
          ))}
        </div>
      </div>

      <div className="px-5 py-4">
        <label className="hl-field-label" htmlFor="java-paths">
          {t('Дополнительные пути к java.exe (по одному в строке)')}
        </label>
        <textarea
          id="java-paths"
          rows={2}
          value={pathsText}
          onChange={(e) => setPathsText(e.target.value)}
          onFocus={() => setPathsFocused(true)}
          onBlur={() => {
            setPathsFocused(false);
            commitJavaPaths(pathsText);
          }}
          placeholder="C:\Program Files\Java\jdk-21\bin\java.exe"
          className="hl-textarea"
        />
      </div>
    </Group>
  );
}

const STORAGE_CATEGORY_LABELS: Record<string, string> = {
  instances: 'Сборки',
  assets: 'Ресурсы',
  libraries: 'Библиотеки',
  versions: 'Версии',
  runtimes: 'Java и Horizon',
  cache: 'Кэш',
  other: 'Прочее',
};

function StorageGroup() {
  const settings = useSettingsStore((s) => s.settings);
  const save = useSettingsStore((s) => s.save);
  const systemInfo = useSettingsStore((s) => s.systemInfo);
  const notify = useNotifyStore((s) => s.push);
  const running = useInstancesStore((s) => s.running);
  const { t, tf, language } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const [storage, setStorage] = useState<StorageReport | null>(null);
  const [storageLoading, setStorageLoading] = useState(false);
  const [storageCleaning, setStorageCleaning] = useState(false);
  const mountedRef = useRef(true);

  const loadStorage = async () => {
    setStorageLoading(true);
    try {
      const report = await api.getStorageReport();
      if (mountedRef.current) setStorage(report);
    } catch (err) {
      if (mountedRef.current) notify(localizeError(String(err), language), 'error');
    } finally {
      if (mountedRef.current) setStorageLoading(false);
    }
  };
  useEffect(() => {
    mountedRef.current = true;
    void loadStorage();
    return () => {
      mountedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!settings) return null;

  const cleanupHorizon = async () => {
    setCleaning(true);
    try {
      const result = await api.cleanupHorizonCache();
      if (result.freedBytes > 0) {
        notify(tf('Очищено {size} кэша Horizon', { size: formatBytes(result.freedBytes, language) }));
        await loadStorage();
      } else {
        notify(t('Нечего удалять: все версии Horizon используются сборками'));
      }
    } catch (err) {
      notify(localizeError(String(err), language), 'error');
    } finally {
      setCleaning(false);
    }
  };

  const pick = async () => {
    if (running.size > 0) {
      setError(t('Остановите игру перед сменой папки данных'));
      return;
    }
    try {
      const dir = await api.pickDirectory();
      if (!dir) return;
      await api.validateDataDir(dir);
      await save({ ...settings, dataDir: dir });
      setError(null);
      // Папка данных сменилась — перечитываем сборки, профили, задачи и отчёт о месте.
      await Promise.all([
        useInstancesStore.getState().load(),
        useAccountsStore.getState().load(),
        useJobsStore.getState().load(),
        loadStorage(),
      ]);
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <Group
      title={t('Хранилище')}
      description={t('Корневая папка со сборками, ассетами и профилями')}
    >
      <div className="px-5 py-4">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 truncate rounded-[8px] border border-line-strong bg-bg-well px-3 py-2 font-mono text-xs text-ink">
            {settings.dataDir || systemInfo?.defaultDataDir}
          </div>
          <Button size="md" variant="secondary" onClick={() => void api.openDataDir()}>
            <FolderOpen size={13.5} />
            {t('Открыть папку')}
          </Button>
          <Button
            size="md"
            variant="secondary"
            onClick={() => void pick()}
            disabled={running.size > 0}
            title={
              running.size > 0 ? t('Остановите игру перед сменой папки данных') : undefined
            }
          >
            {t('Изменить')}
          </Button>
        </div>
        {error && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-danger">
            <AlertCircle size={13} />
            {localizeError(error, language)}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between gap-4 px-5 py-3.5">
        <div>
          <p className="text-[13px] font-medium text-ink">
            {t('Авто-бэкап миров перед запуском')}
          </p>
          <p className="text-xs text-muted">
            {t(
              'Копии изменившихся миров создаются до старта игры; большие миры могут задержать запуск',
            )}
          </p>
        </div>
        <Switch
          checked={settings.autoBackupWorlds}
          onChange={(checked) => void save({ ...settings, autoBackupWorlds: checked })}
          label={t('Авто-бэкап миров перед запуском')}
        />
      </div>

      {settings.autoBackupWorlds && (
        <div className="flex items-center justify-between gap-4 px-5 py-3.5">
          <div>
            <p className="text-[13px] font-medium text-ink">{t('Хранить копий на мир')}</p>
            <p className="text-xs text-muted">
              {t('Старые копии удаляются автоматически')}
            </p>
          </div>
          <SelectMenu
            value={String(settings.backupRetention)}
            onChange={(value) => void save({ ...settings, backupRetention: Number(value) })}
            className="w-24"
            ariaLabel={t('Хранить копий на мир')}
            options={[3, 5, 10, 20].map((count) => ({
              value: String(count),
              label: String(count),
            }))}
          />
        </div>
      )}

      <div className="border-t border-line px-5 py-4">
        <div className="mb-3 flex items-center justify-between">
          <div><p className="text-[13px] font-medium text-ink">{t('Использование места')}</p><p className="text-xs text-muted">{storage ? formatBytes(storage.totalBytes, language) : t('Размеры файлов лаунчера')}</p></div>
          <Button size="sm" variant="ghost" onClick={() => void loadStorage()} disabled={storageLoading}>{storageLoading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}{t('Обновить')}</Button>
        </div>
        {storage?.categories.map((category) => (
          <div key={category.id} className="mb-2 flex items-center gap-3 text-xs">
            <span className="w-28 truncate text-muted">
              {t(STORAGE_CATEGORY_LABELS[category.id] ?? category.id)}
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded bg-bg-well">
              <div
                className="h-full rounded bg-accent"
                style={{
                  width: `${storage.totalBytes ? Math.min(100, (category.sizeBytes / storage.totalBytes) * 100) : 0}%`,
                }}
              />
            </div>
            <span className="w-20 text-right text-ink">
              {formatBytes(category.sizeBytes, language)}
            </span>
          </div>
        ))}
        {storage?.instances.map((instance) => <p key={instance.id} className="mt-2 flex justify-between text-xs text-muted"><span>{instance.name}</span><span>{formatBytes(instance.totalBytes, language)}</span></p>)}
      </div>
      <div className="flex items-center justify-between gap-4 px-5 py-3.5"><div><p className="text-[13px] font-medium text-ink">{t('Очистка кэша и логов')}</p><p className="text-xs text-muted">{t('Удаляются только кэш и логи; сборки и миры сохраняются')}</p></div><div className="flex gap-2">{(['cache', 'logs'] as const).map((kind) => <Button key={kind} size="md" variant="secondary" disabled={storageCleaning} onClick={async () => { setStorageCleaning(true); try { const freed = await api.cleanupStorage(kind); notify(tf('Освобождено {size}', { size: formatBytes(freed, language) })); await loadStorage(); } catch (err) { notify(String(err), 'error'); } finally { setStorageCleaning(false); } }}>{storageCleaning ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}{t(kind === 'cache' ? 'Кэш' : 'Логи')}</Button>)}</div></div>
      <div className="flex items-center justify-between gap-4 px-5 py-3.5">
        <div>
          <p className="text-[13px] font-medium text-ink">{t('Кэш движка Horizon')}</p>
          <p className="text-xs text-muted">
            {t(
              'Удаляет бинарники и подготовленные ресурсы версий, которые не использует ни одна сборка',
            )}
          </p>
        </div>
        <Button
          size="md"
          variant="secondary"
          onClick={() => void cleanupHorizon()}
          disabled={cleaning}
        >
          {cleaning ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
          {t('Очистить')}
        </Button>
      </div>
    </Group>
  );
}

function AboutGroup() {
  const info = useUpdateStore((s) => s.info);
  const loading = useUpdateStore((s) => s.loading);
  const dismissed = useUpdateStore((s) => s.dismissedVersion);
  const dismiss = useUpdateStore((s) => s.dismiss);
  const resetDismiss = useUpdateStore((s) => s.resetDismiss);
  const links = useLinksStore((s) => s.links);
  const { t, tf } = useI18n();

  const hidden = Boolean(info?.updateAvailable && dismissed === info.latestVersion);

  return (
    <Group title={t('О программе')} description={t('Версия лаунчера и доступные обновления')}>
      <div className="flex items-center justify-between gap-4 px-5 py-3.5">
        <span className="text-[12.5px] text-ink">HydroLauncher</span>
        <span className="font-mono text-[11.5px] text-muted">
          {info?.currentVersion ?? (loading ? t('проверка обновлений…') : '—')}
        </span>
      </div>

      {info?.updateAvailable && !hidden && (
        <div className="flex items-center justify-between gap-4 px-5 py-3.5">
          <button
            onClick={() => {
              void api.openExternalUrl(info.releaseUrl).catch(() => undefined);
            }}
            className="text-left text-[12.5px] text-muted transition-colors hover:text-ink"
            title={t('Открыть страницу релиза')}
          >
            {tf('Доступна версия {version}', {
              version: info.latestVersion,
            })}
          </button>
          <button
            onClick={() => dismiss(info.latestVersion)}
            className="text-[11.5px] text-faint transition-colors hover:text-ink"
          >
            {t('Скрыть')}
          </button>
        </div>
      )}

      {hidden && (
        <div className="flex items-center justify-between gap-4 px-5 py-3.5">
          <span className="text-[12.5px] text-muted">
            {tf('Обновление {version} скрыто', { version: info?.latestVersion ?? '' })}
          </span>
          <button
            onClick={resetDismiss}
            className="text-[11.5px] text-faint transition-colors hover:text-ink"
          >
            {t('Показать')}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
        <div>
          <p className="text-[13px] font-medium text-ink">{t('Обратная связь')}</p>
          <p className="mt-0.5 text-xs text-muted">
            {t('Баги и предложения — в GitHub Issues')}
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={!links}
          onClick={() => {
            if (links) void api.openExternalUrl(links.issues).catch(() => undefined);
          }}
        >
          <MessageSquare size={13} />
          {t('Сообщить о проблеме')}
        </Button>
      </div>
    </Group>
  );
}
