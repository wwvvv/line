import { test, expect, type Page, type Locator, type TestInfo } from '@playwright/test';
import fs from 'node:fs/promises';

const editorUrl = '/?session=local-demo&tab=canvas';
const defaults = {
  fontSize: 17, bold: false, fill: '#000000', opacity: 28, foreground: '#ffffff',
  x: 5, y: 12, width: 90, height: 74, horizontalAlign: 'left', verticalAlign: 'top',
};
type DialogueDesign = typeof defaults;

test.describe.configure({ timeout: 60_000 });

async function gameSettings(page: Page) {
  await page.getByRole('navigation', { name: '创作模块' }).getByRole('button', { name: '界面设置' }).click();
  const ui = page.getByTestId('studio-ui-settings');
  await ui.getByRole('navigation', { name: '界面设计类型' }).getByRole('button', { name: '游戏界面', exact: true }).click();
  return ui;
}

async function tree(page: Page) {
  await page.getByRole('navigation', { name: '创作模块' }).getByRole('button', { name: '剧情树' }).click();
}

async function createDialogue(page: Page, lines: { speaker: string; text: string }[]) {
  await tree(page);
  await page.getByRole('button', { name: '新章节' }).click();
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加基础节点/ }).click();
  const inspector = page.getByTestId('studio-node-inspector');
  await inspector.getByTestId('studio-node-title').fill('对话测试节点');
  for (const [index, line] of lines.entries()) {
    await inspector.getByRole('button', { name: /新增对话/ }).click();
    await inspector.getByRole('textbox', { name: '对话角色 ' + (index + 1), exact: true }).fill(line.speaker);
    await inspector.getByRole('textbox', { name: '对话内容 ' + (index + 1), exact: true }).fill(line.text);
  }
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
}

async function openPreview(page: Page) {
  await page.getByRole('button', { name: '全局预览' }).click();
  const preview = page.getByRole('dialog', { name: '本地剧情预览' });
  await expect(preview).toBeVisible();
  await preview.getByRole('navigation', { name: '预览模块' }).getByRole('button', { name: '游戏界面', exact: true }).click();
  return preview;
}

async function exportDraft(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '导出本地草稿' }).click(),
  ]);
  return JSON.parse(await fs.readFile((await download.path())!, 'utf8'));
}

async function importDraft(page: Page, value: unknown, rawJson?: string) {
  await tree(page);
  await page.getByTestId('studio-draft-file').setInputFiles({
    name: 'dialogue-v150.json', mimeType: 'application/json',
    buffer: Buffer.from(rawJson ?? JSON.stringify(value)),
  });
  await page.getByRole('dialog', { name: '导入本地草稿' }).getByRole('button', { name: '确认替换当前草稿' }).click();
}

async function capture(page: Page, info: TestInfo, label: string) {
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({
    path: 'evidence/local/' + info.project.name + '-v150-dialogue-' + label + '.png',
    animations: 'disabled',
  });
}

