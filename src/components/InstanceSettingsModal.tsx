import { useEffect, useState } from 'react';
import { Download, Loader2, Palette } from 'lucide-react';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';
import { SelectMenu } from './ui/SelectMenu';
import { Switch } from './ui/Switch';
import { InstanceIcon } from './InstanceIcon';
import { InstanceIconEditorModal } from './InstanceIconEditorModal';
import { useCatalogStore } from '../stores/catalogStore';
import { useInstancesStore } from '../stores/instancesStore';
import { useNotifyStore } from '../stores/notifyStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useI18n } from '../i18n';
import { localizeError } from '../i18n/errors';
import { cn } from '../utils/cn';
import { formatArgs, splitArgs } from '../utils/args';
import { formatLoaderLabel, formatMemory } from '../utils/format';
import {
  backgroundLabel,
  resolveInstanceIcon,
  symbolLabel,
  type InstanceIconConfig,
} from '../utils/instanceIcons';
import { api, type InstalledHorizonBinary, type Instance, type JavaRuntime } from '../api';

interface InstanceSettingsModalProps {
  instance: Instance | null;
  onClose: () => void;
}

export function InstanceSettingsModal({ instance, onClose }: InstanceSettingsModalProps) {
  const update = useInstancesStore((s) => s.update);
  const settings = useSettingsStore((s) => s.settings);
  const systemInfo = useSettingsStore((s) => s.systemInfo);
  const running = useInstancesStore((s) => s.running);
  const notify = useNotifyStore((s) => s.push);
  const { t, tf, language } = useI18n();
  const [exporting, setExporting] = useState(false);

  const [name, setName] = useState('');
  const [customMemory, setCustomMemory] = useState(false);
  const [memoryMb, setMemoryMb] = useState(4096);
  const [javaPath, setJavaPath] = useState('');
  const [jvmArgsText, setJvmArgsText] = useState('');
  const [gameArgsText, setGameArgsText] = useState('');
  const [loaderVersion, setLoaderVersion] = useState('');
  const [autoUpdateHorizon, setAutoUpdateHorizon] = useState(true);
  const [loaderVersions, setLoaderVersions] = useState<string[]>([]);
  const [loaderVersionsLoading, setLoaderVersionsLoading] = useState(false);
  const [installedHorizon, setInstalledHorizon] = useState<InstalledHorizonBinary[]>([]);
  const [javaRuntimes, setJavaRuntimes] = useState<JavaRuntime[]>([]);
  const [saving, setSaving] = useState(false);
  const [iconConfig, setIconConfig] = useState<InstanceIconConfig>({ icon: '', background: '' });
  const [iconEditorOpen, setIconEditorOpen] = useState(false);

  const horizonReleases = useCatalogStore((s) => s.horizonReleases);
  const horizonReleasesLoading = useCatalogStore((s) => s.horizonReleasesLoading);
  const ensureHorizonReleases = useCatalogStore((s) => s.ensureHorizonReleases);

  useEffect(() => {
    if (!instance) return;
    setName(instance.name);
    setCustomMemory(instance.memoryMbOverride !== null);
    setMemoryMb(instance.memoryMbOverride ?? settings?.defaultMemoryMb ?? 4096);
    setJavaPath(instance.javaPathOverride ?? '');
    setJvmArgsText(formatArgs(instance.jvmArgs));
    setGameArgsText(formatArgs(instance.gameArgs));
    setLoaderVersion(instance.loaderVersion ?? '');
    setAutoUpdateHorizon(instance.autoUpdateHorizon ?? true);
    setIconConfig(
      resolveInstanceIcon(
        { icon: instance.icon, background: instance.background },
        instance.id,
      ),
    );
    setIconEditorOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instance?.id]);

  useEffect(() => {
    if (!instance || instance.engine !== 'horizon') {
      setInstalledHorizon([]);
      return;
    }
    let active = true;
    api
      .listInstalledHorizonBinaries()
      .then((list) => {
        if (active) setInstalledHorizon(list);
      })
      .catch(() => {
        if (active) setInstalledHorizon([]);
      });
    return () => {
      active = false;
    };
  }, [instance?.id, instance?.engine]);

  useEffect(() => {
    if (!instance || instance.engine !== 'java') {
      setJavaRuntimes([]);
      return;
    }
    let active = true;
    api
      .getJavaRuntimes()
      .then((list) => {
        if (active) setJavaRuntimes(list);
      })
      .catch(() => {
        if (active) setJavaRuntimes([]);
      });
    return () => {
      active = false;
    };
  }, [instance?.id, instance?.engine]);

  useEffect(() => {
    if (!instance) {
      setLoaderVersions([]);
      setLoaderVersionsLoading(false);
      return;
    }
    let active = true;
    if (instance.engine === 'horizon') {
      setLoaderVersions([]);
      setLoaderVersionsLoading(false);
      void ensureHorizonReleases();
      return;
    }

    if (instance.loader === 'vanilla') {
      setLoaderVersions([]);
      setLoaderVersionsLoading(false);
      return;
    }
    setLoaderVersionsLoading(true);
    api
      .getLoaderVersions(instance.loader, instance.minecraftVersion)
      .then((list) => {
        if (active) setLoaderVersions(list);
      })
      .catch(() => {
        if (active) setLoaderVersions([]);
      })
      .finally(() => {
        if (active) setLoaderVersionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    instance?.id,
    instance?.engine,
    instance?.loader,
    instance?.minecraftVersion,
    ensureHorizonReleases,
  ]);

  if (!instance) return null;

  const runtimeLocked = Boolean(running.get(instance.id));

  const exportArchive = async () => {
    setExporting(true);
    try {
      const result = await api.exportInstanceArchive(instance.id);
      if (result) {
        notify(tf('Сборка экспортирована: {path}', { path: result.path }));
      }
    } catch (err) {
      notify(localizeError(String(err), language), 'error');
    } finally {
      setExporting(false);
    }
  };

  const maxMb = systemInfo?.totalMemoryMb ?? 8192;
  const step = 512;
  const sliderMax = Math.max(step, Math.floor(maxMb / step) * step);
  const recommended = systemInfo?.recommendedMemoryMb ?? 0;

  const horizonTag = loaderVersion.trim() || 'nightly';
  const installedForTag = installedHorizon.find((bin) => bin.tagName === horizonTag);
  const installedLabel = installedForTag
    ? tf('Установлено: {tag}', {
        tag: `${installedForTag.tagName}${
          installedForTag.updatedAt
            ? ` · ${new Date(installedForTag.updatedAt).toLocaleDateString(
                language === 'en' ? 'en-US' : 'ru-RU',
              )}`
            : ''
        }`,
      })
    : t('Не установлено — бинарники скачаются при первом запуске');

  const submit = async () => {
    if (!name.trim() || runtimeLocked) return;
    setSaving(true);
    const nextLoaderVersion =
      instance.engine === 'horizon' || instance.loader !== 'vanilla'
        ? loaderVersion.trim() || null
        : null;
    const prevLoaderVersion = instance.loaderVersion ?? null;
    try {
      await update(instance.id, {
        name: name.trim(),
        memoryMbOverride: customMemory ? memoryMb : null,
        javaPathOverride: javaPath.trim() ? javaPath.trim() : null,
        jvmArgs: splitArgs(jvmArgsText),
        gameArgs: splitArgs(gameArgsText),
        loaderVersion: nextLoaderVersion,
        autoUpdateHorizon,
        icon: iconConfig.icon,
        background: iconConfig.background,
      });
      onClose();
      if (instance.engine === 'horizon' && nextLoaderVersion !== prevLoaderVersion) {
        void api
          .updateHorizonBinaries(instance.id, nextLoaderVersion ?? undefined)
          .catch((err) => {
            notify(localizeError(String(err), language), 'error');
          });
      }
    } catch (err) {
      notify(localizeError(String(err), language), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(instance)}
      title={t('Параметры сборки')}
      subtitle={`${instance.minecraftVersion} · ${
        instance.engine === 'horizon' ? 'Horizon (Rust)' : formatLoaderLabel(instance.loader)
      }`}
      onClose={onClose}
      footer={
        <>
          {runtimeLocked && (
            <span className="mr-auto text-[11.5px] text-warn">
              {t('Остановите игру, чтобы изменить параметры')}
            </span>
          )}
          <Button variant="ghost" onClick={onClose}>
            {t('Отмена')}
          </Button>
          <Button
            variant="primary"
            onClick={() => void submit()}
            disabled={!name.trim() || saving || runtimeLocked}
          >
            {t('Сохранить')}
          </Button>
        </>
      }
    >
      <div>
        <label className="hl-field-label" htmlFor="edit-instance-name">
          {t('Название сборки')}
        </label>
        <input
          id="edit-instance-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          className="hl-input"
        />
      </div>

      <div>
        <span className="hl-field-label">{t('Оформление сборки')}</span>
        <div className="flex items-center gap-3 rounded-[10px] border border-line bg-bg-well/55 p-2">
          <InstanceIcon
            icon={iconConfig.icon}
            background={iconConfig.background}
            seed={instance.id}
            className="h-[52px] w-[52px] shrink-0 rounded-[9px]"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-medium text-ink">
              {t(symbolLabel(iconConfig.icon))}
            </p>
            <p className="truncate text-[11px] text-faint">
              {t(backgroundLabel(iconConfig.background))}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setIconEditorOpen(true)}>
            <Palette size={12.5} />
            {t('Изменить')}
          </Button>
        </div>
      </div>

      {instance.engine === 'horizon' ? (
        <div className="space-y-3">
          <div className="rounded-[8px] border border-line bg-bg-well/70 p-3.5 text-xs leading-relaxed text-muted">
            {t('Эта сборка работает на нативном движке')}{' '}
            <span className="font-medium text-ink">Horizon (Rust)</span>
            {t('. Лимиты памяти JVM, путь к Java и JVM-аргументы не используются.')}
          </div>

          <div>
            <span className="hl-field-label">{t('Версия бинарников Horizon')}</span>
            <SelectMenu
              value={loaderVersion}
              onChange={setLoaderVersion}
              ariaLabel={t('Версия бинарников Horizon')}
              hint={installedLabel}
              options={[
                {
                  value: '',
                  label: horizonReleasesLoading
                    ? t('Загрузка релизов Horizon…')
                    : t('Авто (последний nightly)'),
                },
                ...horizonReleases.map((rel) => ({
                  value: rel.tagName,
                  label: rel.tagName,
                  hint: rel.name,
                })),
              ]}
            />
          </div>

          <div className="rounded-[8px] border border-line bg-bg-well/70 p-3.5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[12.5px] font-medium text-ink">
                  {t('Автообновление Horizon (Rust)')}
                </p>
                <p className="text-[11.5px] text-muted">
                  {loaderVersion
                    ? t('Фиксированная версия — автообновление отключено')
                    : t('Скачивать свежий nightly-билд при запуске сборки')}
                </p>
              </div>
              <Switch
                checked={loaderVersion ? false : autoUpdateHorizon}
                disabled={Boolean(loaderVersion)}
                onChange={setAutoUpdateHorizon}
                label={t('Автообновление Horizon (Rust)')}
              />
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="rounded-[8px] border border-line bg-bg-well/70 p-3.5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[12.5px] font-medium text-ink">{t('Свой лимит памяти (RAM)')}</p>
                <p className="text-[11.5px] text-muted">
                  {tf('По умолчанию: {memory}', {
                    memory: formatMemory(settings?.defaultMemoryMb ?? 4096),
                  })}
                </p>
              </div>
              <Switch
                checked={customMemory}
                onChange={setCustomMemory}
                label={t('Свой лимит памяти')}
              />
            </div>

            {customMemory && (
              <div className="mt-3.5 border-t border-line pt-3">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="text-muted">{t('Выделено')}</span>
                  <span className="font-mono font-medium text-ink tabular-nums">
                    {formatMemory(memoryMb)}
                  </span>
                </div>
                <input
                  type="range"
                  min={step}
                  max={sliderMax}
                  step={step}
                  value={Math.min(memoryMb, sliderMax)}
                  onChange={(e) => setMemoryMb(Number(e.target.value))}
                  className="hl-range"
                />
                {recommended > 0 && (
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <span className="text-[11.5px] text-faint">
                      {tf('Рекомендуем {memory}', {
                        memory: formatMemory(recommended),
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMemoryMb(recommended)}
                      className={cn(
                        'shrink-0 rounded-[6px] px-2 py-1 text-[11.5px] font-medium text-accent transition-colors hover:bg-accent/10',
                        memoryMb === recommended && 'invisible',
                      )}
                    >
                      {t('Применить')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div>
            <span className="hl-field-label">{t('Java для сборки')}</span>
            <SelectMenu
              value={javaPath.trim()}
              onChange={setJavaPath}
              ariaLabel={t('Java для сборки')}
              hint={
                javaRuntimes.length === 0
                  ? t('Совместимая Java не найдена — лаунчер скачает Temurin при первом запуске')
                  : t('Автоматический режим подбирает Java нужной версии сам')
              }
              options={[
                { value: '', label: t('Автоматически — по версии Minecraft') },
                ...(javaPath.trim() &&
                !javaRuntimes.some((runtime) => runtime.path === javaPath.trim())
                  ? [{ value: javaPath.trim(), label: t('Свой путь') }]
                  : []),
                ...javaRuntimes.map((runtime) => ({
                  value: runtime.path,
                  label: `Java ${runtime.majorVersion} · ${runtime.vendor}${
                    runtime.isManaged ? ` · ${t('управляемая')}` : ''
                  }`,
                  title: runtime.path,
                })),
              ]}
            />
          </div>

          <div>
            <label className="hl-field-label" htmlFor="edit-instance-java-path">
              {t('Свой путь к Java (необязательно)')}
            </label>
            <input
              id="edit-instance-java-path"
              value={javaPath}
              onChange={(e) => setJavaPath(e.target.value)}
              placeholder={t('Автоматический выбор')}
              autoComplete="off"
              spellCheck={false}
              className="hl-input font-mono text-xs"
            />
          </div>

          <div>
            <label className="hl-field-label" htmlFor="edit-instance-jvm">
              {t('Аргументы JVM (через пробел)')}
            </label>
            <input
              id="edit-instance-jvm"
              value={jvmArgsText}
              onChange={(e) => setJvmArgsText(e.target.value)}
              placeholder="-XX:+UseG1GC"
              autoComplete="off"
              spellCheck={false}
              className="hl-input font-mono text-xs"
            />
          </div>

          <div>
            <label className="hl-field-label" htmlFor="edit-instance-game">
              {t('Аргументы игры (через пробел)')}
            </label>
            <input
              id="edit-instance-game"
              value={gameArgsText}
              onChange={(e) => setGameArgsText(e.target.value)}
              placeholder="-fullscreen"
              autoComplete="off"
              spellCheck={false}
              className="hl-input font-mono text-xs"
            />
          </div>

          {instance.loader !== 'vanilla' && (
            <div>
              <span className="hl-field-label">
                {tf('Версия модлоадера ({loader})', { loader: instance.loader })}
              </span>
              <SelectMenu
                value={loaderVersion}
                onChange={setLoaderVersion}
                ariaLabel={tf('Версия модлоадера ({loader})', { loader: instance.loader })}
                options={[
                  {
                    value: '',
                    label: loaderVersionsLoading
                      ? t('Загрузка версий лоадера…')
                      : t('Авто (последняя стабильная)'),
                  },
                  ...loaderVersions.map((lv) => ({ value: lv, label: lv })),
                ]}
              />
            </div>
          )}
        </>
      )}

      <div className="border-t border-line pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[12.5px] font-medium text-ink">{t('Полный архив сборки')}</p>
            <p className="text-[11.5px] text-muted">
              {t('Моды, конфиги и миры в одном zip')}
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={exporting || runtimeLocked}
            onClick={() => void exportArchive()}
          >
            {exporting ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Download size={13} />
            )}
            {t('Экспорт сборки (.zip)')}
          </Button>
        </div>
      </div>

      <InstanceIconEditorModal
        open={iconEditorOpen}
        config={iconConfig}
        seed={instance.id}
        onClose={() => setIconEditorOpen(false)}
        onApply={setIconConfig}
      />
    </Modal>
  );
}
