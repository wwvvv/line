import type { ScreenButtonKey, ScreenDesign, ScreenMode } from './screenDesignModel';
import './screenDesign.css';

export function ScreenPreview({ kind, design, onButton, selected, previewState }: {
  kind: ScreenMode;
  design: ScreenDesign;
  onButton: (key: ScreenButtonKey) => void;
  selected?: ScreenButtonKey | null;
  previewState?: '默认' | '悬停' | '点击';
}) {
  const start = kind === 'start';
  const order: ScreenButtonKey[] = start ? ['start'] : ['load','save','restart','back'];
  return <div className={'studio-book-screen studio-book-' + kind}
    data-testid={start ? 'studio-book-start' : 'studio-book-menu'}
    style={{backgroundColor:start ? design.startBackground : design.menuBackground}}>
    <strong className="studio-book-title"
      style={{fontSize:start ? design.startTitleFontSize : design.menuTitleFontSize}}>
      {start ? design.startTitle : design.menuTitle}
    </strong>
    <div className="studio-book-buttons">
      {order.map(key => {
        const button = design.buttons[key];
        const lit = selected === key && previewState !== undefined && previewState !== '默认';
        return <button key={key} type="button" data-testid={'studio-book-button-' + key}
          className={'studio-book-button ' + (selected === key ? 'selected' : '')}
          style={{
            width:button.width + '%', height:button.height + '%',
            backgroundColor:button.fill, color:button.foreground, fontSize:button.fontSize,
            fontWeight:button.bold ? 700 : 400,
            boxShadow:button.shadow ? start ?
              '0 0 24px #ffc32657,0 8px 20px #ffbf273f' : '0 2px 12px #0008' : 'none',
            filter:lit ? (previewState === '悬停' ? 'brightness(.9)' : 'brightness(.76)') : undefined,
          }}
          onClick={() => onButton(key)}>{button.label}</button>;
      })}
    </div>
  </div>;
}