async function expectControls(ui: Locator, design: DialogueDesign) {
  const fields = {
    对话文字字号: design.fontSize, 对话框不透明度: design.opacity,
    '对话文本区域 X': design.x, '对话文本区域 Y': design.y,
    对话文本区域宽度: design.width, 对话文本区域高度: design.height,
  };
  for (const [name, value] of Object.entries(fields)) {
    await expect(ui.getByRole('spinbutton', { name, exact: true })).toHaveValue(String(value));
  }
  await expect(ui.getByRole('checkbox', { name: '对话文字加粗' })).toBeChecked({ checked: design.bold });
  await expect(ui.getByLabel('对话框底色', { exact: true })).toHaveValue(design.fill);
  await expect(ui.getByLabel('对话文字颜色', { exact: true })).toHaveValue(design.foreground);
  const horizontal = { left: '左', center: '居中', right: '右' };
  const vertical = { top: '顶', middle: '居中', bottom: '底' };
  await expect(ui.getByRole('group', { name: '对话文字横向对齐' })
    .getByRole('button', { name: horizontal[design.horizontalAlign as keyof typeof horizontal], exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(ui.getByRole('group', { name: '对话文字纵向对齐' })
    .getByRole('button', { name: vertical[design.verticalAlign as keyof typeof vertical], exact: true })).toHaveAttribute('aria-pressed', 'true');
}

function rgb(hex: string) {
  return 'rgb(' + [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16)).join(', ') + ')';
}

async function expectRendering(stage: Locator, design: DialogueDesign) {
  const frame = stage.getByTestId('studio-game-dialogue');
  const region = frame.getByTestId('studio-game-dialogue-region');
  await expect(frame).toBeVisible();
  await expect(frame).toHaveCSS('font-size', design.fontSize + 'px');
  await expect(frame).toHaveCSS('font-weight', design.bold ? '700' : '400');
  await expect(frame).toHaveCSS('opacity', '1');
  await expect(frame.getByTestId('studio-game-dialogue-background')).toHaveCSS('background-color', rgb(design.fill));
  await expect(frame.getByTestId('studio-game-dialogue-background')).toHaveCSS('opacity', String(design.opacity / 100));
  await expect(frame.getByTestId('studio-game-dialogue-text')).toHaveCSS('color', rgb(design.foreground));
  await expect(frame.getByTestId('studio-game-dialogue-text')).toHaveCSS('opacity', '1');
  await expect(region).toHaveCSS('text-align', design.horizontalAlign);
  await expect(region).toHaveCSS('overflow-y', 'auto');
  await expect(region).toHaveAttribute('tabindex', '0');
  await expect(frame.locator('.studio-game-dialogue-layout')).toHaveCSS('justify-content',
    design.verticalAlign === 'middle' ? 'center' : design.verticalAlign === 'bottom' ? 'flex-end' : 'flex-start');
  await expect(frame.getByRole('button')).toHaveCount(0);

  const geometry = await stage.evaluate(element => {
    const frameElement = element.querySelector('[data-testid="studio-game-dialogue"]');
    const regionElement = element.querySelector('[data-testid="studio-game-dialogue-region"]');
    if (!frameElement || !regionElement) throw new Error('Dialogue frame or text region is absent');
    const stageBox = element.getBoundingClientRect(), css = getComputedStyle(element);
    const left = parseFloat(css.borderLeftWidth), right = parseFloat(css.borderRightWidth);
    const top = parseFloat(css.borderTopWidth), bottom = parseFloat(css.borderBottomWidth);
    const rect = (node: Element) => {
      const box = node.getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width, height: box.height };
    };
    return {
      stage: { x: stageBox.x + left, y: stageBox.y + top, width: stageBox.width - left - right, height: stageBox.height - top - bottom },
      frame: rect(frameElement), region: rect(regionElement),
    };
  });
  const close = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);
  expect(geometry.stage.width).toBeGreaterThan(0);
  expect(geometry.stage.height).toBeGreaterThan(0);
  close(geometry.frame.x, geometry.stage.x);
  close(geometry.frame.width, geometry.stage.width);
  close(geometry.frame.height, geometry.stage.height * 0.18);
  close(geometry.frame.y + geometry.frame.height, geometry.stage.y + geometry.stage.height);
  close(geometry.region.x, geometry.frame.x + geometry.frame.width * design.x / 100);
  close(geometry.region.y, geometry.frame.y + geometry.frame.height * design.y / 100);
  close(geometry.region.width, geometry.frame.width * design.width / 100);
  close(geometry.region.height, geometry.frame.height * design.height / 100);
  expect(geometry.region.x).toBeGreaterThanOrEqual(geometry.frame.x - 1);
  expect(geometry.region.y).toBeGreaterThanOrEqual(geometry.frame.y - 1);
  expect(geometry.region.x + geometry.region.width).toBeLessThanOrEqual(geometry.frame.x + geometry.frame.width + 1);
  expect(geometry.region.y + geometry.region.height).toBeLessThanOrEqual(geometry.frame.y + geometry.frame.height + 1);
}

