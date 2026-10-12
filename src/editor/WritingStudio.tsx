import { useState } from 'react';
import { Icon } from '../components/Icon';
import { nextId } from './model';
import type { ChapterModel, CharacterModel, SceneModel, StudioNode, WritingTab } from './model';

export type WritingNotes = { overall: string; world: string; style: string };
type OutlineKey = keyof WritingNotes;

interface Props {
  notes: WritingNotes;
  onNotesChange: (next: WritingNotes) => void;
  characters: CharacterModel[];
  onCharactersChange: (next: CharacterModel[]) => void;
  scenes: SceneModel[];
  onScenesChange: (next: SceneModel[]) => void;
  chapters: ChapterModel[];
  activeChapterId: string | null;
  onSelectChapter: (id: string) => void;
  onCreateNode: () => void;
  onSelectStoryNode: (id: string) => void;
  onUpdateStoryNode: (id: string, patch: { title?: string; outline?: string }) => void;
  notify: (message: string) => void;
}

const outlineTopics: { key: OutlineKey; name: string; subtitle: string; help: string }[] = [
  { key: 'overall', name: '整体大纲', subtitle: '故事主线与结构', help: '在这里写下整个故事的整体大纲：主线脉络、关键转折、结局走向…' },
  { key: 'world', name: '世界观', subtitle: '背景设定与世界规则', help: '描述故事发生的时空背景、社会规则与重要设定…' },
  { key: 'style', name: '文笔需求', subtitle: '语言风格与叙事要求', help: '指定叙事语气、人物说话方式和写作风格…' },
];

