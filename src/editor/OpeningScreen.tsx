import { useEffect, useRef, useState } from 'react';
import type { BackgroundMediaRef } from './backgroundMediaModel';
import { getLocalMedia } from './localMediaStore';
import './opening.css';

type Phase = 'loading' | 'ready' | 'playing' | 'blocked' | 'error' | 'ended';

function LoadedOpening({ media, autoPlay, onComplete }: {
  media: BackgroundMediaRef; autoPlay: boolean; onComplete?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const completeRef = useRef(onComplete);
  const playRef = useRef<((sound: boolean) => void) | null>(null);
  const skipRef = useRef<(() => void) | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [retry, setRetry] = useState(0);
  useEffect(() => { completeRef.current = onComplete; }, [onComplete]);

  useEffect(() => {
    const video = videoRef.current!;
    let alive = true, completed = false, objectUrl = '', attempt = 0, resumeAfterHidden = false, pendingReplay = false;
    setPhase('loading');
    function finish() {
      if (!alive || completed) return;
      completed = true; attempt++; resumeAfterHidden = false; pendingReplay = false;
      video.pause(); setPhase('ended'); completeRef.current?.();
    }
    async function play(sound: boolean) {
      if (!alive) return;
      if (completed) { completed = false; if (objectUrl) video.currentTime = 0; }
      if (!objectUrl) { pendingReplay = true; setPhase('loading'); return; }
      if (document.visibilityState === 'hidden') { resumeAfterHidden = true; setPhase('ready'); return; }
      const request = ++attempt;
      if (sound) video.muted = false;
      try {
        await video.play();
        if (alive && request === attempt && !completed) setPhase('playing');
      } catch {
        if (!alive || request !== attempt || completed) return;
        // Follow the visible source guidance: fall back to silent autoplay.
        video.muted = true;
        try {
          await video.play();
          if (alive && request === attempt && !completed) setPhase('playing');
        } catch {
          if (alive && request === attempt && !completed) setPhase('blocked');
        }
      }
    }
    function loaded() {
      if (!alive || completed) return;
      const shouldPlay = autoPlay || pendingReplay;
      pendingReplay = false;
      setPhase('ready');
      if (shouldPlay) {
        if (document.visibilityState === 'hidden') resumeAfterHidden = true;
        else void play(true);
      }
    }
    function failed() {
      if (!alive || completed) return;
      attempt++; resumeAfterHidden = false; video.pause(); setPhase('error');
    }
    function visibility() {
      if (document.visibilityState === 'hidden') {
        resumeAfterHidden = !video.paused && !video.ended && !completed;
        attempt++; video.pause();
      } else if (resumeAfterHidden && !completed) {
        resumeAfterHidden = false; void play(false);
      }
    }
    playRef.current = play; skipRef.current = finish;
    video.addEventListener('loadeddata', loaded);
    video.addEventListener('ended', finish);
    video.addEventListener('error', failed);
    document.addEventListener('visibilitychange', visibility);
    void getLocalMedia(media.id).then(asset => {
      if (!alive || (completed && completeRef.current)) return;
      if (!asset || asset.kind !== 'video') { setPhase('error'); return; }
      objectUrl = URL.createObjectURL(asset.blob);
      video.src = objectUrl; video.load();
    }).catch(() => { if (alive && (!completed || !completeRef.current)) setPhase('error'); });
    return () => {
      alive = false; attempt++;
      playRef.current = null; skipRef.current = null;
      video.removeEventListener('loadeddata', loaded);
      video.removeEventListener('ended', finish);
      video.removeEventListener('error', failed);
      document.removeEventListener('visibilitychange', visibility);
      video.pause(); video.removeAttribute('src'); video.load();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [media.id, autoPlay, retry]);

  function restoreSound() {
    if (phase === 'playing' && videoRef.current?.muted) playRef.current?.(true);
  }
  return <div className="studio-opening-screen" data-testid="studio-opening-screen"
    onPointerDown={restoreSound} onKeyDown={restoreSound}>
    <video ref={videoRef} data-testid="studio-opening-video" playsInline preload="auto" loop={false} controls={false} aria-label="片头视频"/>
    <button type="button" className="studio-opening-skip" onPointerDown={event => event.stopPropagation()}
      onClick={() => skipRef.current?.()}>跳过</button>
    {phase !== 'playing' && <div className="studio-opening-message">
      {phase === 'loading' && <p role="status">正在读取片头…</p>}
      {phase === 'error' && <><p role="alert">片头素材不可用，请重新选择或跳过。</p>
        <button type="button" onClick={() => setRetry(value => value + 1)}>重试片头</button></>}
      {phase === 'blocked' && <p role="status">浏览器阻止了自动播放，请点击播放片头。</p>}
      {(phase === 'ready' || phase === 'blocked' || phase === 'ended') &&
        <button type="button" onClick={() => playRef.current?.(true)}>{phase === 'ended' ? '重新播放片头' : '播放片头'}</button>}
    </div>}
  </div>;
}

export function OpeningScreen({ media, active, autoPlay = false, onComplete }: {
  media: BackgroundMediaRef | null; active: boolean; autoPlay?: boolean; onComplete?: () => void;
}) {
  if (!active) return null;
  if (!media || media.kind !== 'video') return <div className="studio-opening-screen studio-opening-empty">
    <p>{autoPlay ? '暂未添加本地片头素材。' : '暂无片头，上传一段本地视频。'}</p>
    {onComplete && <button type="button" onClick={onComplete}>进入起始页</button>}
  </div>;
  return <LoadedOpening key={media.id} media={media} autoPlay={autoPlay} onComplete={onComplete}/>;
}
