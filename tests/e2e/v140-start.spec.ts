import { test, expect, type Page, type Locator, type TestInfo } from '@playwright/test';
import fs from 'node:fs/promises';

const editorUrl = '/?session=local-demo&tab=canvas';

function draft(uiDesign?: unknown) {
  return { version: 1, document: {
    chapters: [], activeChapterId: null, variables: [], characters: [], scenes: [],
    writingNotes: { overall: '', world: '', style: '' },
    ...(uiDesign === undefined ? {} : { uiDesign }),
  } };
}

async function settings(page: Page) {
  await page.getByRole('navigation', { name: '创作模块' }).getByRole('button', { name: '界面设置' }).click();
  return page.getByTestId('studio-ui-settings');
}

async function importDraft(page: Page, value: unknown) {
  await page.getByRole('navigation', { name: '创作模块' }).getByRole('button', { name: '剧情树' }).click();
  await page.getByTestId('studio-draft-file').setInputFiles({
    name: 'start-layout.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)),
  });
  await page.getByRole('dialog', { name: '导入本地草稿' }).getByRole('button', { name: '确认替换当前草稿' }).click();
}

async function exportDraft(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '导出本地草稿' }).click(),
  ]);
  return JSON.parse(await fs.readFile((await download.path())!, 'utf8'));
}

async function capture(page: Page, info: TestInfo, label: string) {
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({ path: 'evidence/local/' + info.project.name + '-v140-' + label + '.png', animations: 'disabled' });
}

async function expectPair(stage: Locator) {
  await expect(stage.getByRole('button')).toHaveCount(2);
  await expect(stage.locator('.studio-book-title')).toHaveCount(0);
  const frame = await stage.boundingBox();
  expect(frame).not.toBeNull();
  for (const [index, name] of ['开始游戏', '读档'].entries()) {
    const button = stage.getByRole('button', { name, exact: true });
    await expect(button).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(button).toHaveCSS('font-size', '12px');
    const bounds = await button.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(frame!.x);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(frame!.x + frame!.width + 1);
    expect(bounds!.y).toBeGreaterThanOrEqual(frame!.y);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(frame!.y + frame!.height + 1);
    // Native source observations were taken on a 733 x 412 stage. Shorter local
    // stages may shrink the leading spacer to keep both text buttons usable.
    if (frame!.height >= 355) {
      expect(Math.abs(bounds!.width / frame!.width - 0.4)).toBeLessThan(0.015);
      expect(Math.abs((bounds!.y - frame!.y) / frame!.height - (0.66 + index * 0.1))).toBeLessThan(0.015);
    }
  }
}

test('fresh drafts share the observed two-button start template and correct runtime actions', async ({ page }, info) => {
  await page.goto(editorUrl);
  const ui = await settings(page);
  await expectPair(ui.getByTestId('studio-book-start'));
  await expect(ui.getByRole('textbox', { name: '起始页标题' })).toHaveValue('');
  await expect(ui.getByRole('spinbutton', { name: '按钮宽度' })).toHaveValue('40');
  await expect(ui.getByRole('spinbutton', { name: '按钮高度' })).toHaveValue('8');
  await expect(ui.getByRole('spinbutton', { name: '按钮字号' })).toHaveValue('12');
  await ui.getByTestId('studio-book-button-startLoad').click();
  await expect(ui.getByRole('combobox', { name: '选择起始页按钮' })).toHaveValue('startLoad');
  await expect(ui.getByRole('textbox', { name: '按钮文案' })).toHaveValue('读档');
  await capture(page, info, 'start-settings');

  await ui.getByRole('button', { name: '保存', exact: true }).click();
  const saved = await exportDraft(page);
  expect(saved.document.uiDesign.startLayout).toBe('start-load');
  expect(saved.document.uiDesign.startTitle).toBe('');
  await page.getByRole('button', { name: '全局预览' }).click();
  const preview = page.getByRole('dialog', { name: '本地剧情预览' });
  const modules = preview.getByRole('navigation', { name: '预览模块' });
  await modules.getByRole('button', { name: '起始页', exact: true }).click();
  for (const orientation of ['横屏', '竖屏']) {
    await preview.getByRole('group', { name: '预览方向' }).getByRole('button', { name: orientation }).click();
    await expectPair(preview.getByTestId('studio-book-start'));
    await capture(page, info, 'start-runtime-' + (orientation === '横屏' ? 'landscape' : 'portrait'));
  }
  await preview.getByTestId('studio-book-button-startLoad').click();
  await expect(preview.getByTestId('studio-save-load')).toBeVisible();
  await expect(preview.getByRole('tab', { name: '读档' })).toHaveAttribute('aria-selected', 'true');
  await preview.getByTestId('studio-save-load').getByRole('button', { name: '取消', exact: true }).click();
  await modules.getByRole('button', { name: '起始页', exact: true }).click();
  await preview.getByTestId('studio-book-button-start').click();
  await expect(preview.getByTestId('studio-local-player')).toBeVisible();
  await preview.getByRole('button', { name: '关闭全局预览' }).click();
  await page.reload();
  await expectPair((await settings(page)).getByTestId('studio-book-start'));
});

