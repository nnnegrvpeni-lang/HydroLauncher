import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadJob, Instance } from '../api';

const apiMocks = vi.hoisted(() => ({
  listJobs: vi.fn<() => Promise<DownloadJob[]>>(),
  pauseJob: vi.fn(),
  resumeJob: vi.fn(),
  cancelJob: vi.fn(),
  dismissJob: vi.fn<(jobId: string) => Promise<void>>(),
  retryJob: vi.fn<(job: DownloadJob) => Promise<void>>(),
  getInstances: vi.fn<() => Promise<Instance[]>>(),
  getRunningInstances: vi.fn<() => Promise<string[]>>(),
  getSettings: vi.fn(),
  saveSettings: vi.fn(),
  getSystemInfo: vi.fn(),
}));

vi.mock('../api', () => ({
  api: apiMocks,
  listenJobsUpdate: vi.fn(() => Promise.resolve(() => {})),
  listenLaunchLog: vi.fn(() => Promise.resolve(() => {})),
  listenLaunchProgress: vi.fn(() => Promise.resolve(() => {})),
  listenLaunchState: vi.fn(() => Promise.resolve(() => {})),
}));

import { useJobsStore } from './jobsStore';
import { useLaunchStore } from './launchStore';
import { useNotifyStore } from './notifyStore';
import { useSettingsStore } from './settingsStore';

function makeJob(overrides: Partial<DownloadJob> = {}): DownloadJob {
  return {
    id: 'job-1',
    kind: 'modpack',
    title: 'Test Pack',
    instanceId: null,
    status: 'failed',
    message: 'Downloading',
    current: 40,
    total: 100,
    percent: 40,
    error: 'Network error',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    retry: { command: 'install_modrinth_modpack', args: { projectId: 'pack-1' } },
    ...overrides,
  };
}

describe('launchStore progress lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', {
      setTimeout: globalThis.setTimeout.bind(globalThis),
    });
    useLaunchStore.setState({ progress: null, logsByInstance: {}, lastCrash: null });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps intermediate stages at 100% visible until done stage', () => {
    useLaunchStore.getState().setProgress({
      instanceId: 'inst-1',
      stage: 'java',
      message: 'Java 21',
      current: 1,
      total: 1,
      percent: 100,
    });

    vi.advanceTimersByTime(5000);
    expect(useLaunchStore.getState().progress?.stage).toBe('java');

    useLaunchStore.getState().setProgress({
      instanceId: 'inst-1',
      stage: 'done',
      message: 'Готово',
      current: 1,
      total: 1,
      percent: 100,
    });

    vi.advanceTimersByTime(2499);
    expect(useLaunchStore.getState().progress?.stage).toBe('done');

    vi.advanceTimersByTime(2);
    expect(useLaunchStore.getState().progress).toBeNull();
  });

  it('clears progress for the finished instance', () => {
    useLaunchStore.getState().setProgress({
      instanceId: 'inst-1',
      stage: 'assets',
      message: 'Assets',
      current: 1,
      total: 2,
      percent: 50,
    });

    useLaunchStore.getState().clearProgress('inst-other');
    expect(useLaunchStore.getState().progress).not.toBeNull();

    useLaunchStore.getState().clearProgress('inst-1');
    expect(useLaunchStore.getState().progress).toBeNull();
  });
});

describe('jobsStore retry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('window', {
      setTimeout: globalThis.setTimeout.bind(globalThis),
    });
    useJobsStore.setState({ jobs: [], loaded: true });
    useNotifyStore.setState({ notices: [] });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps job on disk and suppresses error toast when retried job is canceled', async () => {
    const job = makeJob();
    useJobsStore.setState({ jobs: [job] });
    apiMocks.retryJob.mockRejectedValueOnce(new Error('Задача отменена'));
    apiMocks.listJobs.mockResolvedValueOnce([job]);

    await useJobsStore.getState().retry(job);

    expect(apiMocks.dismissJob).not.toHaveBeenCalled();
    expect(apiMocks.listJobs).toHaveBeenCalledTimes(1);
    expect(useNotifyStore.getState().notices).toEqual([]);
  });

  it('dismisses old job and reloads instances when modpack/import retry succeeds', async () => {
    const job = makeJob({ id: 'job-2', kind: 'import' });
    useJobsStore.setState({ jobs: [job] });
    apiMocks.retryJob.mockResolvedValueOnce(undefined);
    apiMocks.dismissJob.mockResolvedValueOnce(undefined);
    apiMocks.getInstances.mockResolvedValueOnce([]);
    apiMocks.getRunningInstances.mockResolvedValueOnce([]);

    await useJobsStore.getState().retry(job);
    await Promise.resolve();

    expect(apiMocks.dismissJob).toHaveBeenCalledWith('job-2');
    expect(apiMocks.getInstances).toHaveBeenCalled();
  });

  it('notifies user and reloads list on unexpected retry error', async () => {
    const job = makeJob({ id: 'job-3' });
    useJobsStore.setState({ jobs: [job] });
    apiMocks.retryJob.mockRejectedValueOnce(new Error('Network offline'));
    apiMocks.listJobs.mockResolvedValueOnce([job]);

    await useJobsStore.getState().retry(job);

    expect(apiMocks.dismissJob).not.toHaveBeenCalled();
    expect(useNotifyStore.getState().notices).toHaveLength(1);
    expect(useNotifyStore.getState().notices[0].tone).toBe('error');
  });
});

describe('settingsStore system theme resolution', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves system theme using prefers-color-scheme media query', () => {
    const doc = { documentElement: { dataset: {} as Record<string, string>, lang: 'ru' } };
    vi.stubGlobal('document', doc);

    vi.stubGlobal('window', {
      matchMedia: vi.fn().mockReturnValue({ matches: true }),
    });
    useSettingsStore.getState().applyTheme('system');
    expect(doc.documentElement.dataset.theme).toBe('light');

    vi.stubGlobal('window', {
      matchMedia: vi.fn().mockReturnValue({ matches: false }),
    });
    useSettingsStore.getState().applyTheme('system');
    expect(doc.documentElement.dataset.theme).toBe('dark');
  });
});