async function expectLongTextReadable(region: Locator) {
  for (const edge of ['start', 'end'] as const) {
    const metrics = await region.evaluate((element, end) => {
      element.scrollTop = end === 'end' ? element.scrollHeight : 0;
      const text = element.querySelector('[data-testid="studio-game-dialogue-text"]')?.firstChild;
      if (!text?.textContent) throw new Error('Expected a real dialogue text node');
      const range = document.createRange(), length = text.textContent.length;
      range.setStart(text, end === 'end' ? length - 1 : 0);
      range.setEnd(text, end === 'end' ? length : 1);
      const glyph = range.getBoundingClientRect(), viewport = element.getBoundingClientRect();
      return {
        scrollTop: element.scrollTop, maximum: element.scrollHeight - element.clientHeight,
        overflowX: element.scrollWidth - element.clientWidth,
        glyphVisible: glyph.bottom > viewport.top && glyph.top < viewport.bottom
          && glyph.right > viewport.left && glyph.left < viewport.right,
      };
    }, edge);
    expect(metrics.maximum).toBeGreaterThan(100);
    expect(metrics.overflowX).toBeLessThanOrEqual(1);
    expect(metrics.glyphVisible, edge + ' of a long dialogue must remain reachable').toBe(true);
    expect(Math.abs(metrics.scrollTop - (edge === 'end' ? metrics.maximum : 0))).toBeLessThanOrEqual(1);
  }
}

test('observed dialogue defaults fit both stage orientations and long text remains scrollable', async ({ page }, info) => {
  await page.goto(editorUrl);
  let ui = await gameSettings(page);
  await expectControls(ui, defaults);
  await expect(ui.getByText('对话框底图上传尚未接入。', { exact: true })).toBeVisible();
  await expect(ui.getByTestId('studio-game-dialogue')).toHaveAttribute('data-editing', 'true');
  await expect(ui.getByTestId('studio-game-dialogue-text')).toHaveText('这里是对话文本示例');
  await expect(ui.getByTestId('studio-game-dialogue-speaker')).toHaveText('角色名');
  for (const orientation of ['横屏', '竖屏']) {
    await ui.getByRole('group', { name: '游戏画幅' }).getByRole('button', { name: orientation }).click();
    await expectRendering(ui.locator('.studio-ui-stage'), defaults);
  }
  await capture(page, info, 'defaults');

  const longText = '首句可读\n' + '这是一段需要在有限对话区域中完整阅读的真实剧情。\n'.repeat(90)
    + '没有空格的连续文本'.repeat(30) + '\n末句也应可读终';
  await createDialogue(page, [{ speaker: '长篇旁白', text: longText }]);
  ui = await gameSettings(page);
  // Bottom alignment must not hide the beginning of overflowing content.
  await ui.getByRole('group', { name: '对话文字纵向对齐' }).getByRole('button', { name: '底', exact: true }).click();
  await ui.getByRole('button', { name: '保存', exact: true }).click();
  const preview = await openPreview(page);
  for (const orientation of ['横屏', '竖屏']) {
    await preview.getByRole('group', { name: '预览方向' }).getByRole('button', { name: orientation }).click();
    const scene = preview.locator('.studio-local-game-scene');
    await expectRendering(scene, { ...defaults, verticalAlign: 'bottom' });
    await expect(scene.getByTestId('studio-game-dialogue-text')).toHaveJSProperty('textContent', longText);
    await expect(scene.getByTestId('studio-game-dialogue-speaker')).toHaveText('长篇旁白');
    await expect(scene.getByTestId('studio-game-dialogue')).not.toHaveAttribute('data-editing', 'true');
    await expectLongTextReadable(scene.getByTestId('studio-game-dialogue-region'));
    const layout = await preview.evaluate(dialog => {
      const bounds = (selector: string) => dialog.querySelector(selector)!.getBoundingClientRect();
      const nav = bounds('.studio-preview-module-nav'), stage = bounds('.studio-local-preview-stage');
      const chapter = bounds('.studio-local-preview-chapter'), title = bounds('.studio-local-preview-stage h2');
      const scene = bounds('.studio-local-game-scene'), choices = bounds('.studio-local-preview-choices');
      const footer = bounds('.studio-local-preview-foot');
      return { stageTop: stage.top, navBottom: nav.bottom, titleTop: title.top, chapterBottom: chapter.bottom,
        sceneTop: scene.top, titleBottom: title.bottom, choicesTop: choices.top, sceneBottom: scene.bottom,
        footerTop: footer.top, stageBottom: stage.bottom, sceneWidth: scene.width, sceneHeight: scene.height };
    });
    expect(layout.stageTop).toBeGreaterThanOrEqual(layout.navBottom);
    expect(layout.titleTop).toBeGreaterThanOrEqual(layout.chapterBottom);
    expect(layout.sceneTop).toBeGreaterThanOrEqual(layout.titleBottom);
    expect(layout.choicesTop).toBeGreaterThanOrEqual(layout.sceneBottom);
    expect(layout.footerTop).toBeGreaterThanOrEqual(layout.stageBottom);
    expect(layout.sceneWidth / layout.sceneHeight).toBeCloseTo(orientation === '竖屏' ? 9 / 16 : 16 / 9, 2);
  }
  await capture(page, info, 'long-runtime');
});

