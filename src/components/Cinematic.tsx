import { useEffect, useRef, useState } from 'react';
import type { GameAudio } from '../game/audio';
import { drawGodzillaSilhouette } from '../game/sprites';
import type { GodzillaState } from '../game/types';

interface CinematicProps {
  audio: GameAudio;
  onComplete: () => void;
}

const SCENE_DURATIONS = [3.6, 3.2, 3.8, 3.2, 2.2]; // total ~16s cinematic

function makeCinematicGodzilla(glow: number, mouthOpen: number, breathActive: boolean): GodzillaState {
  return {
    x: 0,
    y: 0,
    angle: 0,
    targetAngle: 0,
    vx: 0,
    vy: 0,
    hp: 1000,
    maxHp: 1000,
    phase: 'NORMAL',
    action: breathActive ? 'FIRE_BREATH' : 'ROAM',
    actionTimer: 0,
    attackCooldown: 0,
    walkCycle: performance.now() * 0.002,
    tailSwing: Math.sin(performance.now() * 0.0025) * 0.4,
    mouthOpen,
    dorsalGlow: glow,
    breathActive,
    breathAngle: 0,
    breathLength: 0,
    breathMaxLength: 960,
    breathTargetX: 0,
    breathTargetY: 0,
    breathImpactX: 0,
    breathImpactY: 0,
    breathImpactZ: 0,
    breathLocked: false,
    breathChargeProgress: glow,
    breathFireProgress: breathActive ? 1 : 0,
    breathRecoverProgress: 0,
    breathHittingCar: false,
    breathHalfWidth: 24,
    breathLeanForward: breathActive ? 1 : glow * 0.5,
    lastKnownPlayerX: 0,
    lastKnownPlayerY: 0,
    playerDetected: true,
    roamTargetX: 0,
    roamTargetY: 0,
    stompRadius: 0,
    stompActive: false,
    slipProgress: 0,
    oilImmuneTimer: 0,
    hitFlash: 0,
    stepSoundIndex: 0,
    targetPropId: null,
    roarFlash: 0,
    radius: 76,
    height: 195,
  };
}

