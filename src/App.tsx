import { useCallback, useEffect, useRef, useState } from 'react';
import { Header } from './components/Header';
import { Home } from './components/Home';
import { Assets, Projects } from './components/LibraryPages';
import { Dialogs } from './components/Dialogs';
import { Player } from './components/Player';
import { Editor } from './editor/Editor';
import { Icon } from './components/Icon';
import { works } from './data';
import type { ModalName, Page, Work } from './data';

function currentPage(): Page {
  return location.pathname === '/projects' || location.pathname === '/assets' ? location.pathname : '/';
}
function workFromLocation(): string | null {
  const direct = /^\/work\/([A-Za-z0-9_-]+)\/?$/.exec(location.pathname);
  const id = direct?.[1] || new URLSearchParams(location.search).get('work');
  return works.some(work => work.id === id) ? id : null;
}
function initialTheme(): boolean {
  try { return localStorage.getItem('line.theme') !== 'light'; } catch { return true; }
}
export function App() {
  const [page, setPage] = useState<Page>(currentPage);
  const [dark, setDark] = useState(initialTheme);
  // Explicit local-only visual fixture; never interpret real site cookies or tokens.
  const demoSignedIn = new URLSearchParams(location.search).get('demo') === 'auth';
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState('视觉小说');
  const [modal, setModal] = useState<ModalName>(null);
  const [selectedWork, setSelectedWork] = useState<string | null>(workFromLocation);
  const workTrigger = useRef<HTMLElement | null>(null);
  const [notice, setNotice] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    try { localStorage.setItem('line.theme', dark ? 'dark' : 'light'); } catch { /* The interface also works with storage disabled. */ }
  }, [dark]);
  useEffect(() => {
    const onPopState = () => { setPage(currentPage()); const id = workFromLocation(); setSelectedWork(id); setModal(null); };
    window.addEventListener('popstate', onPopState);
    return () => { window.removeEventListener('popstate', onPopState); if (timer.current) clearTimeout(timer.current); };
  }, []);
  const notify = useCallback((message: string) => { if (timer.current) clearTimeout(timer.current); setNotice(message); timer.current = setTimeout(() => setNotice(''), 6000); }, []);
  const navigate = (target: Page) => { const next = demoSignedIn ? `${target}?demo=auth` : target; if (target !== page || location.search) history.pushState(null, '', next); setPage(target); setModal(null); setSelectedWork(null); window.scrollTo(0, 0); };
  const login = () => setModal('login');
  const close = () => setModal(null);
  const closeWork = () => {
    setSelectedWork(null);
    if (history.state?.lineWork === true) history.back();
    else {
      const url = new URL(location.href);
      url.searchParams.delete('work');
      const target = location.pathname.startsWith('/work/') ? '/' : url.pathname + url.search;
      history.replaceState(null, '', target);
    }
  };
  const openWork = (work: Work) => {
    workTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const url = new URL(location.href); url.searchParams.set('work', work.id);
    history.pushState({ lineWork: true }, '', url.pathname + url.search);
    setSelectedWork(work.id); setModal(null);
  };
  const selected = works.find(work => work.id === selectedWork);
  // The editor is an isolated, synthetic local demonstration, not authenticated production state.
  if (new URLSearchParams(location.search).get('session') === 'local-demo') return <Editor />;
  return <div className="portal-shell">
    <Header page={page} dark={dark} demoSignedIn={demoSignedIn} navigate={navigate} toggleTheme={() => setDark(!dark)} login={login} contact={() => setModal('contact')} notify={notify} />
    {page === '/' ? <Home prompt={prompt} setPrompt={setPrompt} mode={mode} setMode={setMode} login={login} fullscreen={() => setModal('prompt')} openWork={openWork} notify={notify} /> : page === '/projects' ? <Projects login={login} demoSignedIn={demoSignedIn} notify={notify} /> : <Assets login={login} />}
    {selected && <Player key={selected.id} work={selected} overlayOpen={modal !== null} close={closeWork} login={login} notify={notify} returnFocus={() => { if (workTrigger.current?.isConnected) workTrigger.current.focus(); }} />}
    <Dialogs modal={modal} close={close} prompt={prompt} setPrompt={setPrompt} login={login} notify={notify} />
    {notice && <div className="toast" role="status"><span>{notice}</span><button aria-label="关闭提示" onClick={() => setNotice('')}><Icon name="x" size={14} /></button></div>}
  </div>;
}