test('dialogue edits survive save, reload and JSON round-trip and style real runtime lines', async ({ page }, info) => {
  await page.goto(editorUrl);
  const lines = [
    { speaker: '林舟', text: '雨落在窗上。\n引号 " 与 <b>原样文字</b> 都属于台词。' },
    { speaker: '阿遥', text: '第二句来自节点记录，而不是编辑器示例。' },
  ];
  await createDialogue(page, lines);
  let ui = await gameSettings(page);
  const edited = {
    fontSize: 23, bold: true, fill: '#123456', opacity: 63, foreground: '#fedcba',
    x: 8, y: 10, width: 82, height: 80, horizontalAlign: 'right', verticalAlign: 'bottom',
  };
  for (const [name, value] of Object.entries({
    对话文字字号: edited.fontSize, 对话框不透明度: edited.opacity,
    '对话文本区域 X': edited.x, '对话文本区域 Y': edited.y,
    对话文本区域宽度: edited.width, 对话文本区域高度: edited.height,
  })) await ui.getByRole('spinbutton', { name, exact: true }).fill(String(value));
  await ui.getByRole('checkbox', { name: '对话文字加粗' }).check();
  await ui.getByLabel('对话框底色', { exact: true }).fill(edited.fill);
  await ui.getByLabel('对话文字颜色', { exact: true }).fill(edited.foreground);
  await ui.getByRole('group', { name: '对话文字横向对齐' }).getByRole('button', { name: '右', exact: true }).click();
  await ui.getByRole('group', { name: '对话文字纵向对齐' }).getByRole('button', { name: '底', exact: true }).click();
  await expectControls(ui, edited);
  await expectRendering(ui.locator('.studio-ui-stage'), edited);
  await ui.getByRole('button', { name: '保存', exact: true }).click();
  const saved = await exportDraft(page);
  expect(saved.version).toBe(1);
  expect(saved.document.uiDesign.gameDialogue).toEqual(edited);

  await page.reload();
  ui = await gameSettings(page);
  await expectControls(ui, edited);
  await ui.getByRole('button', { name: '恢复对话框默认' }).click();
  await ui.getByRole('button', { name: '保存', exact: true }).click();
  expect((await exportDraft(page)).document.uiDesign.gameDialogue).toEqual(defaults);
  await importDraft(page, saved);
  ui = await gameSettings(page);
  await expectControls(ui, edited);
  // Import intentionally drops canvas edge style; compare every other document field unchanged.
  const expectedRoundTrip = structuredClone(saved.document);
  for (const chapter of expectedRoundTrip.chapters) {
    for (const edge of chapter.edges) {
      expect(edge.style).toEqual({ stroke: '#777683', strokeWidth: 1.8 });
      delete edge.style;
    }
  }
  expect((await exportDraft(page)).document).toEqual(expectedRoundTrip);

  const preview = await openPreview(page);
  const scene = preview.locator('.studio-local-game-scene');
  await expectRendering(scene, edited);
  await expect(scene.getByTestId('studio-game-dialogue-speaker')).toHaveText(lines[0].speaker);
  await expect(scene.getByTestId('studio-game-dialogue-text')).toHaveJSProperty('textContent', lines[0].text);
  await expect(scene.getByTestId('studio-game-dialogue-text').locator('b')).toHaveCount(0);
  await preview.getByRole('button', { name: '下一句 →', exact: true }).click();
  await expectRendering(scene, edited);
  await expect(scene.getByTestId('studio-game-dialogue-speaker')).toHaveText(lines[1].speaker);
  await expect(scene.getByTestId('studio-game-dialogue-text')).toHaveText(lines[1].text);
  await capture(page, info, 'saved-runtime');
});