export function Cinematic({ audio, onComplete }: CinematicProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [caption, setCaption] = useState('');
  const sceneRef = useRef(0);
  const sceneTimeRef = useRef(0);
  const playedCuesRef = useRef<Record<string, boolean>>({});
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    audio.unlock();
    let raf = 0;
    let last = performance.now();

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      sceneTimeRef.current += dt;
      const curScene = sceneRef.current;
      const dur = SCENE_DURATIONS[curScene];
      const t = Math.min(1, sceneTimeRef.current / dur);

      if (curScene === 0 && !playedCuesRef.current.s0) {
        playedCuesRef.current.s0 = true;
        audio.playGodzillaRoar();
        audio.playThunder();
        setCaption('INTERNATIONAL AIRPORT — 23:42 HRS');
      } else if (curScene === 1 && !playedCuesRef.current.s1) {
        playedCuesRef.current.s1 = true;
        audio.playPhoneRing();
        setCaption('INCOMING CALL: "CODE ZERO. WE NEED THE R32. NOW."');
      } else if (curScene === 2 && !playedCuesRef.current.s2) {
        playedCuesRef.current.s2 = true;
        audio.playRB26Start();
        setCaption('NISSAN SKYLINE GT-R R32 — RB26DETT ONLINE');
      } else if (curScene === 3 && !playedCuesRef.current.s3) {
        playedCuesRef.current.s3 = true;
        setCaption('EN ROUTE TO AIRPORT PERIMETER');
      } else if (curScene === 4 && !playedCuesRef.current.s4) {
        playedCuesRef.current.s4 = true;
        audio.playGodzillaRoar();
        setCaption('MISSION: TAKE DOWN GODZILLA');
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (curScene === 0) {
        // Scene 1: Keep canvas transparent so the replacement artwork shines beneath rain, lightning & letterbox bars
        if (Math.sin(t * 22) > 0.91) {
          ctx.fillStyle = 'rgba(219,234,254,0.16)';
          ctx.fillRect(0, 0, w, h);
        }
      } else if (curScene === 1) {
        // Scene 2: Player at home receiving phone call, grabbing glasses & GT-R keys
        ctx.fillStyle = '#090d14';
        ctx.fillRect(0, 0, w, h);

        // Warm desk lamp ambient cone
        const lamp = ctx.createRadialGradient(w * 0.5, h * 0.52, 20, w * 0.5, h * 0.52, Math.max(w, h) * 0.52);
        lamp.addColorStop(0, '#2a221c');
        lamp.addColorStop(1, '#06080d');
        ctx.fillStyle = lamp;
        ctx.fillRect(0, 0, w, h);

        // Desk surface
        ctx.fillStyle = '#181412';
        ctx.fillRect(0, h * 0.62, w, h * 0.38);

        // Vibrating smartphone screen
        const buzz = t < 0.55 ? Math.sin(t * 95) * 5 : 0;
        ctx.save();
        ctx.translate(w * 0.36 + buzz, h * 0.52);
        ctx.fillStyle = '#020617';
        ctx.fillRect(-46, -84, 92, 168);
        ctx.fillStyle = t < 0.55 ? '#dc2626' : '#0284c7';
        ctx.fillRect(-39, -72, 78, 144);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(t < 0.55 ? 'URGENT CALL' : 'CONNECTED', 0, -28);
        ctx.font = 'bold 10px monospace';
        ctx.fillText('DEFENSE HQ', 0, -8);
        ctx.restore();

        // Glasses & Nissan R32 Key Fob picked up near end of scene
        const lift = t > 0.55 ? (t - 0.55) * 260 : 0;
        ctx.save();
        ctx.translate(w * 0.62, h * 0.58 - lift * 0.4);
        // Glasses
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 4;
        ctx.strokeRect(-42, -16, 36, 22);
        ctx.strokeRect(6, -16, 36, 22);
        ctx.beginPath();
        ctx.moveTo(-6, -8);
        ctx.lineTo(6, -8);
        ctx.stroke();
        // GT-R Keys
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-20, 26, 40, 22);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-10, 32, 20, 10);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(20, 34, 24, 6);
        ctx.restore();
      } else if (curScene === 2) {
        // Scene 3: Iconic front-facing Nissan Skyline GT-R R32 reveal — headlights snap ON!
        ctx.fillStyle = '#03050a';
        ctx.fillRect(0, 0, w, h);

        const lightsOn = t > 0.16;
        const cx = w / 2;
        const cy = h * 0.56;
        const sc = Math.min(w / 520, h / 320) * (1.15 + t * 0.12);

        if (lightsOn) {
          // Dramatic volumetric headlight beams piercing the dark garage
          for (const side of [-1, 1]) {
            const hx = cx + side * 88 * sc;
            const hy = cy - 12 * sc;
            const glow = ctx.createRadialGradient(hx, hy, 4, hx, hy, 220 * sc);
            glow.addColorStop(0, 'rgba(255,253,230,0.92)');
            glow.addColorStop(0.28, 'rgba(254,240,138,0.28)');
            glow.addColorStop(1, 'rgba(254,240,138,0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(hx, hy, 220 * sc, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Front R32 Pixel-Art Fascia
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(sc, sc);
        // Cabin
        ctx.fillStyle = '#121826';
        ctx.fillRect(-98, -74, 196, 48);
        ctx.fillStyle = '#1f2d42';
        ctx.fillRect(-82, -68, 164, 34);
        // Hood & body
        ctx.fillStyle = '#475569';
        ctx.fillRect(-124, -30, 248, 76);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(-118, -26, 236, 18);
        // Signature R32 Grille & Intercooler
        ctx.fillStyle = '#090d16';
        ctx.fillRect(-44, -18, 88, 20);
        ctx.fillRect(-74, 14, 148, 26);
        ctx.fillStyle = '#94a3b8';
        for (let ix = -68; ix <= 64; ix += 8) {
          ctx.fillRect(ix, 17, 4, 20);
        }
        // GT-R grille badge
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-8, -13, 16, 10);
        // Rectangular R32 Projector Headlights
        for (const side of [-1, 1]) {
          ctx.fillStyle = lightsOn ? '#fef9c3' : '#1e293b';
          ctx.fillRect(side === -1 ? -112 : 54, -20, 58, 18);
          if (lightsOn) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(side === -1 ? -102 : 64, -16, 38, 10);
          }
        }
        // Wheels
        ctx.fillStyle = '#05070c';
        ctx.fillRect(-120, 38, 34, 22);
        ctx.fillRect(86, 38, 34, 22);
        ctx.restore();
      } else {
        // Scene 4 & 5: High-speed rainy drive into the stormy airport skyline!
        const horizonY = h * 0.48;
        ctx.fillStyle = '#050b18';
        ctx.fillRect(0, 0, w, horizonY);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, horizonY, w, h - horizonY);

        // Moving wet highway road lines
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        const speedOffset = (now * 0.45) % 80;
        for (let i = 0; i < 8; i++) {
          const depth = (i * 80 + (80 - speedOffset)) / 640;
          const ry = horizonY + depth * depth * (h - horizonY);
          const halfW = 40 + depth * w * 0.42;
          ctx.beginPath();
          ctx.moveTo(w / 2 - halfW, ry);
          ctx.lineTo(w / 2 - halfW + 10, ry);
          ctx.moveTo(w / 2 + halfW, ry);
          ctx.lineTo(w / 2 + halfW - 10, ry);
          ctx.stroke();
        }
        // Center dashes
        ctx.fillStyle = 'rgba(226,232,240,0.6)';
        for (let i = 0; i < 6; i++) {
          const d = ((i * 110 + now * 0.5) % 660) / 660;
          const ry = horizonY + d * d * (h - horizonY);
          const dh = 6 + d * 26;
          ctx.fillRect(w / 2 - 3 - d * 3, ry, 6 + d * 6, dh);
        }

        // Distant Godzilla glowing dorsal plates looming on the horizon!
        const gScale = Math.min(w / 820, h / 460) * (curScene === 4 ? 1.4 : 0.8 + t * 0.5);
        const gz = makeCinematicGodzilla(curScene === 4 ? 1.0 : 0.55, 0.7, false);
        drawGodzillaSilhouette(ctx, w * 0.52, horizonY + 8, gScale, gz, true);
      }

      // Storm rain across scenes 0, 3, 4
      if (curScene !== 1 && curScene !== 2) {
        ctx.strokeStyle = 'rgba(186,230,253,0.28)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let i = 0; i < 95; i++) {
          const rx = ((i * 73 + now * 0.25) % w);
          const ry = ((i * 41 + now * 1.15) % h);
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 4, ry + 18);
        }
        ctx.stroke();
      }

      // Cinema letterbox bars
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h * 0.08);
      ctx.fillRect(0, h * 0.88, w, h * 0.12);

      // Smooth advance
      if (sceneTimeRef.current >= dur) {
        sceneTimeRef.current = 0;
        const next = curScene + 1;
        if (next >= SCENE_DURATIONS.length) {
          onCompleteRef.current();
          return;
        }
        sceneRef.current = next;
        setSceneIdx(next);
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [audio]);

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      {/* Scene 1 replacement artwork — crisp full-bleed inside letterbox with subtle cinematic push-in */}
      {sceneIdx === 0 && (
        <div className="absolute inset-0 overflow-hidden bg-black">
          <img
            src="/assets/aistudio/image_0266d52b.png"
            alt="Godzilla at the stormy airport"
            className="w-full h-full object-cover object-center transition-transform duration-[3600ms] ease-out scale-[1.06]"
          />
        </div>
      )}

      <canvas
        ref={canvasRef}
        className={`relative w-full h-full block ${sceneIdx === 0 ? 'pointer-events-none' : 'pixel-canvas'}`}
      />

      {/* Caption inside lower letterbox */}
      <div className="pointer-events-none absolute bottom-0 inset-x-0 h-[12%] flex items-center justify-center px-6">
        <p
          className={`font-display font-bold tracking-[0.16em] text-center text-sm sm:text-xl md:text-2xl ${
            sceneIdx === 4 ? 'text-red-500' : 'text-slate-100'
          }`}
        >
          {caption}
        </p>
      </div>

      {/* Skip control inside top-right letterbox */}
      <button
        type="button"
        onClick={onComplete}
        className="absolute top-2.5 right-4 z-20 min-h-[36px] px-4 py-1 bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-600/70 text-zinc-200 font-display text-xs tracking-[0.16em] rounded cursor-pointer"
      >
        SKIP
      </button>
    </div>
  );
}