test('a complete v1.3 single-button draft preserves its layout and settings through migration', async ({ page }) => {
  const menuButton = (label: string) => ({
    label, width: 40, height: 8, fontSize: 12, bold: false,
    states: { default: { fill: '#ffffff', foreground: '#101014', shadow: false }, hover: {}, click: {} },
  });
  const legacy = {
    orientation: 'landscape', startTitle: '我的旧作品', menuTitle: '旧菜单',
    startBackground: '#112233', menuBackground: '#223344',
    startMedia: { id: 'media-12345678-1234-4234-9234-123456789abc', kind: 'image', name: '旧背景.png' },
    menuMedia: null, startTitleFontSize: 36, menuTitleFontSize: 28,
    buttons: {
      start: {
        label: '开始阅读', width: 22, height: 13, fontSize: 20, bold: true,
        states: {
          default: { fill: '#ffc326', foreground: '#111111', shadow: true },
          hover: { fill: '#29bd82', shadow: false }, click: { fill: '#5689eb' },
        },
      },
      load: { ...menuButton('读取往事'), width: 43 },
      save: menuButton('存档'), restart: menuButton('重新开始'), back: menuButton('返回'),
    },
  };
  await page.goto(editorUrl);
  await importDraft(page, draft(legacy));
  let ui = await settings(page);
  const start = ui.getByTestId('studio-book-start');
  await expect(start).toHaveAttribute('data-start-layout', 'single');
  await expect(start.getByRole('button')).toHaveCount(1);
  await expect(start.getByRole('button', { name: '开始阅读' })).toHaveCSS('background-color', 'rgb(255, 195, 38)');
  await expect(start.getByText('我的旧作品')).toBeVisible();
  await expect(ui.getByRole('combobox', { name: '选择起始页按钮' })).toHaveCount(0);
  await ui.getByRole('button', { name: '保存', exact: true }).click();
  const first = await exportDraft(page);
  const normalized = first.document.uiDesign;
  expect(normalized.startLayout).toBe('single');
  for (const [key, value] of Object.entries(legacy)) {
    if (key !== 'buttons') expect(normalized[key]).toEqual(value);
  }
  for (const [key, value] of Object.entries(legacy.buttons)) expect(normalized.buttons[key]).toEqual(value);
  await page.reload();
  ui = await settings(page);
  await expect(ui.getByTestId('studio-book-start').getByRole('button')).toHaveCount(1);
  expect((await exportDraft(page)).document).toEqual(first.document);
  await importDraft(page, first);
  expect((await exportDraft(page)).document).toEqual(first.document);
  await page.getByRole('button', { name: '全局预览' }).click();
  const preview = page.getByRole('dialog', { name: '本地剧情预览' });
  await preview.getByRole('navigation', { name: '预览模块' }).getByRole('button', { name: '起始页', exact: true }).click();
  await expect(preview.getByTestId('studio-book-start').getByRole('button')).toHaveCount(1);
  await expect(preview.getByTestId('studio-book-button-startLoad')).toHaveCount(0);
});

test('documents without UI settings and invalid layout markers retain legacy defaults', async ({ page }) => {
  await page.goto(editorUrl);
  for (const value of [undefined, { startLayout: 'unsupported' }, { startLayout: ['start-load'] }]) {
    await importDraft(page, draft(value));
    const ui = await settings(page);
    const start = ui.getByTestId('studio-book-start');
    await expect(start).toHaveAttribute('data-start-layout', 'single');
    await expect(start.getByRole('button')).toHaveCount(1);
    await expect(start.getByText('互动小说')).toBeVisible();
    await expect(start.getByRole('button', { name: '开始阅读' })).toHaveCSS('background-color', 'rgb(255, 195, 38)');
    await expect(ui.getByRole('spinbutton', { name: '按钮字号' })).toHaveValue('20');
    const saved = await exportDraft(page);
    expect(saved.document.uiDesign.startLayout).toBe('single');
  }
});