test('unsaved edits survive module switches while discard, undo and redo preserve saved dialogue design', async ({ page }) => {
  await page.goto(editorUrl);
  let ui = await gameSettings(page);
  await ui.getByRole('spinbutton', { name: '对话文字字号' }).fill('29');
  await ui.getByLabel('对话文字颜色', { exact: true }).fill('#abcdef');
  await tree(page);
  ui = await gameSettings(page);
  await expectControls(ui, { ...defaults, fontSize: 29, foreground: '#abcdef' });
  expect((await exportDraft(page)).document.uiDesign.gameDialogue).toEqual(defaults);
  await ui.getByRole('button', { name: '丢弃改动' }).click();
  await expectControls(ui, defaults);

  const first = { ...defaults, fontSize: 21 };
  const second = { ...defaults, fontSize: 30, bold: true };
  await ui.getByRole('spinbutton', { name: '对话文字字号' }).fill('21');
  await ui.getByRole('button', { name: '保存', exact: true }).click();
  await ui.getByRole('spinbutton', { name: '对话文字字号' }).fill('30');
  await ui.getByRole('checkbox', { name: '对话文字加粗' }).check();
  await ui.getByRole('button', { name: '保存', exact: true }).click();
  await tree(page);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  expect((await exportDraft(page)).document.uiDesign.gameDialogue).toEqual(first);
  ui = await gameSettings(page);
  await expectControls(ui, first);
  await tree(page);
  await page.getByRole('button', { name: '重做', exact: true }).click();
  expect((await exportDraft(page)).document.uiDesign.gameDialogue).toEqual(second);
  ui = await gameSettings(page);
  await expectControls(ui, second);

  await ui.getByRole('button', { name: '恢复对话框默认' }).click();
  await expectControls(ui, defaults);
  expect((await exportDraft(page)).document.uiDesign.gameDialogue).toEqual(second);
  await ui.getByRole('button', { name: '丢弃改动' }).click();
  await expectControls(ui, second);
  await page.reload();
  await expectControls(await gameSettings(page), second);
});

