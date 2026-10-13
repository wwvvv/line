import { useState } from 'react';
import type { ChapterModel, VariableModel } from './model';
import type { PlayState } from './runtime';
import {
  readLocalGameSaves, restoreLocalGameSave, SAVE_PAGE_COUNT, SAVE_SLOTS_PER_PAGE,
  writeLocalGameSave,
} from './gameSaves';
import type { LocalGameSave } from './gameSaves';

export type SaveLoadMode = 'read' | 'save';

export function SaveLoadPanel({ mode, onModeChange, state, dialogueIndex, chapters, variables, onClose, onLoaded }: {
  mode: SaveLoadMode;
  onModeChange: (mode: SaveLoadMode) => void;
  state: PlayState;
  dialogueIndex: number;
  chapters: ChapterModel[];
  variables: VariableModel[];
  onClose: () => void;
  onLoaded: (state: PlayState, dialogueIndex: number) => void;
}) {
  const [slots, setSlots] = useState(readLocalGameSaves);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [overwriting, setOverwriting] = useState(false);
  const [status, setStatus] = useState('');
  const selectedSave = selected !== null ? slots[selected] : null;
  const selectedChapter = chapters.find(chapter => chapter.id === selectedSave?.chapterId);
  const selectedNode = selectedChapter?.nodes.find(node => node.id === selectedSave?.nodeId);

  function chooseMode(next: SaveLoadMode) {
    onModeChange(next);
    setSelected(null);
    setOverwriting(false);
    setStatus('');
  }
  function changePage(next: number) {
    if (next < 0 || next >= SAVE_PAGE_COUNT) return;
    setPage(next);
    setSelected(null);
    setOverwriting(false);
    setStatus('');
  }
  function formatTime(saved: LocalGameSave): string {
    return new Date(saved.savedAt).toLocaleString('zh-CN', {
      year:'numeric', month:'2-digit', day:'2-digit',
      hour:'2-digit', minute:'2-digit', hour12:false,
    });
  }
  function apply(confirmedOverwrite = false) {
    if (selected === null) return;
    if (mode === 'read') {
      const result = restoreLocalGameSave(selectedSave, chapters, variables);
      if (!result.ok || !result.state) { setStatus(result.message); return; }
      onLoaded(result.state, result.dialogueIndex);
      return;
    }
    if (selectedSave && !confirmedOverwrite) {
      setOverwriting(true);
      return;
    }
    const result = writeLocalGameSave(selected, state, dialogueIndex, chapters, variables);
    setSlots(result.slots);
    setOverwriting(false);
    setStatus(result.message);
  }

  return <section className="studio-save-load-panel" data-testid="studio-save-load">
    <div className="studio-save-mode-switch" role="tablist" aria-label="读存档操作">
      <button type="button" role="tab" aria-selected={mode === 'read'} className={mode === 'read' ? 'active' : ''}
        onClick={() => chooseMode('read')}>读档</button>
      <button type="button" role="tab" aria-selected={mode === 'save'} className={mode === 'save' ? 'active' : ''}
        onClick={() => chooseMode('save')}>存档</button>
    </div>
    <div className="studio-save-content">
      <section className="studio-save-preview" aria-label="存档预览区域">
        <button type="button" onClick={onClose}>返回</button>
        {selectedSave ? <div className="studio-save-selected">
          <strong>{selectedChapter?.title || '已失效的章节'}</strong>
          <span>{selectedNode?.data.title || '剧情节点已失效'}</span>
          <small>{formatTime(selectedSave)} 存档</small>
        </div> : <span className="studio-save-blank">空档位</span>}
      </section>
      <section className="studio-save-list" aria-label={mode === 'read' ? '读档存档位' : '存档存档位'}>
        <h3>{mode === 'read' ? '读档' : '存档'}</h3>
        <div className="studio-save-slot-grid">
          {Array.from({length:SAVE_SLOTS_PER_PAGE}, (_unused, offset) => {
            const index = page * SAVE_SLOTS_PER_PAGE + offset;
            const record = slots[index];
            const chapter = chapters.find(item => item.id === record?.chapterId);
            const canSelect = mode === 'save' || Boolean(record);
            return <button type="button" key={index}
              aria-label={'存档位 ' + (index + 1) + (record ? ' 已保存' : ' 空')}
              aria-pressed={selected === index}
              disabled={!canSelect}
              className={'studio-save-slot ' + (selected === index ? 'selected' : '')}
              onClick={() => {setSelected(index);setOverwriting(false);setStatus('');}}>
              {record ? <>
                <strong>{chapter?.title || '已失效的章节'}</strong>
                <small>{formatTime(record)} 存档</small>
              </> : <><strong>空档位</strong>{mode === 'save' && <small>可创建新存档</small>}</>}
            </button>;
          })}
        </div>
        <div className="studio-save-pagination">
          <button type="button" aria-label="上一页" onClick={() => changePage(page-1)} disabled={page===0}>‹</button>
          <span>第 {page+1} / {SAVE_PAGE_COUNT} 页</span>
          <button type="button" aria-label="下一页" onClick={() => changePage(page+1)} disabled={page===SAVE_PAGE_COUNT-1}>›</button>
        </div>
        <div className="studio-save-actions">
          <button type="button" onClick={onClose}>取消</button>
          <button type="button" disabled={selected === null || (mode === 'read' && !selectedSave)}
            onClick={() => apply()}>确认</button>
        </div>
        <p className="studio-save-local-note">仅保存在此浏览器中；原站存档与云端同步未接入。</p>
        {status && <div className="studio-save-status" role="status">{status}</div>}
      </section>
    </div>
    {overwriting && <div className="studio-save-confirm-backdrop">
      <div className="studio-save-confirm" role="alertdialog" aria-modal="true" aria-label="覆盖现有存档？">
        <strong>覆盖现有存档？</strong>
        <p>第 {selected !== null ? selected+1 : ''} 个位置已有本地存档。覆盖后无法恢复原内容。</p>
        <div>
          <button onClick={() => setOverwriting(false)}>取消覆盖</button>
          <button onClick={() => apply(true)}>确认覆盖</button>
        </div>
      </div>
    </div>}
  </section>;
}
