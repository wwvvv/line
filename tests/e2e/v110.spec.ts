import { test, expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import fs from 'node:fs/promises';

const editorUrl = '/?session=local-demo&tab=canvas';
const draftKey = 'line.studio.local.v040';

function draft(uiDesign: unknown) {
  return JSON.stringify({ version: 1, document: {
    chapters: [], activeChapterId: null, variables: [], characters: [], scenes: [],
    writingNotes: { overall: '', world: '', style: '' }, uiDesign,
  } });
}

async function openSettings(page: Page) {
  await page.getByRole('navigation', { name: '创作模块' }).getByRole('button', { name: '界面设置' }).click();
  return page.getByTestId('studio-ui-settings');
}

async function exportDraft(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '导出本地草稿' }).click(),
  ]);
  const filename = await download.path();
  return fs.readFile(filename!);
}

async function capture(page: Page, info: TestInfo, name: string, button: Locator) {
  const prefix = 'evidence/local/' + info.project.name + '-v110-' + name;
  await fs.mkdir('evidence/local', { recursive: true });
  await button.scrollIntoViewIfNeeded();
  const facts = await button.evaluate(element => {
    const style = getComputedStyle(element), rect = element.getBoundingClientRect();
    return {
      viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      button: { width: rect.width, height: rect.height, x: rect.x, y: rect.y },
      forcedState: element.getAttribute('data-preview-state'),
      backgroundColor: style.backgroundColor, color: style.color,
      boxShadow: style.boxShadow, filter: style.filter,
      fontSize: style.fontSize, fontWeight: style.fontWeight,
    };
  });
  await fs.writeFile(prefix + '.json', JSON.stringify(facts, null, 2));
  await page.screenshot({ path: prefix + '.png', animations: 'disabled' });
}

test('button appearances remain independent through save, reload, and version 1 draft export/import', async ({ page }, info) => {
  await page.goto(editorUrl);
  let ui = await openSettings(page);
  const states = ui.getByRole('group', { name: '按钮状态' });
  const button = ui.getByTestId('studio-book-button-start');
  await ui.getByRole('textbox', { name: '按钮文案' }).fill('星际启航');
  await ui.getByRole('spinbutton', { name: '按钮宽度' }).fill('35');
  await ui.getByRole('button', { name: '背景色 #5689eb' }).click();
  await ui.getByLabel('文字颜色', { exact: true }).fill('#ffffff');
  await ui.getByRole('checkbox', { name: '投影' }).uncheck();

  await states.getByRole('button', { name: '悬停', exact: true }).click();
  await ui.getByRole('button', { name: '背景色 #29bd82' }).click();
  await ui.getByLabel('文字颜色', { exact: true }).fill('#000000');
  await ui.getByRole('checkbox', { name: '投影' }).check();
  await expect(button).toHaveCSS('background-color', 'rgb(41, 189, 130)');
  await expect(button).toHaveCSS('color', 'rgb(0, 0, 0)');
  await capture(page, info, 'editor-hover', button);

  await states.getByRole('button', { name: '点击', exact: true }).click();
  await ui.getByRole('button', { name: '背景色 #000000' }).click();
  await ui.getByLabel('文字颜色', { exact: true }).fill('#ffffff');
  await expect(button).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await expect(button).toHaveCSS('box-shadow', 'none');
  await capture(page, info, 'editor-click', button);

  await states.getByRole('button', { name: '默认', exact: true }).click();
  await expect(ui.getByLabel('自定义按钮背景色')).toHaveValue('#5689eb');
  await expect(ui.getByLabel('文字颜色', { exact: true })).toHaveValue('#ffffff');
  await expect(button).toHaveCSS('background-color', 'rgb(86, 137, 235)');
  await expect(button).toHaveCSS('filter', 'none');
  await expect(ui.getByRole('spinbutton', { name: '按钮宽度' })).toHaveValue('35');
  await capture(page, info, 'editor-default', button);
  await ui.getByRole('button', { name: '保存', exact: true }).click();
  await expect(ui.getByText('已保存本地演示参数')).toBeVisible();

  await page.getByRole('navigation', { name: '创作模块' }).getByRole('button', { name: '剧情树' }).click();
  const buffer = await exportDraft(page);
  const saved = JSON.parse(buffer.toString('utf8'));
  expect(saved.version).toBe(1);
  expect(saved.document.uiDesign.buttons.start.states.default).toEqual({
    fill: '#5689eb', foreground: '#ffffff', shadow: false,
  });
  expect(saved.document.uiDesign.buttons.start.states.hover).toEqual({
    fill: '#29bd82', foreground: '#000000', shadow: true,
  });
  expect(saved.document.uiDesign.buttons.start.states.click.fill).toBe('#000000');
  expect(saved.document.uiDesign.buttons.start.width).toBe(35);

  await page.reload();
  ui = await openSettings(page);
  await expect(ui.getByRole('textbox', { name: '按钮文案' })).toHaveValue('星际启航');
  await ui.getByRole('group', { name: '按钮状态' }).getByRole('button', { name: '悬停' }).click();
  await expect(ui.getByLabel('自定义按钮背景色')).toHaveValue('#29bd82');
  await expect(ui.getByRole('checkbox', { name: '投影' })).toBeChecked();
  await ui.getByRole('group', { name: '按钮状态' }).getByRole('button', { name: '点击', exact: true }).click();
  await expect(ui.getByTestId('studio-book-button-start')).toHaveCSS('background-color', 'rgb(0, 0, 0)');

  await ui.getByRole('textbox', { name: '按钮文案' }).fill('待替换的临时文案');
  await ui.getByRole('button', { name: '保存', exact: true }).click();
  await page.getByRole('navigation', { name: '创作模块' }).getByRole('button', { name: '剧情树' }).click();
  await page.getByTestId('studio-draft-file').setInputFiles({
    name: 'v110-states.json', mimeType: 'application/json', buffer,
  });
  await page.getByRole('dialog', { name: '导入本地草稿' }).getByRole('button', { name: '确认替换当前草稿' }).click();
  ui = await openSettings(page);
  await expect(ui.getByRole('textbox', { name: '按钮文案' })).toHaveValue('星际启航');
  for (const [label, hex] of [['默认', '#5689eb'], ['悬停', '#29bd82'], ['点击', '#000000']]) {
    await ui.getByRole('group', { name: '按钮状态' }).getByRole('button', { name: label, exact: true }).click();
    await expect(ui.getByLabel('自定义按钮背景色')).toHaveValue(hex);
  }
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '{}').version, draftKey)).toBe(1);
});