test('v1.4 and malformed designs normalize safely, constrain regions and never fetch imported external fields', async ({ page }, info) => {
  const externalRequests: string[] = [], pageErrors: string[] = [];
  await page.route('https://dialogue-external.invalid/**', async route => {
    externalRequests.push(route.request().url());
    await route.abort();
  });
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(editorUrl);
  const legacy = await exportDraft(page);
  delete legacy.document.uiDesign.gameDialogue;
  delete legacy.document.uiDesign.openingMedia;
  legacy.document.uiDesign.startTitle = '保留旧版本标题';
  legacy.document.uiDesign.startBackground = '#203040';
  await importDraft(page, legacy);
  await expectControls(await gameSettings(page), defaults);
  let exported = await exportDraft(page);
  expect(exported.document.uiDesign.gameDialogue).toEqual(defaults);
  expect(exported.document.uiDesign.startTitle).toBe('保留旧版本标题');
  expect(exported.document.uiDesign.startBackground).toBe('#203040');
  expect(exported.document.uiDesign.startLayout).toBe('start-load');

  for (const malformed of [null, [], false, 'old-unsupported-value']) {
    const candidate = structuredClone(legacy);
    candidate.document.uiDesign.gameDialogue = malformed;
    await importDraft(page, candidate);
    expect((await exportDraft(page)).document.uiDesign.gameDialogue).toEqual(defaults);
  }

  const unsafe = structuredClone(legacy);
  unsafe.document.uiDesign.gameDialogue = {
    fontSize: '72', bold: 'true', fill: 'url(https://dialogue-external.invalid/fill.png)',
    opacity: '__non_finite__', foreground: '#fff', x: 98, y: 99, width: 1000, height: -50,
    horizontalAlign: 'justify', verticalAlign: 'space-between',
    backgroundImage: 'https://dialogue-external.invalid/background.png',
    videoUrl: 'https://dialogue-external.invalid/video.mp4',
    style: { backgroundImage: 'url(https://dialogue-external.invalid/style.png)' },
  };
  // JSON permits this exponent; JSON.parse produces a non-finite number that must fall back.
  const unsafeJson = JSON.stringify(unsafe).replace('"__non_finite__"', '1e309');
  await importDraft(page, unsafe, unsafeJson);
  let ui = await gameSettings(page);
  const constrained = { ...defaults, x: 98, y: 99, width: 2, height: 1 };
  await expectControls(ui, constrained);
  await expectRendering(ui.locator('.studio-ui-stage'), constrained);
  exported = await exportDraft(page);
  expect(exported.document.uiDesign.gameDialogue).toEqual(constrained);
  expect(JSON.stringify(exported.document.uiDesign)).not.toContain('dialogue-external.invalid');

  const oversized = structuredClone(legacy);
  oversized.document.uiDesign.gameDialogue = {
    fontSize: 999, bold: true, fill: '#ABCDEF', opacity: 200, foreground: '#123ABC',
    x: -5, y: -10, width: 999, height: 999, horizontalAlign: 'center', verticalAlign: 'middle',
  };
  const bounded = {
    fontSize: 72, bold: true, fill: '#abcdef', opacity: 100, foreground: '#123abc',
    x: 0, y: 0, width: 100, height: 100, horizontalAlign: 'center', verticalAlign: 'middle',
  };
  await importDraft(page, oversized);
  await page.reload();
  ui = await gameSettings(page);
  await expectControls(ui, bounded);
  await expectRendering(ui.locator('.studio-ui-stage'), bounded);
  exported = await exportDraft(page);
  expect(exported.document.uiDesign.gameDialogue).toEqual(bounded);

  await page.getByTestId('studio-draft-file').setInputFiles({
    name: 'broken-dialogue.json', mimeType: 'application/json', buffer: Buffer.from('{"version":1,'),
  });
  await expect(page.getByText('导入失败：文件不是有效的 LINE 本地草稿结构。', { exact: true })).toBeVisible();
  await expect(page.getByRole('dialog', { name: '导入本地草稿' })).toHaveCount(0);
  expect((await exportDraft(page)).document).toEqual(exported.document);
  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
  await capture(page, info, 'normalized');
});
