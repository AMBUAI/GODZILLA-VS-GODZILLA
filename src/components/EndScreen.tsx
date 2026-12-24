import type { HudSnapshot } from '../game/types';

interface EndScreenProps {
  outcome: 'GAME_OVER' | 'VICTORY';
  hud: HudSnapshot;
  onRestart: () => void;
  onDashboard: () => void;
}

export function EndScreen({ outcome, hud, onRestart, onDashboard }: EndScreenProps) {
  const isWin = outcome === 'VICTORY';

  return (
    <div className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-zinc-950 border border-zinc-700 rounded-lg p-6 text-center shadow-2xl">
        <h2
          className={`font-display font-extrabold text-4xl sm:text-5xl tracking-[0.16em] ${
            isWin ? 'text-sky-400' : 'text-red-500'
          }`}
        >
          {isWin ? 'GODZILLA DEFEATED' : 'R32 DESTROYED'}
        </h2>
        <p className="text-xs tracking-[0.14em] text-zinc-400 mt-1.5 mb-5">
          {isWin ? 'AIRPORT SECURED — RUN COMPLETE' : 'RUN ENDED — NO CONTINUES'}
        </p>

        <div className="grid grid-cols-2 gap-3 text-left mb-6 border-y border-zinc-800 py-4 font-mono-hud text-xs">
          <div>
            <div className="text-zinc-500 text-[10px]">TIME</div>
            <div className="text-white text-base font-bold">{hud.runTimeSec.toFixed(1)}s</div>
          </div>
          <div>
            <div className="text-zinc-500 text-[10px]">DAMAGE DEALT</div>
            <div className="text-white text-base font-bold">{hud.damageDealt} HP</div>
          </div>
          <div>
            <div className="text-zinc-500 text-[10px]">DRIFT SCORE</div>
            <div className="text-sky-400 text-base font-bold">{hud.totalDriftScore}</div>
          </div>
          <div>
            <div className="text-zinc-500 text-[10px]">DESTRUCTION</div>
            <div className="text-amber-400 text-base font-bold">{hud.propsDestroyed + hud.aircraftDestroyed}</div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onRestart}
            className="min-h-[46px] px-7 bg-red-600 hover:bg-red-500 text-white font-display font-bold text-lg tracking-[0.16em] rounded cursor-pointer"
          >
            NEW RUN
          </button>
          <button
            type="button"
            onClick={onDashboard}
            className="min-h-[46px] px-6 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-600 font-display font-semibold text-lg tracking-[0.14em] rounded cursor-pointer"
          >
            MENU
          </button>
        </div>
      </div>
    </div>
  );
}
