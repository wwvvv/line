import { defaultGameDialogueDesign, GAME_DIALOGUE_FONT_LIMIT, normalizeGameDialogueDesign } from './gameDialogueModel';
import type { GameDialogueDesign } from './gameDialogueModel';

export function GameDialogueControls({ design, onChange }: {
  design: GameDialogueDesign;
  onChange: (design: GameDialogueDesign) => void;
}) {
  const value = normalizeGameDialogueDesign(design);
  function update(patch: Partial<GameDialogueDesign>) {
    onChange(normalizeGameDialogueDesign({ ...value, ...patch }));
  }

  return <div data-testid="studio-game-dialogue-controls">
    <section className="studio-ui-prop-card">
      <div className="studio-field-heading">
        <strong>游戏对话框</strong>
        <button type="button" aria-label="恢复对话框默认" onClick={() => onChange(defaultGameDialogueDesign())}>恢复默认</button>
      </div>
      <label className="studio-field"><span>字号 (px)</span>
        <input type="number" aria-label="对话文字字号" min={GAME_DIALOGUE_FONT_LIMIT.min} max={GAME_DIALOGUE_FONT_LIMIT.max}
          value={value.fontSize} onChange={event => update({ fontSize: event.currentTarget.valueAsNumber })}/></label>
      <label className="studio-checkbox">
        <input type="checkbox" aria-label="对话文字加粗" checked={value.bold} onChange={event => update({ bold: event.currentTarget.checked })}/>加粗
      </label>
      <label className="studio-field"><span>底色</span>
        <input type="color" aria-label="对话框底色" value={value.fill} onChange={event => update({ fill: event.currentTarget.value })}/></label>
      <label className="studio-field"><span>不透明度 (%)</span>
        <input type="number" aria-label="对话框不透明度" min={0} max={100} value={value.opacity}
          onChange={event => update({ opacity: event.currentTarget.valueAsNumber })}/></label>
      <label className="studio-field"><span>文字色</span>
        <input type="color" aria-label="对话文字颜色" value={value.foreground}
          onChange={event => update({ foreground: event.currentTarget.value })}/></label>
    </section>
    <section className="studio-ui-prop-card">
      <div className="studio-field-heading"><strong>文本区域 (%)</strong></div>
      <div className="studio-ui-number-grid">
        <label>X<input type="number" aria-label="对话文本区域 X" min={0} max={99} value={value.x}
          onChange={event => update({ x: event.currentTarget.valueAsNumber })}/></label>
        <label>Y<input type="number" aria-label="对话文本区域 Y" min={0} max={99} value={value.y}
          onChange={event => update({ y: event.currentTarget.valueAsNumber })}/></label>
      </div>
      <div className="studio-ui-number-grid">
        <label>宽度<input type="number" aria-label="对话文本区域宽度" min={1} max={100 - value.x} value={value.width}
          onChange={event => update({ width: event.currentTarget.valueAsNumber })}/></label>
        <label>高度<input type="number" aria-label="对话文本区域高度" min={1} max={100 - value.y} value={value.height}
          onChange={event => update({ height: event.currentTarget.valueAsNumber })}/></label>
      </div>
      <div className="studio-ui-align" role="group" aria-label="对话文字横向对齐"><span>横向对齐</span>
        {([['left','左'],['center','居中'],['right','右']] as const).map(([align,label]) =>
          <button type="button" key={align} aria-pressed={value.horizontalAlign === align}
            className={value.horizontalAlign === align ? 'active' : ''} onClick={() => update({ horizontalAlign: align })}>{label}</button>)}
      </div>
      <div className="studio-ui-align" role="group" aria-label="对话文字纵向对齐"><span>纵向对齐</span>
        {([['top','顶'],['middle','居中'],['bottom','底']] as const).map(([align,label]) =>
          <button type="button" key={align} aria-pressed={value.verticalAlign === align}
            className={value.verticalAlign === align ? 'active' : ''} onClick={() => update({ verticalAlign: align })}>{label}</button>)}
      </div>
    </section>
    <section className="studio-ui-prop-card">
      <strong>对话框底图</strong>
      <p className="studio-note">对话框底图上传尚未接入。</p>
    </section>
  </div>;
}
