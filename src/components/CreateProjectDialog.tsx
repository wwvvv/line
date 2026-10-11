import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Icon } from './Icon';

type ProjectMode = 'visual' | 'quiz';
type ProjectAspect = 'landscape' | 'portrait';
export interface NewProjectDraft { name: string; mode: ProjectMode; aspect: ProjectAspect; }

/** Signed-in UI captured 2026-10-11. A local form preview, never a real create request. */
export function CreateProjectDialog({ open, onOpenChange, onPreviewSubmit }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPreviewSubmit: (draft: NewProjectDraft) => void;
}) {
  const [name, setName] = useState('');
  const [mode, setMode] = useState<ProjectMode>('visual');
  const [aspect, setAspect] = useState<ProjectAspect>('portrait');
  useEffect(() => {
    if (!open) { setName(''); setMode('visual'); setAspect('portrait'); }
  }, [open]);
  return <Dialog.Root open={open} onOpenChange={onOpenChange}><Dialog.Portal>
    <Dialog.Overlay className="modal-overlay" />
    <Dialog.Content className="modal-panel create-project-panel" aria-describedby={undefined}>
      <header className="modal-header">
        <Dialog.Title>在个人空间新建项目</Dialog.Title>
        <Dialog.Close className="modal-close" aria-label="关闭"><Icon name="x" size={14} /></Dialog.Close>
      </header>
      <form onSubmit={event => {
        event.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) return;
        onPreviewSubmit({ name: trimmed, mode, aspect });
        onOpenChange(false);
      }}>
        <div className="create-project-content">
          <div className="create-project-field">
            <label className="create-project-label" htmlFor="local-project-name">项目名称</label>
            <input id="local-project-name" className="create-project-name" placeholder="给项目起个名字" value={name} onChange={event => setName(event.target.value)} />
          </div>
          <div className="create-project-field">
            <p className="create-project-label" id="project-mode-label">玩法</p>
            <div className="project-mode-options" role="radiogroup" aria-labelledby="project-mode-label">
              <button type="button" role="radio" aria-checked={mode === 'visual'} className={mode === 'visual' ? 'selected' : ''} onClick={() => setMode('visual')}>
                <Icon name="magic-pencil" size={14} /><span>视觉小说</span>{mode === 'visual' && <Icon name="check" size={14} />}
              </button>
              <button type="button" role="radio" aria-checked={mode === 'quiz'} className={mode === 'quiz' ? 'selected' : ''} onClick={() => setMode('quiz')}>
                <Icon name="magic-pencil" size={14} /><span>测测-答题</span>{mode === 'quiz' && <Icon name="check" size={14} />}
              </button>
            </div>
          </div>
          <div className="create-project-field">
            <p className="create-project-label" id="project-aspect-label">画幅方向</p>
            <div className="project-aspect-options" role="radiogroup" aria-labelledby="project-aspect-label">
              <button type="button" role="radio" aria-checked={aspect === 'landscape'} className={aspect === 'landscape' ? 'selected' : ''} onClick={() => setAspect('landscape')}>
                <span className="project-aspect-title"><span className="project-aspect-icon landscape" aria-hidden="true" />横版{aspect === 'landscape' && <Icon name="check" size={14} />}</span>
                <span className="project-aspect-description">16:9，适合网页 / 横屏播放</span>
              </button>
              <button type="button" role="radio" aria-checked={aspect === 'portrait'} className={aspect === 'portrait' ? 'selected' : ''} onClick={() => setAspect('portrait')}>
                <span className="project-aspect-title"><span className="project-aspect-icon portrait" aria-hidden="true" />竖版{aspect === 'portrait' && <Icon name="check" size={14} />}</span>
                <span className="project-aspect-description">9:16，适合手机竖屏播放</span>
              </button>
            </div>
          </div>
        </div>
        <footer className="create-project-footer">
          <Dialog.Close type="button" className="create-project-cancel">取消</Dialog.Close>
          <button className="create-project-submit" type="submit" disabled={!name.trim()}>创建</button>
        </footer>
      </form>
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}
