import { useState } from 'react';
import { Icon } from './Icon';
import { CreateProjectDialog } from './CreateProjectDialog';

export function Projects({ login, demoSignedIn = false, notify = () => {} }: { login: () => void; demoSignedIn?: boolean; notify?: (message: string) => void }) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('最近更新');
  const [createOpen, setCreateOpen] = useState(false);
  const newProject = () => demoSignedIn ? setCreateOpen(true) : login();
  return <><main className="projects-page">
    <div className="projects-actions"><input className="projects-search" placeholder="搜索项目名称…" aria-label="搜索项目名称" value={search} onChange={event => setSearch(event.target.value)} /><select className="project-sort" aria-label="排序" value={sort} onChange={event => setSort(event.target.value)}>{['最近更新', '最早更新', '名称 A→Z', '名称 Z→A'].map(option => <option key={option}>{option}</option>)}</select></div>
    <section className="projects-empty"><Icon name="folder" size={48} /><h2>还没有项目</h2><p>新建一个项目，开始你的第一段创作</p><div className="projects-empty-actions"><button className="pill-primary" onClick={newProject}>新建项目</button></div></section>
  </main>
  {demoSignedIn && <CreateProjectDialog open={createOpen} onOpenChange={setCreateOpen} onPreviewSubmit={() => { notify('打开本地虚拟项目画布，不调用线上创建接口。'); location.assign('/?session=local-demo&tab=canvas'); }} />}
  </>;
}

export function Assets({ login }: { login: () => void }) {
  const [tab, setTab] = useState('全部');
  const [search, setSearch] = useState('');
  const categories = [['全部', 'inbox'], ['文件夹', 'folder'], ['图片', 'image'], ['视频', 'film'], ['音频', 'music'], ['文本', 'square-pen']];
  return <main className="drive-page"><section className="drive-panel"><div className="drive-explorer">
    <div className="drive-toolbar">
      <div className="drive-tabs" aria-label="素材类型">{categories.map(([name, icon]) => <button className={`drive-tab ${tab === name ? 'active' : ''}`} aria-pressed={tab === name} key={name} onClick={() => setTab(name)}><Icon name={icon} size={14} />{name}</button>)}</div>
      <label className="drive-search"><Icon name="search" size={14} /><input aria-label="搜索素材" placeholder="搜索素材或文件夹名称..." value={search} onChange={event => setSearch(event.target.value)} /></label>
      <div className="drive-actions"><button className="drive-button" onClick={login}><Icon name="plus" size={14} />新建文件夹</button><button className="drive-button primary" onClick={login}><Icon name="upload" size={14} />上传</button></div>
    </div>
    <div className="drive-breadcrumb-row"><nav aria-label="breadcrumb"><span>当前位置：</span><button onClick={() => { setTab('全部'); setSearch(''); }}><Icon name="home" size={14} />根目录</button></nav><span className="drive-item-count">当前视图已筛选出 0 项内容</span></div>
    <div className="asset-placeholder-wrap"><div className="asset-placeholder"><Icon name="image" size={18} /><h1>这里还没有素材</h1><p>上传素材或新建文件夹开始整理</p><button className="drive-button primary" onClick={login}><Icon name="upload" size={14} />上传本地分镜</button></div></div>
  </div></section></main>;
}
