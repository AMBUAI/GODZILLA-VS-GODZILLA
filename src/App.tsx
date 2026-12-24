import { useCallback, useEffect, useRef, useState } from 'react';
import { Cinematic } from './components/Cinematic';
import { CreditsModal } from './components/CreditsModal';
import { Dashboard } from './components/Dashboard';
import { EndScreen } from './components/EndScreen';
import { GameHUD } from './components/GameHUD';
import { SettingsModal } from './components/SettingsModal';
import { GameAudio } from './game/audio';
import { GodzillaGameEngine } from './game/engine';
import { GameRenderer3D } from './game/three/renderer3d';
import {
  DEFAULT_SETTINGS,
  type AppScreen,
  type GameSettings,
  type HudSnapshot,
  type InputState,
} from './game/types';

const SETTINGS_STORAGE_KEY = 'gvg_settings_v1';

function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      transmission: parsed.transmission === 'MANUAL' ? 'MANUAL' : 'AUTO',
      steeringSensitivity: typeof parsed.steeringSensitivity === 'number' ? parsed.steeringSensitivity : DEFAULT_SETTINGS.steeringSensitivity,
      hudSize: typeof parsed.hudSize === 'number' ? parsed.hudSize : DEFAULT_SETTINGS.hudSize,
      hudOpacity: typeof parsed.hudOpacity === 'number' ? parsed.hudOpacity : DEFAULT_SETTINGS.hudOpacity,
      sfxVolume: typeof parsed.sfxVolume === 'number' ? parsed.sfxVolume : DEFAULT_SETTINGS.sfxVolume,
      musicVolume: typeof parsed.musicVolume === 'number' ? parsed.musicVolume : DEFAULT_SETTINGS.musicVolume,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function createEmptyInput(): InputState {
  return {
    steering: 0,
    throttle: 0,
    brake: 0,
    handbrake: false,
    shiftUpQueued: false,
    shiftDownQueued: false,
    fireHeavyGun: false,
    fireLauncher: false,
    fireMine: false,
    fireMissileBarrage: false,
    fireOil: false,
    fireMinigun: false,
  };
}

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('DASHBOARD');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [isPortrait, setIsPortrait] = useState(false);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<GameAudio | null>(null);
  const engineRef = useRef<GodzillaGameEngine | null>(null);
  const rendererRef = useRef<GameRenderer3D | null>(null);
  const inputRef = useRef<InputState>(createEmptyInput());
  const keysRef = useRef<Set<string>>(new Set());
  const screenRef = useRef<AppScreen>(screen);
  screenRef.current = screen;

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [loadState, setLoadState] = useState<{ pct: number; label: string; done: boolean; error: string | null }>({
    pct: 0,
    label: 'PREPARING 3D MODELS',
    done: false,
    error: null,
  });

  // Initialize singleton audio & engine
  if (!audioRef.current) {
    audioRef.current = new GameAudio();
  }
  if (!engineRef.current) {
    engineRef.current = new GodzillaGameEngine(audioRef.current, settings);
  }

  // Persist & apply settings live
  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota issues
    }
    audioRef.current?.setVolumes(settings.sfxVolume, settings.musicVolume);
    if (engineRef.current) {
      engineRef.current.settings = settings;
    }
  }, [settings]);

  // Portrait orientation detection for mobile devices
  useEffect(() => {
    const check = () => {
      setIsPortrait(window.innerWidth < 600 && window.innerHeight > window.innerWidth);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  // Main 3D WebGL game loop (active during PLAYING, PAUSED, GAME_OVER, VICTORY)
  const inGame3D = screen === 'PLAYING' || screen === 'PAUSED' || screen === 'GAME_OVER' || screen === 'VICTORY';
  useEffect(() => {
    if (!inGame3D) return;
    const mount = mountRef.current;
    const engine = engineRef.current;
    if (!mount || !engine) return;

    setLoadState({ pct: 0, label: 'PREPARING 3D MODELS', done: false, error: null });
    const renderer3d = new GameRenderer3D(mount, (pct, label, done, error) => {
      setLoadState({ pct, label, done, error: error ?? null });
    });
    rendererRef.current = renderer3d;

    const onResize = () => {
      renderer3d.resize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;
    let last = performance.now();
    let hudTimer = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer3d.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const keys = keysRef.current;
      const inp = inputRef.current;

      const kLeft = keys.has('ArrowLeft') || keys.has('KeyA');
      const kRight = keys.has('ArrowRight') || keys.has('KeyD');
      const kUp = keys.has('ArrowUp') || keys.has('KeyW');
      const kDown = keys.has('ArrowDown') || keys.has('KeyS');

      const mergedInput: InputState = {
        steering: kLeft ? -1 : kRight ? 1 : inp.steering,
        throttle: kUp ? 1 : inp.throttle,
        brake: kDown ? 1 : inp.brake,
        handbrake: keys.has('Space') || inp.handbrake,
        shiftUpQueued: inp.shiftUpQueued,
        shiftDownQueued: inp.shiftDownQueued,
        fireHeavyGun: keys.has('Digit1') || inp.fireHeavyGun,
        fireLauncher: keys.has('Digit2') || inp.fireLauncher,
        fireMine: keys.has('Digit3') || inp.fireMine,
        fireMissileBarrage: keys.has('Digit4') || inp.fireMissileBarrage,
        fireOil: keys.has('Digit5') || inp.fireOil,
        fireMinigun: keys.has('Digit6') || inp.fireMinigun,
      };

      inp.shiftUpQueued = false;
      inp.shiftDownQueued = false;

      const isPaused = screenRef.current === 'PAUSED' || !renderer3d.assetsReady;
      engine.update(dt, mergedInput, isPaused);
      renderer3d.render(engine, dt, {
        throttle: mergedInput.throttle,
        brake: mergedInput.brake,
        handbrake: mergedInput.handbrake,
      });

      if (screenRef.current === 'PLAYING') {
        if (engine.outcome === 'GAME_OVER' && engine.destroyedTimer > 1.1) {
          setScreen('GAME_OVER');
        } else if (engine.outcome === 'VICTORY' && engine.destroyedTimer > 1.4) {
          setScreen('VICTORY');
        }
      }

      hudTimer += dt;
      if (hudTimer >= 0.05) {
        hudTimer = 0;
        setHud(engine.getHudSnapshot());
      }

      if (renderer3d.isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    setHud(engine.getHudSnapshot());
    if (renderer3d.isSoftwareGl) frameId = window.setTimeout(tick, 16);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer3d.dispose();
      rendererRef.current = null;
    };
  }, [inGame3D]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      keysRef.current.add(e.code);

      if (screenRef.current === 'PLAYING') {
        if (e.code === 'KeyC') engineRef.current?.cycleCamera();
        else if (e.code === 'KeyR') engineRef.current?.toggleLauncherAmmo();
        else if (e.code === 'KeyE') inputRef.current.shiftUpQueued = true;
        else if (e.code === 'KeyQ') inputRef.current.shiftDownQueued = true;
        else if (e.code === 'Escape' || e.code === 'KeyP') setScreen('PAUSED');
      } else if (screenRef.current === 'PAUSED' && (e.code === 'Escape' || e.code === 'KeyP')) {
        setScreen('PLAYING');
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const tryFullscreen = () => {
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) {
        void el.requestFullscreen().catch(() => {});
      }
    } catch {
      // Fullscreen may be disallowed in sandboxed iframes
    }
  };

  // Fresh run always starts from Opening Cinematic!
  const handleStartFreshRun = useCallback(() => {
    audioRef.current?.unlock();
    audioRef.current?.setVolumes(settings.sfxVolume, settings.musicVolume);
    tryFullscreen();
    setSettingsOpen(false);
    setCreditsOpen(false);
    inputRef.current = createEmptyInput();
    keysRef.current.clear();
    setScreen('CINEMATIC');
  }, [settings.sfxVolume, settings.musicVolume]);

  const handleCinematicComplete = useCallback(() => {
    audioRef.current?.unlock();
    audioRef.current?.startMusic();
    engineRef.current?.reset();
    setHud(engineRef.current?.getHudSnapshot() ?? null);
    setScreen('PLAYING');
  }, []);

  const handleReturnToDashboard = useCallback(() => {
    audioRef.current?.stopMusic();
    audioRef.current?.updateContinuous({
      active: false,
      rpm: 900,
      throttle: 0,
      driftAmount: 0,
      rainIntensity: 0,
      breathActive: false,
      breathCharge: 0,
    });
    setSettingsOpen(false);
    setCreditsOpen(false);
    setScreen('DASHBOARD');
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-black">
      {screen === 'DASHBOARD' && (
        <Dashboard
          onPlay={handleStartFreshRun}
          onSettings={() => setSettingsOpen(true)}
          onCredits={() => setCreditsOpen(true)}
        />
      )}

      {screen === 'CINEMATIC' && audioRef.current && (
        <Cinematic audio={audioRef.current} onComplete={handleCinematicComplete} />
      )}

      {(screen === 'PLAYING' || screen === 'PAUSED' || screen === 'GAME_OVER' || screen === 'VICTORY') && (
        <>
          <div ref={mountRef} className="fixed inset-0 w-full h-full block" />

          {!loadState.done && (
            <div className="fixed inset-0 z-50 bg-slate-950/92 flex items-center justify-center p-6">
              <div className="w-full max-w-sm border border-slate-700 bg-slate-950 rounded-lg p-6 text-center space-y-4">
                <div className="font-display font-bold text-xl tracking-[0.22em] text-white">
                  {loadState.error ? 'LOAD FAILED' : loadState.label}
                </div>
                {loadState.error ? (
                  <p className="text-xs text-red-400 font-mono">{loadState.error}</p>
                ) : (
                  <>
                    <div className="w-full h-2 bg-slate-800 rounded overflow-hidden">
                      <div
                        className="h-full bg-sky-400 transition-[width] duration-150"
                        style={{ width: `${Math.max(4, loadState.pct)}%` }}
                      />
                    </div>
                    <div className="font-mono text-xs tracking-widest text-slate-400">{loadState.pct}%</div>
                  </>
                )}
              </div>
            </div>
          )}

          {hud && screen === 'PLAYING' && loadState.done && (
            <GameHUD
              hud={hud}
              settings={settings}
              inputRef={inputRef}
              onCycleCamera={() => {
                engineRef.current?.cycleCamera();
                setHud(engineRef.current?.getHudSnapshot() ?? null);
              }}
              onToggleLauncherAmmo={() => {
                engineRef.current?.toggleLauncherAmmo();
                setHud(engineRef.current?.getHudSnapshot() ?? null);
              }}
              onPause={() => setScreen('PAUSED')}
              onShiftUp={() => {
                inputRef.current.shiftUpQueued = true;
              }}
              onShiftDown={() => {
                inputRef.current.shiftDownQueued = true;
              }}
            />
          )}

          {screen === 'PAUSED' && !settingsOpen && (
            <div className="fixed inset-0 z-40 bg-black/70 flex items-center justify-center p-4">
              <div className="w-full max-w-xs bg-zinc-950 border border-zinc-700 rounded-lg p-6 text-center space-y-3 shadow-2xl">
                <h2 className="font-display font-bold text-3xl tracking-[0.18em] text-white mb-2">PAUSED</h2>
                <button
                  type="button"
                  onClick={() => setScreen('PLAYING')}
                  className="w-full min-h-[44px] bg-red-600 hover:bg-red-500 text-white font-display font-bold text-lg tracking-[0.14em] rounded cursor-pointer"
                >
                  RESUME
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="w-full min-h-[44px] bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-white font-display font-semibold text-base tracking-[0.14em] rounded cursor-pointer"
                >
                  SETTINGS
                </button>
                <button
                  type="button"
                  onClick={handleStartFreshRun}
                  className="w-full min-h-[44px] bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-display font-semibold text-base tracking-[0.14em] rounded cursor-pointer"
                >
                  RESTART RUN
                </button>
                <button
                  type="button"
                  onClick={handleReturnToDashboard}
                  className="w-full min-h-[44px] bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-400 font-display font-semibold text-base tracking-[0.14em] rounded cursor-pointer"
                >
                  MAIN MENU
                </button>
              </div>
            </div>
          )}

          {(screen === 'GAME_OVER' || screen === 'VICTORY') && hud && (
            <EndScreen
              outcome={screen}
              hud={hud}
              onRestart={handleStartFreshRun}
              onDashboard={handleReturnToDashboard}
            />
          )}
        </>
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={setSettings}
          onClose={() => setSettingsOpen(false)}
          closeLabel={screen === 'PAUSED' ? 'RESUME' : 'BACK'}
        />
      )}

      {creditsOpen && <CreditsModal onClose={() => setCreditsOpen(false)} />}

      {/* Subtle portrait hint for small phones during active play */}
      {isPortrait && screen === 'PLAYING' && (
        <div className="fixed inset-x-4 bottom-2 z-50 bg-slate-950/90 border border-amber-500/70 rounded px-3 py-1.5 text-center pointer-events-none">
          <span className="font-display text-xs tracking-wider text-amber-300">
            ROTATE DEVICE TO LANDSCAPE FOR BEST EXPERIENCE
          </span>
        </div>
      )}
    </div>
  );
}
