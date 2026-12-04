import { describe, expect, it } from 'vitest';
import { mockInvoke } from './mock';
import typesSource from '../api/types.ts?raw';
import mockSource from '../api/mock.ts?raw';

/**
 * Контракт между фронтендом и мок-API: каждая команда, которую вызывает
 * `src/api/types.ts`, обязана иметь обработчик в `src/api/mock.ts`.
 * Иначе в браузерном dev-режиме соответствующее место падает.
 */
function readCommands(source: string): string[] {
  return [...source.matchAll(/invoke<[^>]*>\('([a-z_]+)'/g)].map((match) => match[1]);
}

function readMockCases(source: string): Set<string> {
  return new Set([...source.matchAll(/case '([a-z_]+)'/g)].map((match) => match[1]));
}

describe('mock API contract', () => {
  it('finds api commands in types.ts', () => {
    expect(readCommands(typesSource).length).toBeGreaterThan(50);
  });

  it('handles every api command in the mock', () => {
    const cases = readMockCases(mockSource);
    const missing = readCommands(typesSource).filter((command) => !cases.has(command));
    expect(missing).toEqual([]);
  });

  it('does not embed real external URLs', () => {
    const urls = [...mockSource.matchAll(/https?:\/\/[^\s'"`]+/g)].map((match) => match[0]);
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(new URL(url).hostname, url).toBe('example.invalid');
    }
  });

  it('implements consistent mock responses and validation', async () => {
    const toggledOff = await mockInvoke<string>('toggle_installed_mod', {
      fileName: 'sodium.jar',
    });
    expect(toggledOff).toBe('sodium.jar.disabled');
    const toggledOn = await mockInvoke<string>('toggle_installed_mod', {
      fileName: toggledOff,
    });
    expect(toggledOn).toBe('sodium.jar');

    const upd = await mockInvoke<{ currentVersion: string }>('check_launcher_update');
    expect(upd.currentVersion).toBe('0.2.7');

    await expect(
      mockInvoke('rename_account', { accountId: 'acc-1', username: 'ab' }),
    ).rejects.toThrow();

    const imported = await mockInvoke<{ name: string }>('import_mrpack_file', {
      filePath: 'pack.mrpack',
      customName: '   ',
    });
    expect(imported.name).toBe('Модпак');
  });
});
