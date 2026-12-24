import type { TransmissionMode } from '../game/types';

interface GaugesProps {
  speedKmh: number;
  rpm: number;
  gear: number;
  damageStage: 0 | 1 | 2 | 3 | 4;
  transmission: TransmissionMode;
  onShiftUp: () => void;
  onShiftDown: () => void;
  scale: number;
  opacity: number;
}

export function Gauges({
  speedKmh,
  rpm,
  gear,
  damageStage,
  transmission,
  onShiftUp,
  onShiftDown,
  scale,
  opacity,
}: GaugesProps) {
  // Needle sweeps from -130deg (0) to +130deg (max)
  const clampedSpeed = Math.max(0, Math.min(240, speedKmh));
  const speedDeg = -130 + (clampedSpeed / 240) * 260;

  const clampedRpm = Math.max(0, Math.min(9000, rpm));
  const rpmDeg = -130 + (clampedRpm / 9000) * 260;
  const nearRedline = rpm >= 7300;
  const severeDamage = damageStage >= 3;

  return (
    <div
      className="flex items-end gap-2 sm:gap-3.5 select-none pointer-events-auto"
      style={{ transform: `scale(${scale})`, transformOrigin: 'bottom center', opacity }}
    >
      {/* Left Circular Gauge: Speedometer (0 - 240 km/h) */}
      <div className="relative w-[68px] h-[68px] sm:w-[82px] sm:h-[82px] rounded-full bg-slate-950/85 border-2 border-slate-500/80 shadow-[0_0_16px_rgba(56,189,248,0.18)]">
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(56,189,248,0.2)" strokeWidth="2" />
          {[0, 40, 80, 120, 160, 200, 240].map((v) => {
            const ang = ((-130 + (v / 240) * 260 - 90) * Math.PI) / 180;
            const x1 = 50 + Math.cos(ang) * 35;
            const y1 = 50 + Math.sin(ang) * 35;
            const x2 = 50 + Math.cos(ang) * 43;
            const y2 = 50 + Math.sin(ang) * 43;
            const tx = 50 + Math.cos(ang) * 26;
            const ty = 50 + Math.sin(ang) * 26;
            return (
              <g key={v}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#e2e8f0" strokeWidth="1.8" />
                <text x={tx} y={ty + 2.5} textAnchor="middle" fill="#cbd5e1" fontSize="6.5" fontFamily="JetBrains Mono, monospace">
                  {v}
                </text>
              </g>
            );
          })}
          {/* Needle */}
          <g transform={`rotate(${speedDeg} 50 50)`}>
            <line x1="50" y1="54" x2="50" y2="14" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
          </g>
          <circle cx="50" cy="50" r="4.5" fill="#94a3b8" />
        </svg>
        <div className="absolute inset-x-0 bottom-[14px] text-center pointer-events-none">
          <div className="font-mono-hud text-xs sm:text-sm font-bold text-white leading-none">{clampedSpeed}</div>
          <div className="text-[7px] sm:text-[8px] text-sky-300 tracking-wider leading-none mt-0.5">km/h</div>
        </div>
      </div>

      {/* Center Digital Gear Readout + Manual Shift Controls */}
      <div className="flex flex-col items-center gap-1 mb-0.5">
        {transmission === 'MANUAL' && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onShiftUp();
            }}
            className="w-9 h-7 bg-slate-900/90 active:bg-sky-600 border border-slate-500/80 rounded text-[11px] font-bold text-sky-300 cursor-pointer"
          >
            +
          </button>
        )}
        <div
          className={`w-10 h-11 sm:w-11 sm:h-12 rounded border flex flex-col items-center justify-center bg-slate-950/92 ${
            severeDamage
              ? 'border-red-500 shadow-[0_0_12px_rgba(239,68,68,0.55)]'
              : nearRedline
                ? 'border-amber-400'
                : 'border-slate-500/80'
          }`}
        >
          <span className="text-[7px] text-slate-400 tracking-widest leading-none">GEAR</span>
          <span className={`font-mono-hud text-xl sm:text-2xl font-bold leading-none mt-0.5 ${gear === -1 ? 'text-amber-400' : nearRedline ? 'text-red-400' : 'text-white'}`}>
            {gear === -1 ? 'R' : gear}
          </span>
        </div>
        {severeDamage && (
          <span className="text-[8px] font-bold tracking-wider text-red-400 leading-none">WARN</span>
        )}
        {transmission === 'MANUAL' && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onShiftDown();
            }}
            className="w-9 h-7 bg-slate-900/90 active:bg-sky-600 border border-slate-500/80 rounded text-[11px] font-bold text-sky-300 cursor-pointer"
          >
            -
          </button>
        )}
      </div>

      {/* Right Circular Gauge: RPM Tachometer (with redline zone) */}
      <div className={`relative w-[68px] h-[68px] sm:w-[82px] sm:h-[82px] rounded-full bg-slate-950/85 border-2 ${severeDamage ? 'border-red-500/90' : 'border-slate-500/80'} shadow-[0_0_16px_rgba(56,189,248,0.16)]`}>
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="2" />
          {/* Redline arc (7000..9000 RPM) */}
          <path
            d="M 80 28 A 38 38 0 0 1 83 72"
            fill="none"
            stroke="#ef4444"
            strokeWidth="4.5"
            strokeLinecap="round"
            opacity="0.88"
          />
          {[0, 2, 4, 6, 8].map((v) => {
            const ang = ((-130 + ((v * 1000) / 9000) * 260 - 90) * Math.PI) / 180;
            const x1 = 50 + Math.cos(ang) * 35;
            const y1 = 50 + Math.sin(ang) * 35;
            const x2 = 50 + Math.cos(ang) * 43;
            const y2 = 50 + Math.sin(ang) * 43;
            const tx = 50 + Math.cos(ang) * 26;
            const ty = 50 + Math.sin(ang) * 26;
            return (
              <g key={v}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={v >= 7 ? '#ef4444' : '#e2e8f0'} strokeWidth="1.8" />
                <text x={tx} y={ty + 2.5} textAnchor="middle" fill={v >= 7 ? '#fca5a5' : '#cbd5e1'} fontSize="7" fontFamily="JetBrains Mono, monospace">
                  {v}
                </text>
              </g>
            );
          })}
          {/* Needle */}
          <g transform={`rotate(${rpmDeg} 50 50)`}>
            <line x1="50" y1="54" x2="50" y2="14" stroke={nearRedline ? '#ef4444' : '#f8fafc'} strokeWidth="2.5" strokeLinecap="round" />
          </g>
          <circle cx="50" cy="50" r="4.5" fill="#94a3b8" />
        </svg>
        <div className="absolute inset-x-0 bottom-[14px] text-center pointer-events-none">
          <div className="font-mono-hud text-[10px] sm:text-xs font-bold text-slate-100 leading-none">{(rpm / 1000).toFixed(1)}k</div>
          <div className="text-[7px] sm:text-[8px] text-red-400 tracking-wider leading-none mt-0.5">RPM</div>
        </div>
      </div>
    </div>
  );
}
