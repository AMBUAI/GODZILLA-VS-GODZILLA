import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import cinema1954Art from '../assets/images/credits_1954_cinema_1797967304151.jpg';
import storm2019Art from '../assets/images/credits_2019_storm_1797967265464.jpg';
import collisionAirportArt from '../assets/images/credits_collision_airport_1797967264977.jpg';

interface CreditsModalProps {
  onClose: () => void;
}

type ChapterId = 'R32' | 'TOHO_1954' | 'LEGENDARY_2019' | 'COLLISION';

const CHAPTERS: Array<{ id: ChapterId; code: string; label: string; accent: string }> = [
  { id: 'R32', code: '01', label: 'R32 GT-R', accent: 'border-red-500 text-red-400' },
  { id: 'TOHO_1954', code: '02', label: '1954 ORIGIN', accent: 'border-zinc-200 text-zinc-100' },
  { id: 'LEGENDARY_2019', code: '03', label: '2019 MONSTER', accent: 'border-sky-400 text-sky-300' },
  { id: 'COLLISION', code: '04', label: 'THE COLLISION', accent: 'border-cyan-300 text-cyan-200' },
];

const LEGACY_EFFECTS_DESIGNERS = [
  'Lindsay Macgowan',
  'Darnell Isom',
  'Simon Webber',
  'Luca Nemolato',
  'Glenn Hanz',
  'Scott Patton',
  'Jim Charmatz',
  'Trevor Hensley',
];

const VFX_STUDIOS = ['MPC', 'DNEG', 'Method Studios', 'Rodeo FX', 'Ollin VFX'];

