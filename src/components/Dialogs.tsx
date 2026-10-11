import { useLayoutEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import type { ModalName } from '../data';
import { placeholder, sourceAsset } from '../data';
import { isValidCode, isValidPhone } from '../validation.mjs';
import { Icon } from './Icon';

function LoginForm({ notify }: { notify: (message: string) => void }) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [status, setStatus] = useState('');
  return <>
    <p className="login-subtitle">手机号登录 / 注册</p>
    <form className="login-form" onSubmit={event => { event.preventDefault(); setStatus('本地预览：登录服务尚未接入'); }}>
      <div className="login-field"><label htmlFor="phone">手机号</label><div className="login-input-row"><select aria-label="区号" className="country-select"><option value="86">+86</option></select><input id="phone" aria-label="手机号" type="tel" inputMode="tel" autoComplete="off" autoFocus placeholder="输入手机号码" maxLength={11} value={phone} onChange={event => setPhone(event.target.value.replace(/\D/g, ''))} /></div></div>
      <div className="login-field with-hint"><label htmlFor="verification-code">验证码</label><div className="login-input-row"><input id="verification-code" inputMode="numeric" autoComplete="off" placeholder="6 位验证码" value={code} maxLength={6} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} /><button className="verification-button" type="button" disabled={!isValidPhone(phone)} onClick={() => setStatus('本地预览：不会发送短信或提交手机号')}>获取验证码</button></div><p className="field-hint" role="status">{status}</p></div>
      <div className="login-field with-hint"><label htmlFor="invitation">邀请码（选填）</label><input id="invitation" autoComplete="off" maxLength={64} placeholder="有邀请码就填在这里" /><p className="field-hint" /></div>
      <button className="login-submit" type="submit" disabled={!isValidPhone(phone) || !isValidCode(code) || !agreed}>登录 / 注册</button>
      <label className="agreement"><input type="checkbox" aria-label="请先阅读并勾选同意用户协议和隐私政策" checked={agreed} onChange={event => setAgreed(event.target.checked)} /><span>我已阅读并同意<button type="button" onClick={() => notify('本地重建预览不建立账号、不收集个人资料；正式用户协议尚未配置。')}>《用户协议》</button>和<button type="button" onClick={() => notify('手机号和验证码仅停留在当前页面内存，不会发送或持久保存。')}>《隐私政策》</button>，未注册的手机号验证后将自动创建账号</span></label>
    </form>
  </>;
}

interface Props { modal: ModalName; close: () => void; prompt: string; setPrompt: (value: string) => void; login: () => void; notify: (message: string) => void }
export function Dialogs({ modal, close, prompt, setPrompt, login, notify }: Props) {
  // Install before paint: sibling portaled dialogs must not race for the first Escape.
  // The app-level overlay is always above the player, and only its owner may dismiss it.
  useLayoutEffect(() => {
    if (modal === null) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    };
    window.addEventListener('keydown', onEscape, true);
    return () => window.removeEventListener('keydown', onEscape, true);
  }, [modal, close]);
  const title = modal === 'login' ? 'Storyline' : modal === 'prompt' ? '编辑提示词' : modal === 'contact' ? '联系我们' : '作品';
  return <Dialog.Root open={modal !== null} onOpenChange={open => { if (!open) close(); }}><Dialog.Portal>
    <Dialog.Overlay className={`modal-overlay ${modal === 'prompt' ? 'blurred' : ''}`} />
    <Dialog.Content className={`modal-panel ${modal || ''}-panel`} aria-describedby={undefined}>
      <header className="modal-header"><Dialog.Title className={modal === 'login' ? 'login-wordmark' : ''}>{title}</Dialog.Title><Dialog.Close className="modal-close" aria-label="关闭"><Icon name="x" size={14} /></Dialog.Close></header>
      {modal === 'login' && <div className="login-body"><LoginForm notify={notify} /></div>}
      {modal === 'prompt' && <><textarea className="fullscreen-textarea" aria-label="编辑提示词" placeholder={placeholder} value={prompt} maxLength={20000} onChange={event => setPrompt(event.target.value)} autoFocus /><footer className="prompt-actions"><Dialog.Close className="prompt-cancel">取消</Dialog.Close><button className="prompt-submit" disabled={!prompt.trim()} onClick={login}>开始创作</button></footer></>}
      {modal === 'contact' && <div className="contact-body"><p>QQ扫码入群</p><img src={sourceAsset('e6748d8c4fd1a4d4cf07.webp')} alt="原站公开的 QQ 群二维码，仅作为界面参考" /><small>原站联系信息参考 · 本地预览</small></div>}
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}
