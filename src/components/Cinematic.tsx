import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { GameAudio } from '../game/audio';

interface CinematicProps {
  audio?: GameAudio;
  onComplete: () => void;
}

interface IntroManifest {
  mimeCodec: string;
  init: string;
  playlist: string;
  segments: Array<{ url: string; duration: number }>;
  totalDuration: number;
}

const INTRO_MANIFEST_URL = '/intro/manifest.json';
const INTRO_PLAYLIST_URL = '/intro/playlist.m3u8';
const FALLBACK_MIME_CODECS = [
  'video/mp4; codecs="avc1.640028,mp4a.40.2"',
  'video/mp4; codecs="avc1.640028, mp4a.40.2"',
];

type MediaSourceCtor = typeof MediaSource;

function getMediaSourceCtor(): { ctor: MediaSourceCtor | null; isManaged: boolean } {
  const win = window as unknown as {
    MediaSource?: MediaSourceCtor;
    ManagedMediaSource?: MediaSourceCtor;
  };
  if (typeof win.MediaSource !== 'undefined') {
    return { ctor: win.MediaSource, isManaged: false };
  }
  if (typeof win.ManagedMediaSource !== 'undefined') {
    return { ctor: win.ManagedMediaSource, isManaged: true };
  }
  return { ctor: null, isManaged: false };
}

function waitForUpdateEnd(sb: SourceBuffer): Promise<void> {
  if (!sb.updating) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onEnd = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error('SourceBuffer update error'));
    };
    const cleanup = () => {
      sb.removeEventListener('updateend', onEnd);
      sb.removeEventListener('error', onErr);
    };
    sb.addEventListener('updateend', onEnd);
    sb.addEventListener('error', onErr);
  });
}

