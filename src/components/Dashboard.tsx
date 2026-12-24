import { useEffect, useState } from 'react';

interface DashboardProps {
  onPlay: () => void;
  onSettings: () => void;
  onCredits: () => void;
}

const SLIDE_INTERVAL_MS = 10000; // 10 seconds per slide

export function Dashboard({ onPlay, onSettings, onCredits }: DashboardProps) {
  const [activeSlide, setActiveSlide] = useState<0 | 1>(0); // 0 = R32 car, 1 = Godzilla eyes

  // Clean looping slideshow: R32 -> 10s -> Godzilla -> 10s -> R32
  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev === 0 ? 1 : 0));
    }, SLIDE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, []);

  const showGodzilla = activeSlide === 1;

  return (
    <div className="relative w-full h-full overflow-hidden bg-black flex items-center justify-center">
      {/* Shared 16:9 stage keeps R32 taillight pairs (26.34%/73.49%, 46.41% Y)
          and Godzilla's eyes (26.31%/73.44%, 46.23% Y) locked to identical screen coordinates */}
      <div
        className="relative shrink-0 overflow-hidden"
        style={{
          width: 'min(100vw, 177.7778vh)',
          height: 'min(100vh, 56.25vw)',
        }}
      >
        {/* SLIDE 1: Original untouched Nissan Skyline GT-R R32 photograph (1920x1080) */}
        <img
          src="/assets/aistudio/image_74013faf.png"
          alt="Nissan Skyline GT-R R32"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full block transition-opacity duration-700 ease-in-out"
          style={{
            opacity: showGodzilla ? 0 : 1,
          }}
        />

        {/* SLIDE 2: Exact Godzilla eyes photograph (444x450), undistorted & mathematically eye-aligned */}
        <img
          src="/assets/aistudio/image_d07a19c6.png"
          alt="Godzilla eyes"
          referrerPolicy="no-referrer"
          className="absolute max-w-none block pointer-events-none transition-opacity duration-700 ease-in-out"
          style={{
            width: '107.35%',
            height: 'auto',
            left: '-3.64%',
            top: '-44.50%',
            opacity: showGodzilla ? 1 : 0,
            WebkitMaskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0) 29%, rgba(0,0,0,1) 35%, rgba(0,0,0,1) 64%, rgba(0,0,0,0) 70%)',
            maskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0) 29%, rgba(0,0,0,1) 35%, rgba(0,0,0,1) 64%, rgba(0,0,0,0) 70%)',
          }}
        />
      </div>

      {/* Clean edge scrims keep title & buttons sharp while leaving the center completely unobstructed */}
      <div
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            'linear-gradient(to bottom, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0) 24%, rgba(0,0,0,0) 74%, rgba(0,0,0,0.88) 100%)',
        }}
      />

      {/* Spacious, uncluttered dashboard layout: title top, clean visual center, 3 proportional buttons bottom */}
      <div className="absolute inset-0 z-20 flex flex-col items-center justify-between px-6 py-5 sm:py-7 md:py-9 pointer-events-none">
        <header className="text-center">
          <h1
            className="font-display font-extrabold tracking-[0.2em] text-white text-2xl sm:text-4xl md:text-5xl lg:text-6xl leading-none drop-shadow-[0_4px_20px_rgba(0,0,0,0.95)]"
            style={{ textWrap: 'balance' }}
          >
            GODZILLA <span className="text-red-500">VS</span> GODZILLA
          </h1>
        </header>

        <nav className="pointer-events-auto flex items-center justify-center gap-3 sm:gap-5 md:gap-7">
          <button
            type="button"
            onClick={onPlay}
            className="min-w-[108px] sm:min-w-[132px] md:min-w-[152px] h-[42px] sm:h-[46px] md:h-[50px] px-6 sm:px-8 bg-red-600 hover:bg-red-500 active:scale-[0.97] text-white font-display font-bold text-base sm:text-lg md:text-xl tracking-[0.18em] rounded-md shadow-[0_0_24px_rgba(220,38,38,0.42)] transition-all cursor-pointer whitespace-nowrap"
          >
            PLAY
          </button>
          <button
            type="button"
            onClick={onSettings}
            className="min-w-[108px] sm:min-w-[132px] md:min-w-[152px] h-[42px] sm:h-[46px] md:h-[50px] px-5 sm:px-7 bg-zinc-950/78 hover:bg-zinc-900/92 active:scale-[0.97] text-zinc-100 border border-zinc-600/75 font-display font-semibold text-sm sm:text-base md:text-lg tracking-[0.16em] rounded-md transition-all cursor-pointer whitespace-nowrap"
          >
            SETTINGS
          </button>
          <button
            type="button"
            onClick={onCredits}
            className="min-w-[108px] sm:min-w-[132px] md:min-w-[152px] h-[42px] sm:h-[46px] md:h-[50px] px-5 sm:px-7 bg-zinc-950/78 hover:bg-zinc-900/92 active:scale-[0.97] text-zinc-100 border border-zinc-600/75 font-display font-semibold text-sm sm:text-base md:text-lg tracking-[0.16em] rounded-md transition-all cursor-pointer whitespace-nowrap"
          >
            CREDITS
          </button>
        </nav>
      </div>
    </div>
  );
}