export function CreditsModal({ onClose }: CreditsModalProps) {
  const [activeChapter, setActiveChapter] = useState<ChapterId>('R32');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const chapterIndex = CHAPTERS.findIndex((c) => c.id === activeChapter);

  const goToChapter = (id: ChapterId) => {
    setActiveChapter(id);
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Keyboard support: Escape closes back to dashboard, Left/Right steps chapters
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && chapterIndex < CHAPTERS.length - 1) {
        goToChapter(CHAPTERS[chapterIndex + 1].id);
      } else if (e.key === 'ArrowLeft' && chapterIndex > 0) {
        goToChapter(CHAPTERS[chapterIndex - 1].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chapterIndex, onClose]);

  const prevChapter = chapterIndex > 0 ? CHAPTERS[chapterIndex - 1] : null;
  const nextChapter = chapterIndex < CHAPTERS.length - 1 ? CHAPTERS[chapterIndex + 1] : null;

  return (
    <div className="fixed inset-0 z-50 bg-[#04070d] text-zinc-100 flex flex-col overflow-hidden">
      {/* Subtle rainy night ambient glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          background:
            activeChapter === 'R32'
              ? 'radial-gradient(ellipse at 50% 0%, rgba(220,38,38,0.14) 0%, rgba(4,7,13,0) 60%)'
              : activeChapter === 'TOHO_1954'
                ? 'radial-gradient(ellipse at 50% 0%, rgba(228,228,231,0.10) 0%, rgba(4,7,13,0) 62%)'
                : 'radial-gradient(ellipse at 50% 0%, rgba(56,189,248,0.16) 0%, rgba(4,7,13,0) 62%)',
        }}
      />

      {/* Sticky Top Chapter Navigation Bar */}
      <header className="relative z-20 shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 h-[54px] sm:h-[60px] bg-black/80 border-b border-zinc-800/90 backdrop-blur-sm">
        <div className="hidden md:flex items-baseline gap-2 shrink-0">
          <span className="font-display font-extrabold tracking-[0.2em] text-base text-white">
            GODZILLA <span className="text-red-500">VS</span> GODZILLA
          </span>
          <span className="text-[10px] font-mono-hud tracking-[0.2em] text-zinc-500">LEGACY</span>
        </div>

        <nav className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar py-1">
          {CHAPTERS.map((ch) => {
            const isActive = ch.id === activeChapter;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => goToChapter(ch.id)}
                className={`px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-display font-bold tracking-[0.14em] whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? ch.accent
                    : 'border-transparent text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <span className="font-mono-hud text-[9px] mr-1 opacity-70">{ch.code}</span>
                {ch.label}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onClose}
          className="shrink-0 flex items-center gap-1.5 h-[36px] px-3.5 sm:px-4 bg-zinc-900 hover:bg-red-600 border border-zinc-700 hover:border-red-500 text-zinc-100 font-display font-bold text-xs sm:text-sm tracking-[0.16em] rounded transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          BACK
        </button>
      </header>

      {/* Internally Scrollable Chapter Content Stage */}
      <main
        ref={scrollRef}
        className="credits-scroll relative z-10 flex-1 overflow-y-auto overflow-x-hidden scroll-smooth"
      >
        <div
          key={activeChapter}
          className="credits-chapter-enter max-w-5xl mx-auto px-5 sm:px-8 py-6 sm:py-10 pb-14"
        >
          {activeChapter === 'R32' && <ChapterR32 />}
          {activeChapter === 'TOHO_1954' && <ChapterToho1954 />}
          {activeChapter === 'LEGENDARY_2019' && <ChapterLegendary2019 />}
          {activeChapter === 'COLLISION' && <ChapterCollision />}

          {/* Chapter Step Navigation Footer */}
          <footer className="mt-10 pt-6 border-t border-zinc-800/80 flex items-center justify-between gap-4">
            {prevChapter ? (
              <button
                type="button"
                onClick={() => goToChapter(prevChapter.id)}
                className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors cursor-pointer group"
              >
                <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
                <div className="text-left">
                  <div className="text-[9px] font-mono-hud tracking-[0.2em] text-zinc-500">PREVIOUS</div>
                  <div className="font-display font-bold text-sm sm:text-base tracking-[0.14em]">
                    {prevChapter.code} · {prevChapter.label}
                  </div>
                </div>
              </button>
            ) : (
              <div />
            )}

            <span className="font-mono-hud text-[10px] tracking-[0.2em] text-zinc-600 hidden sm:block">
              CHAPTER {chapterIndex + 1} / {CHAPTERS.length}
            </span>

            {nextChapter ? (
              <button
                type="button"
                onClick={() => goToChapter(nextChapter.id)}
                className="flex items-center gap-2 text-zinc-300 hover:text-sky-300 transition-colors cursor-pointer group"
              >
                <div className="text-right">
                  <div className="text-[9px] font-mono-hud tracking-[0.2em] text-zinc-500">NEXT</div>
                  <div className="font-display font-bold text-sm sm:text-base tracking-[0.14em]">
                    {nextChapter.code} · {nextChapter.label}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 bg-red-600 hover:bg-red-500 text-white font-display font-bold text-sm tracking-[0.16em] rounded transition-colors cursor-pointer"
              >
                RETURN TO DASHBOARD
              </button>
            )}
          </footer>
        </div>
      </main>
    </div>
  );
}

/* ============================================================
   CHAPTER 1 — THE GODZILLA CAR: NISSAN SKYLINE GT-R R32
   ============================================================ */
function ChapterR32() {
  return (
    <article className="space-y-8">
      {/* Hero Photograph */}
      <div className="relative w-full aspect-[16/9] max-h-[340px] rounded-lg overflow-hidden bg-black border border-zinc-800/80 shadow-2xl">
        <img
          src="/assets/aistudio/image_74013faf.png"
          alt="Nissan Skyline GT-R R32 rear quad circular taillights"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, rgba(4,7,13,0.96) 0%, rgba(4,7,13,0.35) 45%, rgba(4,7,13,0.18) 100%)',
          }}
        />
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
          <p className="font-mono-hud text-[10px] sm:text-xs tracking-[0.26em] text-red-400 uppercase mb-1">
            Chapter 01 · The Godzilla Car
          </p>
          <h2 className="font-display font-extrabold text-3xl sm:text-5xl tracking-[0.1em] text-white leading-none">
            NISSAN SKYLINE GT-R R32
          </h2>
          <p className="font-mono-hud text-xs sm:text-sm tracking-[0.18em] text-zinc-300 mt-2">
            1989 – 1994 · AUTOMOTIVE &amp; MOTORSPORT LEGACY
          </p>
        </div>
      </div>

      {/* Key Engineering Specs Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-zinc-800/90">
        <SpecItem label="PRODUCTION" value="1989 – 1994" accent="text-red-400" />
        <SpecItem label="ENGINE" value="RB26DETT 2.6L" accent="text-white" />
        <SpecItem label="DRIVETRAIN" value="ATTESA E-TS AWD" accent="text-white" />
        <SpecItem label="STEERING" value="SUPER-HICAS 4WS" accent="text-white" />
      </div>

      {/* History */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8">
        <div className="md:col-span-7 space-y-4">
          <h3 className="font-display font-bold text-xl sm:text-2xl tracking-[0.14em] text-white border-l-2 border-red-500 pl-3">
            ITS HISTORY
          </h3>
          <ul className="space-y-2.5 text-sm sm:text-[15px] text-zinc-300 leading-relaxed list-disc pl-5 marker:text-red-500">
            <li>Introduced in 1989, reviving the GT-R nameplate after a 16-year absence.</li>
            <li>Developed with advanced ATTESA E-TS all-wheel drive and Super-HICAS four-wheel steering.</li>
            <li>Powered by the twin-turbocharged RB26DETT 2.6-litre inline-six engine.</li>
            <li>Engineered from the ground up with motorsport competition in mind.</li>
            <li>Dominated touring-car racing, including remarkable championship success in Australia.</li>
            <li>Became one of the most influential Japanese performance cars ever produced.</li>
          </ul>
        </div>

        <aside className="md:col-span-5 flex flex-col justify-center bg-zinc-950/75 border-l-2 border-red-500/80 p-5 rounded-r-md space-y-2">
          <p className="font-mono-hud text-[10px] tracking-[0.22em] text-red-400">
            ORIGIN OF THE NICKNAME
          </p>
          <p className="text-sm text-zinc-200 leading-relaxed">
            The nickname <strong className="text-white">&ldquo;Godzilla&rdquo;</strong> was coined by{' '}
            <strong className="text-white">Australian motorsport media</strong> in response to the R32&rsquo;s
            overwhelming dominance in touring-car racing — it was never an official Nissan model name.
          </p>
        </aside>
      </section>

      {/* People & Organizations */}
      <section className="space-y-4">
        <h3 className="font-display font-bold text-xl sm:text-2xl tracking-[0.14em] text-white border-l-2 border-red-500 pl-3">
          THE PEOPLE &amp; ORGANISATIONS BEHIND THE CAR
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <CreatorCard
            name="Naganori Ito"
            nativeName="伊藤修令"
            role="Chief Engineer & Development Leader"
            description="Led development of the R32 Skyline from the beginning, guiding the engineering vision that revived the GT-R."
            accent="red"
          />
          <CreatorCard
            name="Shinichiro Sakurai"
            nativeName="櫻井眞一郎"
            role="Skyline Engineering Legacy"
            description="One of the most influential figures in Skyline history, establishing the engineering legacy that helped shape the R32."
            accent="red"
          />
          <CreatorCard
            name="Nissan Motor Corporation"
            role="Manufacturer"
            description="The Japanese automaker responsible for producing the Skyline GT-R R32."
            accent="red"
          />
          <CreatorCard
            name="Nissan Motorsport / NISMO"
            role="Motorsport Engineering & Competition"
            description="The motorsport engineering and racing programme behind the GT-R’s competition legacy."
            accent="red"
          />
        </div>
      </section>

      {/* Game Visual Reference */}
      <figure className="space-y-2 pt-2">
        <img
          src="/assets/aistudio/image_21afae12.png"
          alt="Nissan Skyline GT-R R32 pixel-art game visual reference sheet"
          referrerPolicy="no-referrer"
          className="w-full rounded-md border border-zinc-800/80 opacity-90"
        />
        <figcaption className="text-[11px] font-mono-hud text-zinc-500 tracking-wide">
          Game visual reference sheet — pixel-art adaptation of the R32 silhouette and cockpit.
        </figcaption>
      </figure>
    </article>
  );
}

/* ============================================================
   CHAPTER 2 — TOHO'S ORIGINAL MONSTER (1954)
   ============================================================ */
function ChapterToho1954() {
  return (
    <article className="space-y-8">
      {/* Vintage Monochrome Cinema Banner */}
      <div className="relative w-full aspect-[16/9] max-h-[340px] rounded-lg overflow-hidden bg-black border border-zinc-700/70 shadow-2xl">
        <img
          src={cinema1954Art}
          alt="Monochrome cinema tribute silhouette in mist and searchlights"
          className="w-full h-full object-cover object-center grayscale contrast-110"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, rgba(4,7,13,0.96) 0%, rgba(4,7,13,0.38) 50%, rgba(4,7,13,0.22) 100%)',
          }}
        />
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
          <p className="font-mono-hud text-[10px] sm:text-xs tracking-[0.26em] text-zinc-300 uppercase mb-1">
            Chapter 02 · The King of the Monsters
          </p>
          <h2 className="font-display font-extrabold text-3xl sm:text-5xl tracking-[0.12em] text-white leading-none">
            GODZILLA (1954)
          </h2>
          <p className="font-mono-hud text-xs sm:text-sm tracking-[0.18em] text-zinc-400 mt-2">
            TOHO&rsquo;S ORIGINAL MONSTER · JAPANESE CINEMA HERITAGE
          </p>
        </div>
      </div>

      <p className="text-[11px] font-mono-hud text-zinc-500 -mt-5">
        Banner artwork above is an atmospheric tribute illustration inspired by classic 1954 monochrome cinema — not an archival film still or creator photograph.
      </p>

      {/* Origin History */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8">
        <div className="md:col-span-7 space-y-4">
          <h3 className="font-display font-bold text-xl sm:text-2xl tracking-[0.14em] text-zinc-100 border-l-2 border-zinc-300 pl-3">
            ORIGINS &amp; CULTURAL LEGACY
          </h3>
          <ul className="space-y-2.5 text-sm sm:text-[15px] text-zinc-300 leading-relaxed list-disc pl-5 marker:text-zinc-400">
            <li>First appeared in the 1954 Japanese film <em>GODZILLA</em>, produced by Toho.</li>
            <li>Created during the post-war era with themes rooted in nuclear destruction, fear, and humanity&rsquo;s relationship with destructive power.</li>
            <li>Became one of the most recognisable monsters in world cinema history.</li>
            <li>Launched an enduring film franchise spanning generations and diverse cinematic interpretations while preserving its iconic identity.</li>
          </ul>
        </div>

        <aside className="md:col-span-5 flex flex-col justify-center bg-zinc-950/75 border-l-2 border-zinc-400/80 p-5 rounded-r-md space-y-2">
          <p className="font-mono-hud text-[10px] tracking-[0.22em] text-zinc-300">
            HISTORICAL DISTINCTION
          </p>
          <p className="text-sm text-zinc-300 leading-relaxed">
            This chapter honors the original <strong className="text-white">1954 Toho creators</strong> who
            conceived and pioneered Godzilla. The modern visual design appearing as the enemy in this game
            is covered separately in Chapter 03.
          </p>
        </aside>
      </section>

      {/* Original Creators */}
      <section className="space-y-4">
        <h3 className="font-display font-bold text-xl sm:text-2xl tracking-[0.14em] text-zinc-100 border-l-2 border-zinc-300 pl-3">
          THE ORIGINAL CREATORS (1954)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <CreatorCard
            name="Tomoyuki Tanaka"
            role="Producer"
            description="Conceived and initiated the original 1954 Godzilla film project at Toho."
            accent="silver"
          />
          <CreatorCard
            name="Ishiro Honda"
            role="Director"
            description="Directed the original 1954 Godzilla film and helped establish the monster’s cinematic identity and gravity."
            accent="silver"
          />
          <CreatorCard
            name="Eiji Tsuburaya"
            role="Special-Effects Director"
            description="Pioneered the practical monster-effects techniques that brought Godzilla to life on screen."
            accent="silver"
          />
          <CreatorCard
            name="Shigeru Kayama"
            role="Screenwriter"
            description="Associated with crafting the original Godzilla story that laid the foundation for the film."
            accent="silver"
          />
        </div>
      </section>
    </article>
  );
}

/* ============================================================
   CHAPTER 3 — LEGENDARY PICTURES (2019)
   ============================================================ */
function ChapterLegendary2019() {
  return (
    <article className="space-y-8">
      {/* Storm Blue Banner */}
      <div className="relative w-full aspect-[16/9] max-h-[340px] rounded-lg overflow-hidden bg-black border border-sky-900/60 shadow-[0_0_40px_rgba(14,165,233,0.12)]">
        <img
          src={storm2019Art}
          alt="Storm-lit colossal monster silhouette with glowing blue dorsal plates"
          className="w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, rgba(4,7,13,0.96) 0%, rgba(4,7,13,0.34) 48%, rgba(4,7,13,0.16) 100%)',
          }}
        />
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
          <p className="font-mono-hud text-[10px] sm:text-xs tracking-[0.26em] text-sky-400 uppercase mb-1">
            Chapter 03 · The Godzilla in Our Game
          </p>
          <h2 className="font-display font-extrabold text-3xl sm:text-5xl tracking-[0.09em] text-white leading-none">
            KING OF THE MONSTERS (2019)
          </h2>
          <p className="font-mono-hud text-xs sm:text-sm tracking-[0.18em] text-sky-200/80 mt-2">
            LEGENDARY PICTURES · MONSTERVERSE ERA
          </p>
        </div>
      </div>

      <p className="text-[11px] font-mono-hud text-zinc-500 -mt-5">
        Banner artwork above is an original atmospheric illustration inspired by the 2019 stormy aesthetic — not an official film still.
      </p>

      {/* Modern Interpretation History */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8">
        <div className="md:col-span-7 space-y-4">
          <h3 className="font-display font-bold text-xl sm:text-2xl tracking-[0.14em] text-white border-l-2 border-sky-400 pl-3">
            MODERN CINEMATIC ERA
          </h3>
          <ul className="space-y-2.5 text-sm sm:text-[15px] text-zinc-300 leading-relaxed list-disc pl-5 marker:text-sky-400">
            <li>The Legendary Pictures MonsterVerse interpretation evolved from the 2014 film.</li>
            <li>Returned in <em>GODZILLA: KING OF THE MONSTERS</em> (2019), which serves as the specific design inspiring the enemy in this game.</li>
            <li>Characterized by a massive armored reptilian frame, jagged glowing blue dorsal plates, and devastating atomic breath.</li>
            <li>Realized through the collaboration of concept artists, creature designers, and international visual-effects studios.</li>
          </ul>
        </div>

        <aside className="md:col-span-5 flex flex-col justify-center bg-sky-950/25 border-l-2 border-sky-400 p-5 rounded-r-md space-y-2">
          <p className="font-mono-hud text-[10px] tracking-[0.22em] text-sky-300">
            SEPARATE FROM 1954
          </p>
          <p className="text-sm text-zinc-200 leading-relaxed">
            The people and studios listed below brought the <strong className="text-white">2019 Legendary Pictures</strong>{' '}
            film interpretation to life. They are distinct from the original 1954 Toho filmmakers recognized in Chapter 02.
          </p>
        </aside>
      </section>

      {/* Key Filmmakers & Supervisors */}
      <section className="space-y-4">
        <h3 className="font-display font-bold text-xl sm:text-2xl tracking-[0.14em] text-white border-l-2 border-sky-400 pl-3">
          KEY FILMMAKERS &amp; DESIGN LEADERSHIP (2019)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <CreatorCard
            name="Michael Dougherty"
            role="Director & Co-Writer"
            description="Directed and co-wrote Godzilla: King of the Monsters (2019)."
            accent="blue"
          />
          <CreatorCard
            name="Guillaume Rocheron"
            role="Visual-Effects Supervisor"
            description="Coordinated the film’s large-scale visual-effects work across studios."
            accent="blue"
          />
          <CreatorCard
            name="George Hull"
            role="Senior Conceptual Designer"
            description="Contributed concept artwork helping shape the film’s visual world."
            accent="blue"
          />
        </div>
      </section>

      {/* Legacy Effects Creature Design Team */}
      <section className="space-y-3 pt-1">
        <h3 className="font-display font-bold text-lg sm:text-xl tracking-[0.14em] text-sky-200">
          LEGACY EFFECTS CREATURE DESIGN TEAM
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-zinc-800/90 pt-4">
          {LEGACY_EFFECTS_DESIGNERS.map((designer) => (
            <div
              key={designer}
              className="py-2 px-3 bg-zinc-950/65 border border-zinc-800/80 rounded text-sm font-medium text-zinc-100"
            >
              {designer}
            </div>
          ))}
        </div>
      </section>

      {/* Visual-Effects Studios */}
      <section className="space-y-3">
        <h3 className="font-display font-bold text-lg sm:text-xl tracking-[0.14em] text-sky-200">
          VISUAL-EFFECTS STUDIOS
        </h3>
        <div className="flex flex-wrap gap-3 pt-1">
          {VFX_STUDIOS.map((studio) => (
            <span
              key={studio}
              className="px-4 py-1.5 bg-sky-950/35 border border-sky-800/60 rounded font-mono-hud text-xs tracking-[0.12em] text-sky-100"
            >
              {studio}
            </span>
          ))}
        </div>
      </section>

      {/* Game Combat Reference */}
      <figure className="space-y-2 pt-2">
        <img
          src="/assets/aistudio/image_1738a2f3.png"
          alt="2019 Godzilla game combat states and animation reference sheet"
          referrerPolicy="no-referrer"
          className="w-full rounded-md border border-zinc-800/80 opacity-90"
        />
        <figcaption className="text-[11px] font-mono-hud text-zinc-500 tracking-wide">
          Game combat visual reference — pixel-art adaptation of the 2019 Godzilla silhouette and atomic energy states.
        </figcaption>
      </figure>
    </article>
  );
}

/* ============================================================
   CHAPTER 4 — THE COLLISION
   ============================================================ */
function ChapterCollision() {
  return (
    <article className="space-y-8">
      <div className="relative w-full aspect-[16/9] max-h-[430px] rounded-xl overflow-hidden bg-black border border-sky-900/50 shadow-[0_0_50px_rgba(14,165,233,0.16)]">
        <img
          src={collisionAirportArt}
          alt="Nissan Skyline GT-R R32 facing Godzilla on a rainy midnight airport runway"
          className="w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, rgba(4,7,13,0.92) 0%, rgba(4,7,13,0.22) 48%, rgba(4,7,13,0.45) 100%)',
          }}
        />
        <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10 text-center">
          <p className="font-mono-hud text-[10px] sm:text-xs tracking-[0.28em] text-cyan-300 uppercase mb-2">
            Chapter 04 · The Collision
          </p>
          <h2 className="font-display font-extrabold text-3xl sm:text-5xl md:text-6xl tracking-[0.14em] text-white leading-tight drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)]">
            TWO LEGENDS. ONE BATTLEFIELD.
          </h2>
          <p className="font-display font-semibold text-sm sm:text-lg md:text-xl tracking-[0.16em] text-sky-200 mt-2.5 drop-shadow">
            ONE IS THE KING OF THE MONSTERS. THE OTHER WAS BUILT TO BE GODZILLA.
          </p>
        </div>
      </div>

      <div className="max-w-2xl mx-auto text-center space-y-5">
        <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
          The <strong className="text-white">Nissan Skyline GT-R R32</strong> earned the nickname{' '}
          <span className="text-red-400 font-semibold">Godzilla</span> through ruthless dominance in
          international motorsport. Across decades of cinema, Toho&rsquo;s original 1954 icon evolved
          into the towering <span className="text-sky-300 font-semibold">King of the Monsters</span>.
        </p>
        <p className="text-sm sm:text-base text-zinc-200 leading-relaxed">
          On one rain-soaked midnight airport runway, these two legends finally meet.
        </p>
        <p className="pt-4 font-display font-bold text-lg sm:text-2xl tracking-[0.2em] text-zinc-200 border-t border-zinc-800/80">
          Developed by: <span className="text-sky-300">PRAKALP STUDIOS</span>
        </p>
      </div>
    </article>
  );
}

/* ============================================================
   SMALL REUSABLE EDITORIAL COMPONENTS
   ============================================================ */
function SpecItem({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div className="space-y-0.5">
      <div className="font-mono-hud text-[9px] sm:text-[10px] tracking-[0.2em] text-zinc-500">
        {label}
      </div>
      <div className={`font-display font-bold text-base sm:text-lg tracking-[0.08em] ${accent}`}>
        {value}
      </div>
    </div>
  );
}

function CreatorCard({
  name,
  nativeName,
  role,
  description,
  accent,
}: {
  name: string;
  nativeName?: string;
  role: string;
  description: string;
  accent: 'red' | 'silver' | 'blue';
}) {
  const borderClass =
    accent === 'red'
      ? 'border-red-500/50 hover:border-red-400/80'
      : accent === 'blue'
        ? 'border-sky-500/45 hover:border-sky-400/80'
        : 'border-zinc-500/50 hover:border-zinc-300/80';
  const roleClass =
    accent === 'red'
      ? 'text-red-400'
      : accent === 'blue'
        ? 'text-sky-300'
        : 'text-zinc-300';

  return (
    <div className={`bg-zinc-950/70 border border-zinc-800/90 border-t-2 ${borderClass} rounded-md p-4 sm:p-5 space-y-1.5 transition-colors`}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h4 className="font-display font-bold text-lg sm:text-xl tracking-[0.08em] text-white">
          {name}
        </h4>
        {nativeName && (
          <span className="text-xs sm:text-sm text-zinc-400 font-normal">({nativeName})</span>
        )}
      </div>
      <p className={`font-mono-hud text-[10px] sm:text-[11px] tracking-[0.14em] uppercase ${roleClass}`}>
        {role}
      </p>
      <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed pt-1">{description}</p>
    </div>
  );
}