async function fetchArrayBufferWithRetry(
  url: string,
  signal: AbortSignal,
  retries = 2
): Promise<ArrayBuffer> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { signal, credentials: 'same-origin' });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.arrayBuffer();
    } catch (err) {
      if (signal.aborted) throw err;
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

export function Cinematic({ audio, onComplete }: CinematicProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);
  const [muted, setMuted] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    const video = videoRef.current;
    if (video) {
      video.pause();
    }
    onComplete();
  }, [onComplete]);

  useEffect(() => {
    audio?.stopMusic();
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    let objectUrl: string | null = null;
    const abortController = new AbortController();

    const startPlayback = async () => {
      try {
        video.muted = false;
        video.volume = 1;
        await video.play();
        if (!cancelled) setMuted(false);
      } catch {
        // Autoplay with audio was blocked — fall back to muted playback so video always starts cleanly
        if (cancelled) return;
        try {
          video.muted = true;
          setMuted(true);
          await video.play();
        } catch {
          if (!cancelled) setBuffering(false);
        }
      }
    };

    const loadIntroStream = async () => {
      try {
        const manifestRes = await fetch(INTRO_MANIFEST_URL, {
          signal: abortController.signal,
          credentials: 'same-origin',
        });
        if (!manifestRes.ok) {
          throw new Error(`HTTP ${manifestRes.status} loading intro manifest`);
        }
        const manifest = (await manifestRes.json()) as IntroManifest;
        if (cancelled) return;

        const { ctor: MSCtor, isManaged } = getMediaSourceCtor();
        const codecCandidates = [manifest.mimeCodec, ...FALLBACK_MIME_CODECS];
        const supportedCodec = MSCtor
          ? codecCandidates.find((c) => MSCtor.isTypeSupported(c)) || null
          : null;

        if (!MSCtor || !supportedCodec) {
          // Native HLS fallback (e.g. legacy Safari)
          if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = manifest.playlist || INTRO_PLAYLIST_URL;
            void startPlayback();
            return;
          }
          throw new Error('Browser does not support MP4 streaming');
        }

        const mediaSource = new MSCtor();
        if (isManaged) {
          video.disableRemotePlayback = true;
          video.srcObject = mediaSource as unknown as MediaProvider;
        } else {
          objectUrl = URL.createObjectURL(mediaSource);
          video.src = objectUrl;
        }

        await new Promise<void>((resolve, reject) => {
          const onOpen = () => {
            cleanup();
            resolve();
          };
          const onAbort = () => {
            cleanup();
            reject(new DOMException('Aborted', 'AbortError'));
          };
          const cleanup = () => {
            mediaSource.removeEventListener('sourceopen', onOpen);
            abortController.signal.removeEventListener('abort', onAbort);
          };
          mediaSource.addEventListener('sourceopen', onOpen);
          abortController.signal.addEventListener('abort', onAbort);
        });
        if (cancelled || mediaSource.readyState !== 'open') return;

        const sourceBuffer = mediaSource.addSourceBuffer(supportedCodec);
        sourceBuffer.mode = 'segments';
        if (Number.isFinite(manifest.totalDuration) && manifest.totalDuration > 0) {
          try {
            mediaSource.duration = manifest.totalDuration;
          } catch {
            // Non-fatal; segments determine final duration
          }
        }

        // 1. Append init segment first
        const initBuf = await fetchArrayBufferWithRetry(manifest.init, abortController.signal);
        if (cancelled || mediaSource.readyState !== 'open') return;
        sourceBuffer.appendBuffer(initBuf);
        await waitForUpdateEnd(sourceBuffer);

        // 2. Append media segments sequentially (starts playback immediately after seg_000!)
        for (let i = 0; i < manifest.segments.length; i++) {
          if (cancelled || mediaSource.readyState !== 'open') return;
          const seg = manifest.segments[i];
          const segBuf = await fetchArrayBufferWithRetry(seg.url, abortController.signal);
          if (cancelled || mediaSource.readyState !== 'open') return;

          await waitForUpdateEnd(sourceBuffer);
          sourceBuffer.appendBuffer(segBuf);
          await waitForUpdateEnd(sourceBuffer);

          if (i === 0 && !cancelled) {
            setBuffering(false);
            void startPlayback();
          }
        }

        if (!cancelled && mediaSource.readyState === 'open') {
          await waitForUpdateEnd(sourceBuffer);
          mediaSource.endOfStream();
        }
      } catch (err) {
        if (cancelled || abortController.signal.aborted) return;
        console.error('Intro video stream failed:', err);
        setBuffering(false);
        setLoadFailed(true);
      }
    };

    void loadIntroStream();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelled = true;
      abortController.abort();
      window.removeEventListener('keydown', onKeyDown);
      video.pause();
      if (objectUrl) {
        video.removeAttribute('src');
        video.load();
        URL.revokeObjectURL(objectUrl);
      } else {
        video.srcObject = null;
      }
    };
  }, [audio, finishIntro]);

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !muted;
    video.muted = nextMuted;
    setMuted(nextMuted);
    if (video.paused) {
      void video.play().catch(() => {});
    }
  };

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      <video
        ref={videoRef}
        className="w-full h-full object-contain bg-black block"
        playsInline
        preload="auto"
        onLoadedMetadata={() => setBuffering(false)}
        onLoadedData={() => setBuffering(false)}
        onCanPlay={() => setBuffering(false)}
        onPlaying={() => setBuffering(false)}
        onEnded={finishIntro}
        onError={() => {
          setBuffering(false);
          setLoadFailed(true);
        }}
      />

      {buffering && !loadFailed && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black">
          <div className="font-display font-bold text-sm tracking-[0.22em] text-zinc-300">
            LOADING INTRO...
          </div>
        </div>
      )}

      {loadFailed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black px-6 text-center">
          <p className="font-display font-bold text-base tracking-[0.18em] text-zinc-200">
            UNABLE TO PLAY INTRO VIDEO
          </p>
          <button
            type="button"
            onClick={finishIntro}
            className="min-h-[40px] px-6 py-2 bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-100 font-display text-sm tracking-[0.18em] rounded cursor-pointer"
          >
            CONTINUE TO GAME
          </button>
        </div>
      )}

      {/* Minimal top-right controls (no rain, no captions, no overlays over the video) */}
      <div className="absolute top-3 right-4 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? 'Unmute intro video' : 'Mute intro video'}
          className="min-h-[36px] min-w-[36px] px-3 py-1 bg-zinc-900/85 hover:bg-zinc-800 border border-zinc-600/70 text-zinc-200 font-display text-xs tracking-[0.14em] rounded cursor-pointer flex items-center gap-1.5"
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          <span>{muted ? 'UNMUTE' : 'MUTE'}</span>
        </button>

        <button
          type="button"
          onClick={finishIntro}
          className="min-h-[36px] px-4 py-1 bg-zinc-900/85 hover:bg-zinc-800 border border-zinc-600/70 text-zinc-200 font-display text-xs tracking-[0.16em] rounded cursor-pointer"
        >
          SKIP
        </button>
      </div>
    </div>
  );
}
