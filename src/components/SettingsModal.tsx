import type { GameSettings } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
  closeLabel?: string;
}

export function SettingsModal({
  settings,
  onChange,
  onClose,
  closeLabel = 'BACK',
}: SettingsModalProps) {
  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-4">
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-zinc-950 border border-zinc-700 rounded-lg p-6 sm:p-7 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4 mb-5">
          <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-[0.16em] text-white">
            SETTINGS
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 bg-red-600 hover:bg-red-500 text-white font-display font-bold tracking-[0.14em] text-sm rounded cursor-pointer"
          >
            {closeLabel}
          </button>
        </div>

        <div className="space-y-5">
          {/* Transmission Selector */}
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-semibold tracking-wider text-zinc-200">TRANSMISSION</span>
            <div className="flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-700 rounded-md">
              {(['AUTO', 'MANUAL'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => update('transmission', mode)}
                  className={`min-h-[36px] px-4 text-xs font-bold tracking-wider rounded cursor-pointer transition-colors ${
                    settings.transmission === mode
                      ? 'bg-red-600 text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {mode === 'AUTO' ? 'AUTOMATIC' : 'MANUAL'}
                </button>
              ))}
            </div>
          </div>

          {/* Sliders */}
          <SettingSlider
            label="STEERING SENSITIVITY"
            value={settings.steeringSensitivity}
            min={0.4}
            max={2.0}
            step={0.05}
            display={`${settings.steeringSensitivity.toFixed(2)}x`}
            onChange={(v) => update('steeringSensitivity', v)}
          />
          <SettingSlider
            label="HUD SIZE"
            value={settings.hudSize}
            min={0.75}
            max={1.25}
            step={0.05}
            display={`${Math.round(settings.hudSize * 100)}%`}
            onChange={(v) => update('hudSize', v)}
          />
          <SettingSlider
            label="HUD OPACITY"
            value={settings.hudOpacity}
            min={0.35}
            max={1.0}
            step={0.05}
            display={`${Math.round(settings.hudOpacity * 100)}%`}
            onChange={(v) => update('hudOpacity', v)}
          />
          <SettingSlider
            label="SOUND EFFECTS VOLUME"
            value={settings.sfxVolume}
            min={0}
            max={1.0}
            step={0.05}
            display={`${Math.round(settings.sfxVolume * 100)}%`}
            onChange={(v) => update('sfxVolume', v)}
          />
          <SettingSlider
            label="MUSIC VOLUME"
            value={settings.musicVolume}
            min={0}
            max={1.0}
            step={0.05}
            display={`${Math.round(settings.musicVolume * 100)}%`}
            onChange={(v) => update('musicVolume', v)}
          />
        </div>

        <p className="mt-5 pt-3 border-t border-zinc-800 text-[11px] text-zinc-400 font-mono-hud">
          Desktop Keys: WASD / Arrows Drive · Space Drift · 1-6 Weapons · R Switch RKT/GRN · C Camera · Q/E Shift
        </p>
      </div>
    </div>
  );
}

function SettingSlider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs tracking-wider">
        <span className="text-zinc-300 font-semibold">{label}</span>
        <span className="font-mono-hud text-sky-400 font-bold">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-2 bg-zinc-800 rounded-lg accent-red-500 cursor-pointer"
      />
    </div>
  );
}