test('runtime pointer hover and press use the saved appearances without changing screen actions', async ({ page }, info) => {
  const raw = draft({ buttons: {
    start: { states: {
      default: { fill: '#5689eb', foreground: '#ffffff', shadow: false },
      hover: { fill: '#29bd82', foreground: '#000000', shadow: true },
      click: { fill: '#000000', foreground: '#ffffff', shadow: false },
    } },
    load: { states: {
      default: { fill: '#ffffff', foreground: '#101014', shadow: false },
      hover: { fill: '#29bd82', foreground: '#000000', shadow: true },
      click: { fill: '#5689eb', foreground: '#ffffff', shadow: false },
    } },
  } });
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: draftKey, value: raw });
  await page.goto(editorUrl);
  await page.getByRole('button', { name: '全局预览' }).click();
  const dialog = page.getByRole('dialog', { name: '本地剧情预览' });
  const nav = dialog.getByRole('navigation', { name: '预览模块' });
  await nav.getByRole('button', { name: '起始页', exact: true }).click();
  const start = dialog.getByTestId('studio-book-button-start');
  await page.mouse.move(1, 1);
  await expect(start).toHaveCSS('background-color', 'rgb(86, 137, 235)');
  await capture(page, info, 'runtime-default', start);
  await start.hover();
  await expect(start).toHaveCSS('background-color', 'rgb(41, 189, 130)');
  await expect(start).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(start).toHaveCSS('filter', 'none');
  await capture(page, info, 'runtime-hover', start);
  await page.mouse.down();
  try {
    await expect(start).toHaveCSS('background-color', 'rgb(0, 0, 0)');
    await expect(start).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(start).toHaveCSS('box-shadow', 'none');
    await capture(page, info, 'runtime-click', start);
  } finally {
    await page.mouse.move(1, 1);
    await page.mouse.up();
  }
  await expect(start).toHaveCSS('background-color', 'rgb(86, 137, 235)');
  await start.click();
  await expect(dialog.getByTestId('studio-local-player')).toBeVisible();

  await nav.getByRole('button', { name: '菜单', exact: true }).click();
  const load = dialog.getByTestId('studio-book-button-load');
  await load.hover();
  await expect(load).toHaveCSS('background-color', 'rgb(41, 189, 130)');
  await page.mouse.down();
  try {
    await expect(load).toHaveCSS('background-color', 'rgb(86, 137, 235)');
  } finally {
    await page.mouse.move(1, 1);
    await page.mouse.up();
  }
  await expect(load).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await load.click();
  await expect(dialog.getByTestId('studio-save-load')).toBeVisible();
  await expect(dialog.getByRole('tab', { name: '读档' })).toHaveAttribute('aria-selected', 'true');
});

