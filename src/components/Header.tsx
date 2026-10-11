import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import type { Page } from '../data';
import { Icon } from './Icon';

interface Props {
  page: Page;
  dark: boolean;
  demoSignedIn?: boolean;
  navigate: (page: Page) => void;
  toggleTheme: () => void;
  login: () => void;
  contact: () => void;
  notify: (message: string) => void;
}
const destinations: { page: Page; name: string; icon: string }[] = [
  { page: '/', name: '首页', icon: 'home' },
  { page: '/projects', name: '项目', icon: 'folder' },
  { page: '/assets', name: '素材库', icon: 'image' },
];

export function ThemeSwitch({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  return <button type="button" className="theme-switch" role="switch" aria-label="深色模式" aria-checked={dark} onClick={toggle}>
    <span className={`theme-segment ${dark ? 'is-dark' : ''}`}><span className="theme-thumb" /><span className="theme-sun"><Icon name="sun" size={12} /></span><span className="theme-moon"><Icon name="moon" size={12} /></span></span>
  </button>;
}

function LanguageMenu({ notify, upward = false }: { notify: Props['notify']; upward?: boolean }) {
  const [languageMenu, setLanguageMenu] = useState(false);
  const languageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (event: PointerEvent) => { if (!languageRef.current?.contains(event.target as Node)) setLanguageMenu(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setLanguageMenu(false); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
  }, []);
  return <div className={`language-wrap ${upward ? 'language-upward' : ''}`} ref={languageRef}>
    <button className="language-trigger" aria-label="语言" aria-expanded={languageMenu} onClick={() => setLanguageMenu(!languageMenu)}><Icon name="globe" size={18} /></button>
    {languageMenu && <div className="language-menu" aria-label="选择语言">
      {['简体中文', '繁体中文', 'English', '日本語', '한국어'].map((language, index) => <button key={language} className={index === 0 ? 'selected' : ''} onClick={() => { setLanguageMenu(false); if (index) notify('当前复刻范围为简体中文；其他语言尚未校对接入。'); }}>{language}{index === 0 && <Icon name="check" size={14} />}</button>)}
    </div>}
  </div>;
}

export function Header({ page, dark, demoSignedIn = false, navigate, toggleTheme, login, contact, notify }: Props) {
  const [drawer, setDrawer] = useState(false);
  const links = (mobile = false) => destinations.map(item => <a key={item.page} className={`${mobile ? 'drawer-tab' : 'nav-tab'} ${page === item.page ? 'active' : ''}`} href={item.page} aria-current={page === item.page ? 'page' : undefined} onClick={event => { event.preventDefault(); navigate(item.page); setDrawer(false); }}><Icon name={item.icon} size={mobile ? 20 : 14} /><span>{item.name}</span></a>);
  return <>
    <header className="portal-topbar">
      <div className="topbar-lead">
        <button className="icon-button mobile-menu" aria-label="打开导航菜单" onClick={() => setDrawer(true)}><Icon name="menu" /></button>
        <a className="brand" href="/" aria-label="Storyline" onClick={event => { event.preventDefault(); navigate('/'); }} title="LINE 本地界面预览 · 非官方站点"><img className="brand-image theme-image-dark" src="/reference/brand-dark.png" alt="" width={87} height={22} /><img className="brand-image theme-image-light" src="/reference/brand-light.png" alt="" width={87} height={22} /></a>{demoSignedIn && <span className="account-space-label">· 个人空间</span>}
      </div>
      <nav className="topbar-nav" aria-label="门户导航">{links()}</nav>
      <div className="topbar-actions">
        <LanguageMenu notify={notify} />
        <ThemeSwitch dark={dark} toggle={toggleTheme} />
        <button className="icon-button contact-trigger" aria-label="联系我们" onClick={contact}><Icon name="message-circle" size={14} /></button>
        {demoSignedIn ? <span className="local-demo-avatar" title="仅在本地演示登录后的 UI，不代表真实账号">创</span> : <button className="login-trigger" onClick={login}>登录</button>}
      </div>
    </header>
    <Dialog.Root open={drawer} onOpenChange={setDrawer}>
      <Dialog.Portal><Dialog.Overlay className="drawer-scrim" /><Dialog.Content className="navigation-drawer" aria-describedby={undefined}>
        <Dialog.Title className="sr-only">导航菜单</Dialog.Title>
        <nav>{links(true)}</nav>
        <div className="drawer-footer"><LanguageMenu notify={notify} upward /><ThemeSwitch dark={dark} toggle={toggleTheme} /><Dialog.Close className="sr-only" aria-label="关闭导航">关闭导航</Dialog.Close></div>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </>;
}
