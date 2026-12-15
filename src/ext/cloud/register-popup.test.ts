// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  document.body.innerHTML = '<div id="more-dropdown"><div class="secondary-actions"></div></div>';
});
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

it('omits cloud menu item when cloud is the main action', async () => {
  const { generalSettings } = await import('../../utils/storage-utils');
  generalSettings.saveBehavior = 'saveToCloud';
  const { initCloudPopupPlugin } = await import('./register-popup');
  await initCloudPopupPlugin();
  expect(document.querySelector('.cloud-secondary-action')).toBeNull();
});

it('adds exactly one cloud menu item when cloud is not the main action', async () => {
  const { generalSettings } = await import('../../utils/storage-utils');
  generalSettings.saveBehavior = 'addToObsidian';
  const { initCloudPopupPlugin } = await import('./register-popup');
  await initCloudPopupPlugin();
  expect(document.querySelectorAll('.cloud-secondary-action').length).toBe(1);
});

it('ignores a second save request while the first is still in flight', async () => {
  vi.useFakeTimers();
  document.body.innerHTML = `
    <textarea id="note-content-field">Body</textarea>
    <textarea id="note-name-field">Title</textarea>
    <input id="path-name-field" value="">
    <button id="clip-btn">Clip</button>`;
  const upload = vi.fn().mockResolvedValue({ success: true });
  vi.doMock('./upload', () => ({ executeRemoteUpload: upload }));

  try {
    const { handleSaveToCloud } = await import('./register-popup');
    await Promise.all([handleSaveToCloud(), handleSaveToCloud()]);
    expect(upload).toHaveBeenCalledTimes(1);
  } finally {
    vi.doUnmock('./upload');
    vi.useRealTimers();
  }
});
