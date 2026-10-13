import { useEffect, useRef, useState } from 'react';
import type { BackgroundMediaRef } from './backgroundMediaModel';
import { getLocalMedia } from './localMediaStore';
import './backgroundMedia.css';

function LoadedBackground({ media }: { media: BackgroundMediaRef }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let cancelled = false;
    let objectUrl = '';
    void getLocalMedia(media.id).then(asset => {
      if (cancelled) return;
      if (!asset || asset.kind !== media.kind) { setFailed(true); return; }
      objectUrl = URL.createObjectURL(asset.blob);
      setUrl(objectUrl);
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [media.id, media.kind]);
  useEffect(() => {
    const video = videoRef.current;
    return () => {
      if (video) { video.pause(); video.removeAttribute('src'); video.load(); }
    };
  }, [url, failed]);
  if (failed) return <span className="studio-background-unavailable" role="status">背景素材不可用，请重新选择</span>;
  if (!url) return null;
  return media.kind === 'image' ?
    <img className="studio-background-media" data-testid="studio-background-image" src={url} alt="" onError={() => setFailed(true)}/> :
    <video ref={videoRef} className="studio-background-media" data-testid="studio-background-video"
      src={url} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" onError={() => setFailed(true)}/>;
}

export function BackgroundMedia({ media, active }: { media: BackgroundMediaRef | null; active: boolean }) {
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const change = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', change);
    return () => document.removeEventListener('visibilitychange', change);
  }, []);
  return media && active && visible ? <LoadedBackground key={media.id + media.kind} media={media}/> : null;
}
