import { ArrowDown, ArrowUp, Bomb, Crosshair, Disc, Droplets, Eye, Flame, Pause, Rocket, ShieldAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../game/airport';
import type { GameSettings, HudSnapshot, InputState, WeaponId } from '../game/types';
import { Gauges } from './Gauges';

interface GameHUDProps {
  hud: HudSnapshot;
  settings: GameSettings;
  inputRef: React.MutableRefObject<InputState>;
  onCycleCamera: () => void;
  onToggleLauncherAmmo: () => void;
  onPause: () => void;
  onShiftUp: () => void;
  onShiftDown: () => void;
}

function getWeaponButtonText(
  id: WeaponId,
  w: HudSnapshot['weapons'][WeaponId],
  launcherAmmoType: HudSnapshot['launcherAmmoType']
): { ammo: string; status: string | null } {
  if (w.status === 'ACTIVE') {
    return { ammo: `${w.activeTimer.toFixed(1)}s`, status: 'SPILLING' };
  }
  if (w.status === 'RELOADING' || w.status === 'REFILLING') {
    return { ammo: `${Math.ceil(w.cooldown)}s`, status: w.status };
  }
  if (id === 'LAUNCHER') {
    return {
      ammo: launcherAmmoType === 'ROCKET' ? `${w.ammo}/${w.maxAmmo}` : `${w.secondaryAmmo ?? 0}/${w.secondaryMaxAmmo ?? 6}`,
      status: null,
    };
  }
  if (id === 'OIL') {
    return { ammo: '3s', status: null };
  }
  return { ammo: `${w.ammo}`, status: null };
}

export function GameHUD({
  hud,
  settings,
  inputRef,
  onCycleCamera,
  onToggleLauncherAmmo,
  onPause,
  onShiftUp,
  onShiftDown,
}: GameHUDProps) {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const wheelPointerId = useRef<number | null>(null);
  const wheelStartAngle = useRef(0);
  const wheelAccum = useRef(0);
  const [wheelDeg, setWheelDeg] = useState(0);
  const [brakePressed, setBrakePressed] = useState(false);
  const [gasPressed, setGasPressed] = useState(false);
  const [handbrakePressed, setHandbrakePressed] = useState(false);
  const [activeWeapon, setActiveWeapon] = useState<WeaponId | null>(null);

  const hudScale = settings.hudSize;
  const hudOpacity = settings.hudOpacity;

  // Steering wheel multitouch rotation handlers
  const handleWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!wheelRef.current) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    wheelPointerId.current = e.pointerId;
    const rect = wheelRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    wheelStartAngle.current = Math.atan2(e.clientY - cy, e.clientX - cx);
    wheelAccum.current = wheelDeg;
  };

  const handleWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPointerId.current !== e.pointerId || !wheelRef.current) return;
    e.stopPropagation();
    const rect = wheelRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const ang = Math.atan2(e.clientY - cy, e.clientX - cx);
    let delta = ((ang - wheelStartAngle.current) * 180) / Math.PI;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    wheelStartAngle.current = ang;
    const nextDeg = Math.max(-135, Math.min(135, wheelAccum.current + delta));
    wheelAccum.current = nextDeg;
    setWheelDeg(nextDeg);
    inputRef.current.steering = nextDeg / 135;
  };

  const handleWheelUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPointerId.current !== e.pointerId) return;
    wheelPointerId.current = null;
    wheelAccum.current = 0;
    setWheelDeg(0);
    inputRef.current.steering = 0;
  };

  // Hold-to-fire weapon helper
  const bindWeapon = (id: WeaponId) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      setActiveWeapon(id);
      if (id === 'HEAVY_GUN') inputRef.current.fireHeavyGun = true;
      if (id === 'LAUNCHER') inputRef.current.fireLauncher = true;
      if (id === 'MINE') inputRef.current.fireMine = true;
      if (id === 'MISSILE_BARRAGE') inputRef.current.fireMissileBarrage = true;
      if (id === 'OIL') inputRef.current.fireOil = true;
      if (id === 'MINIGUN') inputRef.current.fireMinigun = true;
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.stopPropagation();
      setActiveWeapon((cur) => (cur === id ? null : cur));
      if (id === 'HEAVY_GUN') inputRef.current.fireHeavyGun = false;
      if (id === 'LAUNCHER') inputRef.current.fireLauncher = false;
      if (id === 'MINE') inputRef.current.fireMine = false;
      if (id === 'MISSILE_BARRAGE') inputRef.current.fireMissileBarrage = false;
      if (id === 'OIL') inputRef.current.fireOil = false;
      if (id === 'MINIGUN') inputRef.current.fireMinigun = false;
    },
    onPointerCancel: () => {
      setActiveWeapon((cur) => (cur === id ? null : cur));
      if (id === 'HEAVY_GUN') inputRef.current.fireHeavyGun = false;
      if (id === 'LAUNCHER') inputRef.current.fireLauncher = false;
      if (id === 'MINE') inputRef.current.fireMine = false;
      if (id === 'MISSILE_BARRAGE') inputRef.current.fireMissileBarrage = false;
      if (id === 'OIL') inputRef.current.fireOil = false;
      if (id === 'MINIGUN') inputRef.current.fireMinigun = false;
    },
    onPointerLeave: () => {
      if (id === 'MINIGUN' || id === 'HEAVY_GUN') {
        if (id === 'MINIGUN') inputRef.current.fireMinigun = false;
        if (id === 'HEAVY_GUN') inputRef.current.fireHeavyGun = false;
        setActiveWeapon((cur) => (cur === id ? null : cur));
      }
    },
  });

  // Minimap coordinate mapping
  const mapX = (x: number) => (x / WORLD_WIDTH) * 86;
  const mapY = (y: number) => (y / WORLD_HEIGHT) * 86;

  const gzPct = Math.max(0, Math.min(100, (hud.godzillaHp / hud.godzillaMaxHp) * 100));
  const carPct = Math.max(0, Math.min(100, (hud.carHp / hud.carMaxHp) * 100));
  const carHpColor = carPct > 50 ? 'bg-emerald-500' : carPct > 25 ? 'bg-amber-400' : 'bg-red-500';
  const phaseColor =
    hud.godzillaPhase === 'RAMPAGE' ? 'text-red-400'
    : hud.godzillaPhase === 'ANGRY' ? 'text-amber-400'
    : hud.godzillaPhase === 'DEFEATED' ? 'text-sky-300'
    : 'text-red-400';

  const weaponDefs: Array<{ id: WeaponId; label: string; icon: React.ReactNode }> = [
    { id: 'MINIGUN', label: 'MINIGUN', icon: <Flame className="w-4 h-4 text-amber-300" /> },
    { id: 'MISSILE_BARRAGE', label: '10X SALVO', icon: <Rocket className="w-4 h-4 text-sky-300" /> },
    {
      id: 'LAUNCHER',
      label: hud.launcherAmmoType === 'ROCKET' ? 'ROCKET' : 'GRENADE',
      icon: hud.launcherAmmoType === 'ROCKET' ? <Rocket className="w-4 h-4 text-orange-400" /> : <Bomb className="w-4 h-4 text-lime-400" />,
    },
    { id: 'OIL', label: 'OIL', icon: <Droplets className="w-4 h-4 text-violet-400" /> },
    { id: 'MINE', label: 'MINE', icon: <Disc className="w-4 h-4 text-red-400" /> },
    { id: 'HEAVY_GUN', label: 'ROOF GUN', icon: <Crosshair className="w-4 h-4 text-yellow-300" /> },
  ];

  const visualWheelRot = wheelPointerId.current !== null ? wheelDeg : hud.steeringVisual * 95;
  const cameraLabel =
    hud.cameraMode === 'FIRST_PERSON' ? '1ST'
    : hud.cameraMode === 'FRONT_VIEW' ? 'FRONT'
    : 'REAR';
  const cameraIcon =
    hud.cameraMode === 'FIRST_PERSON' ? <Eye className="w-4 h-4 text-sky-300" />
    : hud.cameraMode === 'FRONT_VIEW' ? <ArrowDown className="w-4 h-4 text-amber-300" />
    : <ArrowUp className="w-4 h-4 text-white" />;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none">
      {/* TOP BAR: Minimap (left) | Godzilla HP (center) | R32 HP + Camera + Pause (right) */}
      <div className="flex items-start justify-between w-full px-4 sm:px-6 pt-3 sm:pt-4 gap-4">
        {/* Top-left: Radar Minimap + Clean Mission Line */}
        <div
          className="flex flex-col gap-1.5 shrink-0"
          style={{ transform: `scale(${Math.min(1.08, hudScale)})`, transformOrigin: 'top left', opacity: Math.min(1, hudOpacity + 0.08) }}
        >
          <div className="relative w-[68px] h-[68px] sm:w-[78px] sm:h-[78px] rounded-full bg-slate-950/76 border-2 border-slate-400/55 overflow-hidden shadow-lg">
            <svg viewBox="0 0 86 86" className="w-full h-full">
              <circle cx="43" cy="43" r="42" fill="none" stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
              <line x1="43" y1="0" x2="43" y2="86" stroke="rgba(148,163,184,0.16)" strokeWidth="1" />
              <line x1="0" y1="43" x2="86" y2="43" stroke="rgba(148,163,184,0.16)" strokeWidth="1" />
              <rect x={mapX(250)} y={mapY(1170)} width={mapX(11790)} height={mapY(9660)} fill="rgba(251,191,36,0.28)" />
              <rect x={mapX(13400)} y={mapY(1240)} width={mapX(7940)} height={mapY(9520)} fill="rgba(56,189,248,0.26)" />
              <rect x={mapX(12500)} y={mapY(480)} width={mapX(440)} height={mapY(11040)} fill="rgba(148,163,184,0.45)" />
              <rect x={mapX(9600)} y={mapY(9200)} width={mapX(2900)} height={mapY(2100)} fill="rgba(148,163,184,0.16)" />
              <rect x={mapX(9600)} y={mapY(680)} width={mapX(2900)} height={mapY(1700)} fill="rgba(148,163,184,0.14)" />
              <rect x={mapX(12120)} y={mapY(8360)} width="4" height="3.5" fill="#10b981" />
              <circle cx={mapX(hud.godzillaX)} cy={mapY(hud.godzillaY)} r="4.2" fill="#ef4444" stroke="#fca5a5" strokeWidth="1" />
              <g transform={`translate(${mapX(hud.playerX)}, ${mapY(hud.playerY)}) rotate(${(hud.playerAngle * 180) / Math.PI + 90})`}>
                <polygon points="0,-5 3.6,4 0,2.2 -3.6,4" fill="#38bdf8" />
              </g>
            </svg>
            <span className="absolute top-0.5 left-1/2 -translate-x-1/2 text-[7px] font-mono-hud text-slate-300">N</span>
          </div>
          <div className="text-[9px] sm:text-[10px] font-display font-bold tracking-[0.12em] text-amber-300 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] whitespace-nowrap">
            TAKE DOWN GODZILLA
          </div>
          {hud.inRepairBay && (
            <div className="text-[9px] font-bold tracking-wider text-emerald-400 drop-shadow">
              REPAIRING R32
            </div>
          )}
        </div>

        {/* Top-center: Godzilla HP Bar + Aggression Phase */}
        <div
          className="flex flex-col items-center flex-1 max-w-[340px] sm:max-w-[420px] px-2 pt-0.5"
          style={{ opacity: Math.min(1, hudOpacity + 0.1) }}
        >
          <div className="flex items-baseline justify-between w-full mb-1.5 px-0.5">
            <span className="font-mono-hud text-[10px] sm:text-xs font-bold text-white tracking-wider drop-shadow">
              GODZILLA HP: {hud.godzillaHp}
            </span>
            <span className={`font-display text-xs sm:text-sm font-extrabold tracking-[0.14em] ${phaseColor}`}>
              {hud.godzillaPhase}
            </span>
          </div>
          <div className="w-full h-3 bg-slate-950/85 border border-slate-500/65 rounded-sm overflow-hidden shadow-md">
            <div
              className={`h-full transition-[width] duration-150 ${
                hud.godzillaPhase === 'RAMPAGE' ? 'bg-red-500' : hud.godzillaPhase === 'ANGRY' ? 'bg-orange-500' : 'bg-red-600'
              }`}
              style={{ width: `${gzPct}%` }}
            />
          </div>
          <div className="flex items-center gap-3.5 mt-1.5 text-[9px] sm:text-[10px] font-mono-hud text-slate-200/90 drop-shadow">
            <span>DIST {hud.godzillaDistance}m</span>
            {hud.onElevatedDeck && <span className="text-sky-300 font-bold">ELEVATED</span>}
            {hud.godzillaAction === 'CHARGE_BREATH' && <span className="text-sky-300 font-bold">ATOMIC CHARGE</span>}
            {hud.godzillaAction === 'LOCK_BREATH' && <span className="text-cyan-200 font-bold">AIM LOCKED — DRIFT!</span>}
            {hud.godzillaAction === 'RECOVER_BREATH' && <span className="text-amber-300 font-bold">RECOVERING</span>}
            {hud.godzillaAction === 'SLIPPING' && <span className="text-violet-300 font-bold">SLIPPED</span>}
          </div>
        </div>

        {/* Top-right: R32 HP + Camera Switch + Pause */}
        <div
          className="flex items-start gap-2 sm:gap-2.5 pointer-events-auto shrink-0"
          style={{ opacity: Math.min(1, hudOpacity + 0.1) }}
        >
          <div className="flex flex-col items-end w-[108px] sm:w-[136px] pt-0.5">
            <span className="font-mono-hud text-[10px] sm:text-xs font-bold text-white tracking-wider mb-1.5">
              R32 HP: {hud.carHp}
            </span>
            <div className="w-full h-2.5 bg-slate-950/85 border border-slate-500/65 rounded-sm overflow-hidden">
              <div className={`h-full transition-[width] duration-150 ${carHpColor}`} style={{ width: `${carPct}%` }} />
            </div>
            {(hud.currentDriftScore > 0 || hud.totalDriftScore > 0) && (
              <div className="mt-1 text-right font-mono-hud text-[10px] leading-tight">
                {hud.currentDriftScore > 0 ? (
                  <span className="text-sky-300 font-bold">
                    DRIFT +{hud.currentDriftScore} x{hud.driftCombo}
                  </span>
                ) : (
                  <span className="text-slate-300">SCORE {hud.totalDriftScore}</span>
                )}
              </div>
            )}
          </div>

          {hud.cameraMode === 'FIRST_PERSON' && (
            <div className="h-[42px] px-2.5 bg-slate-950/78 border border-slate-500/65 rounded flex items-center gap-2 text-white">
              <div className="flex flex-col items-end leading-none">
                <span className="font-mono-hud text-[7px] text-slate-300 tracking-widest">KM/H</span>
                <span className="font-mono-hud text-sm sm:text-base font-extrabold italic leading-tight">
                  {Math.round(hud.speedKmh)}
                </span>
              </div>
              <div className="h-6 w-px bg-slate-600/70" />
              <div className="flex items-center gap-1">
                {settings.transmission === 'MANUAL' && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      inputRef.current.shiftDownQueued = true;
                    }}
                    aria-label="Shift down"
                    className="w-4 h-6 rounded bg-slate-800/90 border border-slate-500/60 text-[10px] font-bold leading-none text-slate-200 cursor-pointer"
                  >
                    -
                  </button>
                )}
                <div className="flex flex-col items-center leading-none min-w-[20px]">
                  <span className="font-mono-hud text-[6.5px] text-slate-300 tracking-wider">GEAR</span>
                  <span className="font-display text-sm font-black text-amber-300 leading-tight">
                    {hud.gear < 0 ? 'R' : hud.gear === 0 ? 'N' : hud.gear}
                  </span>
                </div>
                {settings.transmission === 'MANUAL' && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      inputRef.current.shiftUpQueued = true;
                    }}
                    aria-label="Shift up"
                    className="w-4 h-6 rounded bg-slate-800/90 border border-slate-500/60 text-[10px] font-bold leading-none text-slate-200 cursor-pointer"
                  >
                    +
                  </button>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onCycleCamera}
            title={`Switch Camera (${cameraLabel})`}
            aria-label={`Switch camera view, current: ${cameraLabel}`}
            className="min-w-[46px] h-[42px] px-2 bg-slate-900/80 hover:bg-slate-800 active:scale-95 border border-slate-500/70 rounded flex flex-col items-center justify-center text-white cursor-pointer transition-transform"
          >
            {cameraIcon}
            <span className="text-[7px] font-mono-hud leading-none mt-0.5 tracking-wider">{cameraLabel}</span>
          </button>

          <button
            type="button"
            onClick={onPause}
            title="Pause"
            className="min-w-[40px] h-[42px] bg-slate-900/80 hover:bg-slate-800 border border-slate-500/70 rounded flex items-center justify-center text-white cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* CENTER TRANSIENT BANNERS (Mission Start / Range Warning) */}
      <div className="pointer-events-none absolute top-[21%] inset-x-0 flex flex-col items-center gap-2">
        {hud.missionBannerTimer > 0 && (
          <div className="bg-slate-950/78 border border-amber-500/70 px-6 py-2 rounded">
            <p className="font-display font-extrabold tracking-[0.2em] text-lg sm:text-2xl text-amber-400">
              TAKE DOWN GODZILLA
            </p>
          </div>
        )}
        {hud.rangeWarningText && (
          <div className="flex items-center gap-2 bg-red-950/85 border border-red-500/80 px-4 py-1.5 rounded">
            <ShieldAlert className="w-4 h-4 text-red-400" />
            <span className="font-display font-bold tracking-[0.14em] text-sm sm:text-base text-red-200">
              {hud.rangeWarningText}
            </span>
          </div>
        )}
      </div>

      {/* RIGHT SIDE: 6 Weapon Controls + Rocket/Grenade Selector (centered cleanly between top bar and pedals) */}
      <div
        className="pointer-events-auto absolute right-4 sm:right-6 top-[64px] bottom-[122px] sm:top-[76px] sm:bottom-[140px] flex flex-col items-end justify-center gap-1.5 sm:gap-2"
        style={{ transform: `scale(${hudScale})`, transformOrigin: 'center right', opacity: hudOpacity }}
      >
        <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
          {weaponDefs.map((def) => {
            const ws = hud.weapons[def.id];
            const info = getWeaponButtonText(def.id, ws, hud.launcherAmmoType);
            const inRange = hud.godzillaInRange[def.id];
            const isCooling = ws.status === 'RELOADING' || ws.status === 'REFILLING';
            const pressed = activeWeapon === def.id;
            return (
              <button
                key={def.id}
                type="button"
                {...bindWeapon(def.id)}
                className={`relative w-[62px] h-[40px] sm:w-[70px] sm:h-[46px] rounded border flex flex-col items-center justify-center transition-transform cursor-pointer ${
                  pressed
                    ? 'bg-slate-800/95 border-amber-400 scale-95 opacity-100'
                    : isCooling
                      ? 'bg-slate-950/80 border-slate-700/80'
                      : ws.outOfRangeFlash > 0
                        ? 'bg-red-950/85 border-red-500'
                        : !inRange
                          ? 'bg-slate-950/60 border-slate-600/45'
                          : 'bg-slate-900/74 border-slate-400/65'
                }`}
              >
                <div className="flex items-center gap-1">
                  {def.icon}
                  <span className="font-mono-hud text-[11px] font-bold text-white leading-none">{info.ammo}</span>
                </div>
                <span className={`text-[7px] sm:text-[7.5px] font-bold tracking-wider leading-none mt-1 ${isCooling ? 'text-amber-400' : !inRange ? 'text-red-300' : 'text-slate-300'}`}>
                  {info.status ?? def.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Small Rocket / Grenade Selector Toggle */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onToggleLauncherAmmo();
          }}
          className="px-3 py-1 bg-slate-900/78 border border-slate-500/60 rounded text-[9px] font-bold tracking-wider text-slate-100 cursor-pointer flex items-center gap-2"
        >
          <span className={hud.launcherAmmoType === 'ROCKET' ? 'text-orange-400' : 'text-slate-400'}>
            RKT:{hud.weapons.LAUNCHER.ammo}
          </span>
          <span className="text-slate-600">|</span>
          <span className={hud.launcherAmmoType === 'GRENADE' ? 'text-lime-400' : 'text-slate-400'}>
            GRN:{hud.weapons.LAUNCHER.secondaryAmmo ?? 0}
          </span>
        </button>
      </div>

      {/* LEFT SIDE: Handbrake Button with generous clearance above wheel */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          setHandbrakePressed(true);
          inputRef.current.handbrake = true;
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          setHandbrakePressed(false);
          inputRef.current.handbrake = false;
        }}
        onPointerCancel={() => {
          setHandbrakePressed(false);
          inputRef.current.handbrake = false;
        }}
        className={`pointer-events-auto absolute left-4 sm:left-6 bottom-[148px] sm:bottom-[168px] w-[70px] h-[38px] rounded border-2 font-display font-bold tracking-wider text-xs transition-transform cursor-pointer ${
          handbrakePressed
            ? 'bg-red-600/95 border-red-300 text-white scale-95'
            : 'bg-slate-900/70 border-red-500/65 text-red-300'
        }`}
        style={{ opacity: handbrakePressed ? 1 : hudOpacity }}
      >
        DRIFT
      </button>

      {/* BOTTOM-LEFT: Interactive Semi-Transparent Steering Wheel */}
      <div
        ref={wheelRef}
        onPointerDown={handleWheelDown}
        onPointerMove={handleWheelMove}
        onPointerUp={handleWheelUp}
        onPointerCancel={handleWheelUp}
        className="pointer-events-auto absolute left-4 sm:left-6 bottom-4 sm:bottom-5 w-[102px] h-[102px] sm:w-[118px] sm:h-[118px] flex items-center justify-center cursor-grab active:cursor-grabbing"
        style={{
          transform: `scale(${hudScale}) rotate(${visualWheelRot}deg)`,
          transformOrigin: 'center center',
          opacity: wheelPointerId.current !== null ? 1 : hudOpacity,
        }}
      >
        <svg viewBox="0 0 120 120" className="w-full h-full drop-shadow-[0_4px_12px_rgba(0,0,0,0.75)]">
          {/* Outer grip rim */}
          <circle cx="60" cy="60" r="50" fill="none" stroke="#1e293b" strokeWidth="14" />
          <circle cx="60" cy="60" r="50" fill="none" stroke="#64748b" strokeWidth="2.5" strokeDasharray="314" />
          {/* Top center red motorsport stripe */}
          <rect x="57" y="4" width="6" height="12" rx="1" fill="#ef4444" />
          {/* 3-spoke GT-R style hub */}
          <path d="M 14 58 L 106 58 L 106 66 L 14 66 Z" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
          <path d="M 55 62 L 65 62 L 68 106 L 52 106 Z" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="19" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
          <text x="60" y="63" textAnchor="middle" fill="#e2e8f0" fontSize="9" fontWeight="bold" fontFamily="Barlow Condensed, sans-serif">
            GT-R
          </text>
        </svg>
      </div>

      {/* BOTTOM-CENTER: Circular Speedometer + Digital Gear + Circular RPM Tachometer (hidden in FIRST_PERSON so 3D BNR32 wheel & cluster remain unobstructed!) */}
      {hud.cameraMode !== 'FIRST_PERSON' && (
        <div className="absolute bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2">
          <Gauges
            speedKmh={hud.speedKmh}
            rpm={hud.rpm}
            gear={hud.gear}
            damageStage={hud.damageStage}
            transmission={settings.transmission}
            onShiftUp={() => {
              inputRef.current.shiftUpQueued = true;
            }}
            onShiftDown={() => {
              inputRef.current.shiftDownQueued = true;
            }}
            scale={hudScale}
            opacity={hudOpacity}
          />
        </div>
      )}

      {/* BOTTOM-RIGHT: Two Realistic Pedals — Brake (Left) & Accelerator (Right), NO clutch! */}
      <div
        className="pointer-events-auto absolute right-4 sm:right-6 bottom-4 sm:bottom-5 flex items-end gap-3.5"
        style={{ transform: `scale(${hudScale})`, transformOrigin: 'bottom right' }}
      >
        {/* Brake Pedal */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            setBrakePressed(true);
            inputRef.current.brake = 1;
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            setBrakePressed(false);
            inputRef.current.brake = 0;
          }}
          onPointerCancel={() => {
            setBrakePressed(false);
            inputRef.current.brake = 0;
          }}
          className={`w-[52px] h-[72px] sm:w-[60px] sm:h-[82px] rounded-lg border-2 flex flex-col items-center justify-between py-2 transition-transform cursor-pointer ${
            brakePressed
              ? 'bg-red-700/85 border-red-300 scale-95 translate-y-1 opacity-100'
              : 'bg-slate-800/72 border-slate-400/70'
          }`}
          style={{ opacity: brakePressed ? 1 : hudOpacity }}
          aria-label="Brake pedal"
        >
          <div className="grid grid-cols-2 gap-1.5 mt-1">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} className="w-2.5 h-2.5 rounded-full bg-slate-950/75" />
            ))}
          </div>
          <span className="text-[8px] font-bold tracking-widest text-red-200">BRAKE</span>
        </button>

        {/* Accelerator Pedal */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            setGasPressed(true);
            inputRef.current.throttle = 1;
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            setGasPressed(false);
            inputRef.current.throttle = 0;
          }}
          onPointerCancel={() => {
            setGasPressed(false);
            inputRef.current.throttle = 0;
          }}
          className={`w-[52px] h-[94px] sm:w-[60px] sm:h-[108px] rounded-lg border-2 flex flex-col items-center justify-between py-2 transition-transform cursor-pointer ${
            gasPressed
              ? 'bg-sky-600/85 border-sky-200 scale-95 translate-y-1 opacity-100'
              : 'bg-slate-800/72 border-slate-400/70'
          }`}
          style={{ opacity: gasPressed ? 1 : hudOpacity }}
          aria-label="Accelerator pedal"
        >
          <div className="grid grid-cols-2 gap-1.5 mt-1">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <span key={i} className="w-2.5 h-2.5 rounded-full bg-slate-950/75" />
            ))}
          </div>
          <span className="text-[8px] font-bold tracking-widest text-sky-100">GAS</span>
        </button>
      </div>
    </div>
  );
}
