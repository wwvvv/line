import { useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import type { Edge } from '@xyflow/react';
import { Icon } from '../components/Icon';
import { normalizeEndingDesign } from './endingModel';
import { SaveLoadPanel } from './SaveLoadPanel';
import { ScreenPreview } from './ScreenPreview';
import { OpeningScreen } from './OpeningScreen';
import { GameDialogue } from './GameDialogue';
import type { ScreenDesign, ScreenButtonKey } from './screenDesignModel';
import type { SaveLoadMode } from './SaveLoadPanel';
import './previewShell.css';
import { beginPreview, currentPreviewNode, edgesForState, followEdge, followTarget, applyOperations, advanceChapter, chapterExitDestination } from './runtime';
import type { PlayState } from './runtime';
import type { ChapterModel, StudioNode, VariableModel } from './model';

interface Props {
  chapters: ChapterModel[];
  variables: VariableModel[];
  screenDesign: ScreenDesign;
  onClose: () => void;
}

export function LocalStoryPreview({ chapters, variables, screenDesign, onClose }: Props) {
  const [state, setState] = useState<PlayState>(() => beginPreview(chapters, variables));
  const [history, setHistory] = useState<PlayState[]>([]);
  const [dialogueIndex, setDialogueIndex] = useState(0);
  const [previewTab, setPreviewTab] = useState<'opening' | 'start' | 'game' | 'menu' | 'saves'>('game');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(screenDesign.orientation);
  const [saveMode, setSaveMode] = useState<SaveLoadMode>('read');
  function showSaves(mode: SaveLoadMode = 'read') { setSaveMode(mode); setPreviewTab('saves'); }
  function onScreenButton(key: ScreenButtonKey) {
    switch (key) {
      case 'start': startOver(); setPreviewTab('game'); break;
      case 'startLoad':
      case 'load': showSaves('read'); break;
      case 'save': showSaves('save'); break;
      case 'restart': startOver(); setPreviewTab('game'); break;
      case 'back': setPreviewTab('game'); break;
    }
  }
  function loaded(next: PlayState, dialogue: number) {
    setState(next); setHistory([]); setDialogueIndex(dialogue); setPreviewTab('game');
  }
  const chapter = chapters.find(ch => ch.id === state.chapterId);
  const current = currentPreviewNode(chapter, state);
  const ending = current?.data.kind === 'ending' ? normalizeEndingDesign(current.data.endingDesign) : null;
  const exitDestination = current?.data.kind === 'exit' ? chapterExitDestination(state, chapters) : undefined;
  const lines = current?.data.dialogues.filter(line => line.text.trim()) ?? [];
  const reading = current?.data.kind === 'base' && dialogueIndex < Math.max(0, lines.length - 1);
  const options = useMemo(() => chapter && current ? edgesForState(chapter, current.id, state.values, variables) : [], [chapter, current, state.values, variables]);

  function transition(next: PlayState) {
    if (next === state) return;
    // A failed chapter entry or locked branch is a status update, not a game step.
    if (next.chapterId === state.chapterId && next.nodeId === state.nodeId && next.steps === state.steps) {
      setState(next);
      return;
    }
    setHistory(old => [...old, state].slice(-80));
    setState(next);
    setDialogueIndex(0);
  }
  function takeEdge(edge: Edge) {
    if (!chapter || !current) return;
    const preChoice = applyOperations(state.values, current.data.choiceActions, variables);
    transition(followEdge({ ...state, values: preChoice }, chapter, edge, variables));
  }
  function takeButton(button: NonNullable<StudioNode['data']['functionButtons']>[number]) {
    if (!chapter) return;
    transition(followTarget(state, chapter, button.targetId, button.operations, variables));
  }
  function startOver() { setState(beginPreview(chapters, variables)); setHistory([]); setDialogueIndex(0); }

  return <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="studio-local-preview-overlay" />
      <Dialog.Content className={'studio-local-preview-dialog studio-preview-shell ' + (orientation === 'portrait' ? 'studio-preview-portrait' : 'studio-preview-landscape')} aria-describedby="studio-preview-description">
        <header className="studio-local-preview-head">
          <Dialog.Title>本地剧情预览</Dialog.Title>
          <div className="studio-preview-orient" role="group" aria-label="预览方向">
            <button aria-pressed={orientation === 'portrait'} onClick={() => setOrientation('portrait')}>竖屏</button>
            <button aria-pressed={orientation === 'landscape'} onClick={() => setOrientation('landscape')}>横屏</button>
          </div>
          <div><button onClick={startOver}>重新开始</button><Dialog.Close aria-label="关闭全局预览"><Icon name="x" size={15}/></Dialog.Close></div>
        </header>
        <p id="studio-preview-description" className="studio-local-preview-disclaimer">独立开发的离线剧情模拟器 · 不代表原站真实剧情运行规则</p>
        <nav aria-label="预览模块" className="studio-preview-module-nav">
          {([['opening','片头'],['start','起始页'],['game','游戏界面'],['menu','菜单'],['saves','读/存档']] as const).map(([value,label]) =>
            <button type="button" key={value} aria-current={previewTab === value ? 'page' : undefined}
              onClick={() => { setPreviewTab(value); if(value === 'saves') setSaveMode('read'); }}>{label}</button>)}
        </nav>
        {previewTab === 'opening' && <section className="studio-preview-generic-stage studio-preview-source-stage studio-opening-stage" data-testid="studio-preview-opening">
          <OpeningScreen media={screenDesign.openingMedia} active autoPlay
            onComplete={() => setPreviewTab(currentTab => currentTab === 'opening' ? 'start' : currentTab)}/>
        </section>}
        {previewTab === 'start' && <section className="studio-preview-generic-stage studio-preview-source-stage" data-testid="studio-preview-start">
          <ScreenPreview kind="start" design={screenDesign} onButton={onScreenButton}/>
        </section>}
        {previewTab === 'menu' && <section className="studio-preview-generic-stage studio-preview-source-stage" data-testid="studio-preview-menu">
          <ScreenPreview kind="menu" design={screenDesign} onButton={onScreenButton}/>
        </section>}
        {previewTab === 'saves' && <SaveLoadPanel mode={saveMode} onModeChange={setSaveMode}
          state={state} dialogueIndex={dialogueIndex} chapters={chapters} variables={variables}
          onClose={() => setPreviewTab('game')} onLoaded={loaded}/>}
        {previewTab === 'game' && <section className="studio-local-preview-stage" data-testid="studio-local-player">
          {!current ? <div className="studio-local-preview-placeholder"><Icon name="film" size={20}/><p>{state.message || '没有可播放的节点。'}</p></div> : <>
            <div className="studio-local-preview-chapter">{chapter?.title} · {current.data.kind === 'ending' ? '结局' : '互动剧情'}</div>
            <h2>{current.data.title}</h2>
            {current.data.outline && <p className="studio-local-preview-outline">{current.data.outline}</p>}
            {current.data.kind === 'base' && lines.length > 0 && <div className={'studio-local-game-scene ' + orientation}>
              <GameDialogue design={screenDesign.gameDialogue}
                speaker={lines[Math.min(dialogueIndex, lines.length - 1)]?.speaker || '旁白'}
                text={lines[Math.min(dialogueIndex, lines.length - 1)]?.text || ''}/>
            </div>}
            {current.data.kind === 'video' && <div className="studio-local-preview-video">
              {current.data.videoUrl ? <video controls src={current.data.videoUrl} playsInline onEnded={() => {
                if (!current.data.videoAutoAdvance || options.length !== 1 || !options[0].unlocked) return;
                takeEdge(options[0].edge);
              }}/> : <p>此视频节点未关联本地视频，可以跳过或为它选择素材。</p>}
              <small>原站视频资源和 AI 生成均未接入。</small>
            </div>}
            {current.data.kind === 'function' && current.data.functionButtons.length > 0 && <div className="studio-local-function-actions">
              {current.data.functionButtons.map(button => <button key={button.id} disabled={!button.targetId || !chapter?.nodes.some(n => n.id === button.targetId)} onClick={() => takeButton(button)}>{button.label || '未命名按钮'}</button>)}
            </div>}
            {current.data.kind === 'ending' && ending && <section className="studio-local-ending-preview" data-testid="studio-local-ending-style" style={{backgroundColor:ending.backgroundColor}}>
              <p className="studio-local-preview-ending">本地模拟结局 · 可以重新开始或保存到当前浏览器。</p>
              <div className="studio-local-ending-buttons">
                {(['restart','save'] as const).map(kind => {
                  const config = ending.buttons[kind], style = config.states.default;
                  return <button key={kind} style={{backgroundColor:style.fill,color:style.textColor,
                    width:String(config.width)+'%',minHeight:Math.max(26,config.height*4),fontSize:config.fontSize,
                    fontWeight:config.bold?700:400,boxShadow:style.shadow?'0 1px 8px #0006':'none',
                    border:style.outline?'1px solid #aaa':'1px solid transparent'}}
                    onClick={kind === 'restart' ? startOver : () => showSaves('save')}>{config.label}</button>;
                })}
              </div>
            </section>}
            {current.data.kind === 'exit' && <div className="studio-local-exit-summary" data-testid="studio-local-chapter-exit">
              <strong>章节出口</strong>
              <p>{exitDestination ? '当前章节已结束，目标章节：' + exitDestination.title :
                current.data.exitTargetChapterId ? '目标章节已失效，请回到剧情树重新选择。' : '未配置目标章节，请先在剧情树中设置。'}</p>
            </div>}
            {reading ? <button className="studio-local-preview-next" onClick={() => setDialogueIndex(x => x + 1)}>下一句 →</button> :
              current.data.kind === 'ending' ? null :
              current.data.kind === 'exit' ? <button className="studio-local-preview-next" data-testid="studio-local-advance-chapter"
                disabled={!exitDestination} onClick={() => transition(advanceChapter(state, chapters, variables))}>
                {exitDestination ? '进入 ' + exitDestination.title : '目标章节未设置'}
              </button> :
              <div className="studio-local-preview-choices">
                {options.length ? options.map(({edge,unlocked,target}) => <button key={edge.id} disabled={!unlocked} onClick={() => takeEdge(edge)} data-testid="studio-local-choice" aria-label={unlocked ? '前往 ' + target.data.title : '锁定 ' + target.data.title}>
                  {unlocked ? '→' : '🔒'} {(edge.data?.label as string | undefined) || target.data.title}
                </button>) : current.data.kind !== 'function' || !current.data.functionButtons.length ? <span className="studio-local-preview-end">当前节点没有连接下一节点</span> : null}
              </div>}
          </>}
          {state.message && current && <div role="status" className="studio-preview-status">{state.message}</div>}
        </section>}
        {previewTab === 'game' && <footer className="studio-local-preview-foot">
          <button onClick={() => {
            const prior = history[history.length - 1];
            if (!prior) return;
            setHistory(old => old.slice(0,-1)); setState(prior); setDialogueIndex(0);
          }} disabled={!history.length}>← 回退一步</button>
          <details>
            <summary>变量状态（{variables.length}）</summary>
            <div className="studio-local-vars">{variables.map(v => <div key={v.id}><strong>{v.name}</strong><code>{v.key}</code><span>{state.values[v.key] ?? '未定义'}</span></div>)}</div>
          </details>
          <span>步骤 {state.steps} / 80</span>
        </footer>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