test('discarding menu changes keeps its property panel on a menu button', async ({ page }, info) => {
  await page.goto(editorUrl);
  const ui = await openSettings(page);
  await ui.getByRole('navigation', { name: '界面设计类型' }).getByRole('button', { name: '菜单', exact: true }).click();
  for (const [key, label] of [['save', '存档'], ['back', '返回']]) {
    await ui.getByRole('combobox', { name: '选择菜单按钮' }).selectOption(key);
    await ui.getByRole('textbox', { name: '按钮文案' }).fill('未保存的按钮文案');
    await ui.getByRole('group', { name: '按钮状态' }).getByRole('button', { name: '悬停' }).click();
    await ui.getByRole('button', { name: '背景色 #29bd82' }).click();
    await ui.getByRole('button', { name: '丢弃改动' }).click();
    await expect(ui.getByRole('combobox', { name: '选择菜单按钮' })).toHaveValue(key);
    await expect(ui.getByRole('textbox', { name: '按钮文案' })).toHaveValue(label);
    await expect(ui.getByRole('group', { name: '按钮状态' }).getByRole('button', { name: '默认', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(ui.getByTestId('studio-book-button-' + key)).toHaveText(label);
    await capture(page, info, 'menu-discard-' + key, ui.getByTestId('studio-book-button-' + key));
  }

  await ui.getByRole('textbox', { name: '按钮文案' }).fill('返回旅程');
  await ui.getByRole('button', { name: '保存', exact: true }).click();
  await expect(ui.getByTestId('studio-book-button-back')).toHaveText('返回旅程');
  await expect(ui.getByTestId('studio-book-button-load')).toHaveText('读档');
  await ui.getByRole('navigation', { name: '界面设计类型' }).getByRole('button', { name: '起始页', exact: true }).click();
  await expect(ui.getByRole('textbox', { name: '按钮文案' })).toHaveValue('开始阅读');
});

test('legacy appearances migrate while invalid state values and unknown fields are discarded', async ({ page }) => {
  await page.goto(editorUrl);
  const raw = draft({ buttons: {
    start: {
      fill: '#5689EB', foreground: '#ffffff', shadow: false,
      width: 999, height: -99, fontSize: '48',
      states: {
        default: { fill: 'javascript:alert(1)', foreground: '#ABCDEF', shadow: 'yes' },
        hover: { fill: 'url(https://invalid.example/track.png)', foreground: [], shadow: 'yes', width: 900 },
        click: { fill: '#123456', foreground: ['#ffffff'], shadow: true, fontSize: 999 },
        unknown: { fill: '#ffffff' },
      },
    },
    load: { fill: '#AABBCC', foreground: '#000000', shadow: true, width: 42 },
    save: { states: null },
    restart: { states: { default: [], hover: null, click: 'invalid' } },
  } });
  await page.getByTestId('studio-draft-file').setInputFiles({
    name: 'legacy-and-invalid-states.json', mimeType: 'application/json', buffer: Buffer.from(raw),
  });
  await page.getByRole('dialog', { name: '导入本地草稿' }).getByRole('button', { name: '确认替换当前草稿' }).click();
  const sanitized = JSON.parse((await exportDraft(page)).toString('utf8'));
  const start = sanitized.document.uiDesign.buttons.start;
  expect(start.states.default).toEqual({ fill: '#5689eb', foreground: '#abcdef', shadow: false });
  expect(start.states.hover).toEqual({});
  expect(start.states.click).toEqual({ fill: '#123456', shadow: true });
  expect(Object.keys(start.states)).toEqual(['default', 'hover', 'click']);
  expect(start.width).toBe(90);
  expect(start.height).toBe(4);
  expect(start.fontSize).toBe(20);
  expect(JSON.stringify(sanitized)).not.toContain('invalid.example');
  expect(JSON.stringify(sanitized)).not.toContain('javascript:');
  expect(sanitized.document.uiDesign.buttons.load.states.default).toEqual({
    fill: '#aabbcc', foreground: '#000000', shadow: true,
  });
  expect(sanitized.document.uiDesign.buttons.restart.states.hover).toEqual({});

  const ui = await openSettings(page);
  await ui.getByRole('group', { name: '按钮状态' }).getByRole('button', { name: '悬停' }).click();
  await expect(ui.getByTestId('studio-book-button-start')).toHaveCSS('background-color', 'rgb(86, 137, 235)');
  await expect(ui.getByTestId('studio-book-button-start')).toHaveCSS('color', 'rgb(171, 205, 239)');
  await ui.getByRole('navigation', { name: '界面设计类型' }).getByRole('button', { name: '菜单', exact: true }).click();
  await expect(ui.getByLabel('自定义按钮背景色')).toHaveValue('#aabbcc');
  await ui.getByRole('button', { name: '背景色 #29bd82' }).click();
  await ui.getByRole('group', { name: '按钮状态' }).getByRole('button', { name: '悬停' }).click();
  await expect(ui.getByLabel('自定义按钮背景色')).toHaveValue('#29bd82');
  await expect(ui.getByTestId('studio-book-button-load')).toHaveCSS('background-color', 'rgb(41, 189, 130)');
});

test('start and menu preview stages fit the dialog in both orientations', async ({ page }) => {
  await page.goto(editorUrl);
  await page.getByRole('button', { name: '全局预览' }).click();
  const dialog = page.getByRole('dialog', { name: '本地剧情预览' });
  for (const [orientation, ratio] of [['横屏', 16 / 9], ['竖屏', 9 / 16]] as const) {
    await dialog.getByRole('group', { name: '预览方向' }).getByRole('button', { name: orientation }).click();
    for (const [label, kind] of [['起始页', 'start'], ['菜单', 'menu']] as const) {
      await dialog.getByRole('navigation', { name: '预览模块' }).getByRole('button', { name: label, exact: true }).click();
      const stage = dialog.getByTestId('studio-preview-' + kind);
      const frame = await stage.boundingBox();
      const shell = await dialog.boundingBox();
      expect(frame).not.toBeNull();
      expect(shell).not.toBeNull();
      expect(frame!.x, orientation + label + ' left edge').toBeGreaterThanOrEqual(shell!.x);
      expect(frame!.x + frame!.width, orientation + label + ' right edge').toBeLessThanOrEqual(shell!.x + shell!.width);
      expect(Math.abs(frame!.width / ratio - frame!.height), orientation + label + ' aspect ratio').toBeLessThanOrEqual(1);
      for (const button of await stage.getByRole('button').all()) {
        const bounds = await button.boundingBox();
        expect(bounds).not.toBeNull();
        expect(bounds!.x).toBeGreaterThanOrEqual(frame!.x);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(frame!.x + frame!.width);
        expect(bounds!.y).toBeGreaterThanOrEqual(frame!.y);
        expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(frame!.y + frame!.height);
        const text = await button.evaluate(element => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const rect = range.getBoundingClientRect();
          return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
        });
        expect(text.x, orientation + label + ' label left').toBeGreaterThanOrEqual(bounds!.x - 1);
        expect(text.x + text.width, orientation + label + ' label right').toBeLessThanOrEqual(bounds!.x + bounds!.width + 1);
        expect(text.y, orientation + label + ' label top').toBeGreaterThanOrEqual(bounds!.y - 1);
        expect(text.y + text.height, orientation + label + ' label bottom').toBeLessThanOrEqual(bounds!.y + bounds!.height + 1);
      }
    }
  }
});

