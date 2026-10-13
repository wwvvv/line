import { normalizeGameDialogueDesign } from './gameDialogueModel';
import type { GameDialogueDesign } from './gameDialogueModel';
import './gameDialogue.css';

export function GameDialogue({ design, text, speaker = '', editing = false }: {
  design: GameDialogueDesign;
  text: string;
  speaker?: string;
  editing?: boolean;
}) {
  const visual = normalizeGameDialogueDesign(design);
  return <section className="studio-game-dialogue" data-testid="studio-game-dialogue"
    data-editing={editing ? 'true' : undefined} aria-label="游戏对话框"
    style={{ color: visual.foreground, fontSize: visual.fontSize, fontWeight: visual.bold ? 700 : 400 }}>
    <span className="studio-game-dialogue-background" data-testid="studio-game-dialogue-background" aria-hidden="true"
      style={{ backgroundColor: visual.fill, opacity: visual.opacity / 100 }}/>
    {speaker ? <span className="studio-game-dialogue-speaker" data-testid="studio-game-dialogue-speaker"
      style={{ left: visual.x + '%', width: visual.width + '%' }}>{speaker}</span> : null}
    <div className="studio-game-dialogue-region" data-testid="studio-game-dialogue-region"
      role="region" aria-label="游戏对话文字" tabIndex={0}
      style={{ left: visual.x + '%', top: visual.y + '%', width: visual.width + '%', height: visual.height + '%',
        textAlign: visual.horizontalAlign }}>
      <div className="studio-game-dialogue-layout"
        style={{ justifyContent: visual.verticalAlign === 'middle' ? 'center' : visual.verticalAlign === 'bottom' ? 'flex-end' : 'flex-start' }}>
        <div className="studio-game-dialogue-text" data-testid="studio-game-dialogue-text">{text}</div>
      </div>
    </div>
  </section>;
}