test('start-page load remains independent from menu load through discard, undo and reload', async ({ page }) => {
  await page.goto(editorUrl);
  let ui = await settings(page);
  const screens = ui.getByRole('navigation', { name: '界面设计类型' });
  await ui.getByRole('combobox', { name: '选择起始页按钮' }).selectOption('startLoad');
  await ui.getByRole('textbox', { name: '按钮文案' }).fill('继续旅程');
  await ui.getByRole('button', { name: '背景色 #29bd82' }).click();
  await ui.getByRole('button', { name: '保存', exact: true }).click();
  await screens.getByRole('button', { name: '菜单', exact: true }).click();
  await expect(ui.getByRole('combobox', { name: '选择菜单按钮' })).toHaveValue('load');
  await expect(ui.getByRole('textbox', { name: '按钮文案' })).toHaveValue('读档');
  await expect(ui.getByLabel('自定义按钮背景色')).toHaveValue('#ffffff');
  await ui.getByRole('textbox', { name: '按钮文案' }).fill('菜单读取');
  await ui.getByRole('button', { name: '背景色 #5689eb' }).click();
  await ui.getByRole('button', { name: '保存', exact: true }).click();
  await screens.getByRole('button', { name: '起始页', exact: true }).click();
  await ui.getByRole('combobox', { name: '选择起始页按钮' }).selectOption('startLoad');
  await expect(ui.getByRole('textbox', { name: '按钮文案' })).toHaveValue('继续旅程');
  await expect(ui.getByLabel('自定义按钮背景色')).toHaveValue('#29bd82');
  await ui.getByRole('textbox', { name: '按钮文案' }).fill('未保存文案');
  await ui.getByRole('group', { name: '按钮状态' }).getByRole('button', { name: '点击', exact: true }).click();
  await ui.getByRole('button', { name: '背景色 #000000' }).click();
  await ui.getByRole('button', { name: '丢弃改动' }).click();
  await expect(ui.getByRole('combobox', { name: '选择起始页按钮' })).toHaveValue('startLoad');
  await expect(ui.getByRole('textbox', { name: '按钮文案' })).toHaveValue('继续旅程');
  await expect(ui.getByRole('group', { name: '按钮状态' }).getByRole('button', { name: '默认', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(ui.getByTestId('studio-book-button-startLoad')).toHaveCSS('background-color', 'rgb(41, 189, 130)');

  await page.getByRole('navigation', { name: '创作模块' }).getByRole('button', { name: '剧情树' }).click();
  await page.getByRole('button', { name: '撤销' }).click();
  let exported = await exportDraft(page);
  expect(exported.document.uiDesign.buttons.startLoad.label).toBe('继续旅程');
  expect(exported.document.uiDesign.buttons.load.label).toBe('读档');
  await page.getByRole('button', { name: '重做' }).click();
  exported = await exportDraft(page);
  expect(exported.document.uiDesign.buttons.load.label).toBe('菜单读取');
  await page.reload();
  ui = await settings(page);
  await ui.getByRole('combobox', { name: '选择起始页按钮' }).selectOption('startLoad');
  await expect(ui.getByRole('textbox', { name: '按钮文案' })).toHaveValue('继续旅程');
  await expect(ui.getByLabel('自定义按钮背景色')).toHaveValue('#29bd82');
  await page.getByRole('button', { name: '全局预览' }).click();
  const preview = page.getByRole('dialog', { name: '本地剧情预览' });
  const modules = preview.getByRole('navigation', { name: '预览模块' });
  await modules.getByRole('button', { name: '起始页', exact: true }).click();
  await preview.getByRole('button', { name: '继续旅程', exact: true }).click();
  await expect(preview.getByRole('tab', { name: '读档' })).toHaveAttribute('aria-selected', 'true');
  await preview.getByTestId('studio-save-load').getByRole('button', { name: '取消', exact: true }).click();
  await modules.getByRole('button', { name: '菜单', exact: true }).click();
  await expect(preview.getByTestId('studio-book-button-load')).toHaveCSS('background-color', 'rgb(86, 137, 235)');
  await preview.getByRole('button', { name: '菜单读取', exact: true }).click();
  await expect(preview.getByRole('tab', { name: '读档' })).toHaveAttribute('aria-selected', 'true');
});