export function WritingStudio({ notes, onNotesChange, characters, onCharactersChange, scenes, onScenesChange, chapters, activeChapterId, onSelectChapter, onCreateNode, onSelectStoryNode, onUpdateStoryNode, notify }: Props) {
  const [tab, setTab] = useState<WritingTab>('outline');
  const [topic, setTopic] = useState<OutlineKey>('overall');
  const [characterId, setCharacterId] = useState<string | null>(null);
  const [sceneId, setSceneId] = useState<string | null>(null);
  const [storyNodeId, setStoryNodeId] = useState<string | null>(null);
  const currentTopic = outlineTopics.find(item => item.key === topic) || outlineTopics[0];
  const selectedCharacter = characters.find(item => item.id === characterId);
  const selectedScene = scenes.find(item => item.id === sceneId);
  const currentChapter = chapters.find(item => item.id === activeChapterId) || chapters[0];
  const storyNodes: StudioNode[] = currentChapter?.nodes.filter(item => item.data.kind !== 'chapter') || [];
  const selectedNode = storyNodes.find(item => item.id === storyNodeId);

  function addCharacter() {
    const item = { id: nextId('character'), name: '未命名角色', description: '' };
    onCharactersChange([...characters, item]);
    setCharacterId(item.id);
  }
  function addScene() {
    const item = { id: nextId('scene'), name: '未命名场景', description: '' };
    onScenesChange([...scenes, item]);
    setSceneId(item.id);
  }
  return <section className="studio-writing" data-testid="studio-writing">
    <nav className="studio-writing-tabs" aria-label="写作工作台模块">
      {([['outline', '大纲', 'square-pen'], ['characters', '角色', 'sparkles'], ['scenes', '场景', 'image'], ['nodes', '节点', 'layout-grid']] as const).map(([id, name, icon]) => <button key={id} className={tab === id ? 'active' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><Icon name={icon} size={14}/>{name}</button>)}
    </nav>
    <div className="studio-writing-content">
      <nav className="studio-writing-sidebar" aria-label="写作工作台侧栏">
        {tab === 'outline' && outlineTopics.map(item => <button key={item.key} className={topic === item.key ? 'active' : ''} onClick={() => setTopic(item.key)}>{item.name}</button>)}
        {tab === 'characters' && <><button className="studio-sidebar-create" onClick={addCharacter}>＋ 新增角色</button>{characters.map(item => <button key={item.id} className={characterId === item.id ? 'active' : ''} onClick={() => setCharacterId(item.id)}>{item.name}</button>)}{!characters.length && <small>本剧本还没有角色，可在草稿或 AI 助手创建。</small>}</>}
        {tab === 'scenes' && <><button className="studio-sidebar-create" onClick={addScene}>＋ 新增场景</button><button className="studio-sidebar-create" onClick={() => notify('AI 分析场景未接入本地演示，不消耗积分。')}><Icon name="sparkles" size={13}/>分析场景</button>{scenes.map(item => <button key={item.id} className={sceneId === item.id ? 'active' : ''} onClick={() => setSceneId(item.id)}>{item.name}</button>)}{!scenes.length && <small>本剧本还没有场景，点击「新增场景」建立。</small>}</>}
        {tab === 'nodes' && <><select aria-label="选择写作章节" value={currentChapter?.id || ''} onChange={event => onSelectChapter(event.target.value)}><option value="" disabled>暂无章节</option>{chapters.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select><button className="studio-sidebar-create" disabled={!currentChapter} onClick={onCreateNode}>＋ 新增节点</button>{storyNodes.map(item => <button key={item.id} className={storyNodeId === item.id ? 'active' : ''} onClick={() => { setStoryNodeId(item.id); onSelectStoryNode(item.id); }}><span className="studio-type-mini">{item.data.kind === 'base' ? '基础' : item.data.kind === 'video' ? '视频' : '功能'}</span>{item.data.title}</button>)}{!storyNodes.length && <small>从左侧选择一个节点，或点「新增节点」开始。</small>}</>}
      </nav>
      <main className="studio-writing-main">
        {tab === 'outline' && <div className="studio-writing-paper"><h2>{currentTopic.name}</h2><small>{currentTopic.subtitle}</small><textarea aria-label={currentTopic.name} value={notes[topic]} placeholder={currentTopic.help} onChange={event => onNotesChange({ ...notes, [topic]: event.target.value })} /></div>}
        {tab === 'characters' && (selectedCharacter ? <div className="studio-writing-paper"><h2>角色</h2><label>角色名称<input aria-label="角色名称" value={selectedCharacter.name} onChange={event => onCharactersChange(characters.map(item => item.id === characterId ? { ...item, name: event.target.value } : item))}/></label><label>人物设定<textarea aria-label="人物设定" placeholder="角色性格、外观、背景和人物关系" value={selectedCharacter.description} onChange={event => onCharactersChange(characters.map(item => item.id === characterId ? { ...item, description: event.target.value } : item))}/></label></div> : <p className="studio-writing-empty">从左侧新建或选择一个角色。</p>)}
        {tab === 'scenes' && (selectedScene ? <div className="studio-writing-paper"><h2>场景</h2><label>场景名称<input aria-label="场景名称" value={selectedScene.name} onChange={event => onScenesChange(scenes.map(item => item.id === sceneId ? { ...item, name: event.target.value } : item))}/></label><label>场景描述<textarea aria-label="场景描述" placeholder="描述空间、光线、道具、时间与气氛" value={selectedScene.description} onChange={event => onScenesChange(scenes.map(item => item.id === sceneId ? { ...item, description: event.target.value } : item))}/></label></div> : <p className="studio-writing-empty">在左侧选择一个场景，或点「新增场景」。</p>)}
        {tab === 'nodes' && (selectedNode ? <div className="studio-writing-paper"><h2>{selectedNode.data.title}</h2><label>节点标题<input aria-label="写作节点标题" value={selectedNode.data.title} onChange={event => onUpdateStoryNode(selectedNode.id, { title: event.target.value })}/></label><label>大纲<textarea aria-label="写作节点大纲" value={selectedNode.data.outline} onChange={event => onUpdateStoryNode(selectedNode.id, { outline: event.target.value })}/></label><button className="studio-writing-action" onClick={() => notify('可切回「剧情树」查看并连接此节点。')}>在剧情树中查看</button></div> : <p className="studio-writing-empty">从左侧选择一个节点，或点「新增节点」。</p>)}
      </main>
    </div>
  </section>;
}
