import type { CSSProperties } from 'react';
import { screenButtonAppearance, screenButtonKeys } from './screenDesignModel';
import type { ScreenButtonKey, ScreenButtonState, ScreenDesign, ScreenMode } from './screenDesignModel';
import { BackgroundMedia } from './BackgroundMedia';
import './screenDesign.css';

export function ScreenPreview({ kind, design, onButton, selected, previewState, active = true }: {
  kind: ScreenMode;
  design: ScreenDesign;
  onButton: (key: ScreenButtonKey) => void;
  selected?: ScreenButtonKey | null;
  previewState?: ScreenButtonState;
  active?: boolean;
}) {
  const start = kind === 'start';
  const order = screenButtonKeys(kind, design);
  const title = start ? design.startTitle : design.menuTitle;
  return <div className={'studio-book-screen studio-book-' + kind}
    data-testid={start ? 'studio-book-start' : 'studio-book-menu'}
    data-start-layout={start ? design.startLayout : undefined}
    style={{backgroundColor:start ? design.startBackground : design.menuBackground}}>
    <BackgroundMedia media={start ? design.startMedia : design.menuMedia} active={active}/>
    {title && <strong className="studio-book-title"
      style={{fontSize:start ? design.startTitleFontSize : design.menuTitleFontSize}}>
      {title}
    </strong>}
    <div className="studio-book-buttons">
      {order.map(key => {
        const button = design.buttons[key];
        const appearance = (state: ScreenButtonState) => screenButtonAppearance(button, state);
        const stateStyle = (state: ScreenButtonState) => {
          const visual = appearance(state);
          return {
            ['--screen-' + state + '-fill']: visual.fill,
            ['--screen-' + state + '-foreground']: visual.foreground,
            ['--screen-' + state + '-shadow']: visual.shadow ? start && design.startLayout === 'single' ?
              '0 0 24px #ffc32657,0 8px 20px #ffbf273f' : '0 2px 12px #0008' : 'none',
          };
        };
        return <button key={key} type="button" data-testid={'studio-book-button-' + key}
          className={'studio-book-button ' + (selected === key ? 'selected' : '')}
          data-preview-state={previewState === undefined ? undefined : selected === key ? previewState : 'default'}
          style={{
            ...stateStyle('default'), ...stateStyle('hover'), ...stateStyle('click'),
            width:button.width + '%', height:button.height + '%',
            backgroundColor:'var(--screen-fill)', color:'var(--screen-foreground)',
            boxShadow:'var(--screen-shadow)', fontSize:button.fontSize,
            fontWeight:button.bold ? 700 : 400,
          } as CSSProperties}
          onClick={() => onButton(key)}>{button.label}</button>;
      })}
    </div>
  </div>;
}
