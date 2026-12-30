// Procedural Web Audio API sound engine for Godzilla vs Godzilla
// Synthesizes the RB26DETT inline-6 twin-turbo, Godzilla roar/breath, weapons, rain, thunder, and music.

export class GameAudio {
  private ctx: AudioContext | null = null;
  private masterSfx: GainNode | null = null;
  private masterMusic: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineSub: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private turboGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private screechOsc: OscillatorNode | null = null;
  private rainGain: GainNode | null = null;
  private breathGain: GainNode | null = null;
  private breathOsc: OscillatorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicInterval: number | null = null;
  private musicStep = 0;

  private sfxVolume = 0.8;
  private musicVolume = 0.45;
  private unlocked = false;
  private lastRpm = 900;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterSfx = this.ctx.createGain();
    this.masterSfx.gain.value = this.sfxVolume;
    this.masterSfx.connect(this.ctx.destination);

    this.masterMusic = this.ctx.createGain();
    this.masterMusic.gain.value = this.musicVolume;
    this.masterMusic.connect(this.ctx.destination);

    // Pre-generate 2 seconds of noise buffer for rain, explosions, gunfire, tyre screech
    const len = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Slightly pink-tilted for richer rain/thunder
      data[i] = (lastOut + 0.08 * white) / 1.08;
      lastOut = data[i];
      data[i] *= 2.8;
    }

    this.setupContinuousLoops();
    this.unlocked = true;
  }

  private setupContinuousLoops(): void {
    if (!this.ctx || !this.masterSfx || !this.noiseBuffer) return;

    // --- RB26DETT Twin-Turbo Inline-6 Engine ---
    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 520;
    engineFilter.Q.value = 2.4;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    // Inline-6 fires 3 times per revolution -> strong harmonic triad
    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 45;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 90;

    this.engineSub = this.ctx.createOscillator();
    this.engineSub.type = 'square';
    this.engineSub.frequency.value = 22.5;

    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.28;

    this.engineOsc1.connect(engineFilter);
    this.engineOsc2.connect(engineFilter);
    this.engineSub.connect(subGain);
    subGain.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterSfx);

    // Twin-turbo spool whistle
    this.turboOsc = this.ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 1800;
    this.turboGain = this.ctx.createGain();
    this.turboGain.gain.value = 0;
    this.turboOsc.connect(this.turboGain);
    this.turboGain.connect(this.masterSfx);

    // Tyre screech
    this.screechOsc = this.ctx.createOscillator();
    this.screechOsc.type = 'sawtooth';
    this.screechOsc.frequency.value = 1080;
    const screechFilter = this.ctx.createBiquadFilter();
    screechFilter.type = 'bandpass';
    screechFilter.frequency.value = 1450;
    screechFilter.Q.value = 8;
    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.value = 0;
    this.screechOsc.connect(screechFilter);
    screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.masterSfx);

    // Rain ambience loop
    const rainSource = this.ctx.createBufferSource();
    rainSource.buffer = this.noiseBuffer;
    rainSource.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1750;
    rainFilter.Q.value = 0.5;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSource.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterSfx);

    // Atomic breath continuous beam hum
    this.breathOsc = this.ctx.createOscillator();
    this.breathOsc.type = 'sawtooth';
    this.breathOsc.frequency.value = 120;
    const breathFilter = this.ctx.createBiquadFilter();
    breathFilter.type = 'bandpass';
    breathFilter.frequency.value = 480;
    breathFilter.Q.value = 1.6;
    this.breathGain = this.ctx.createGain();
    this.breathGain.gain.value = 0;
    this.breathOsc.connect(breathFilter);
    breathFilter.connect(this.breathGain);
    this.breathGain.connect(this.masterSfx);

    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineSub.start();
    this.turboOsc.start();
    this.screechOsc.start();
    rainSource.start();
    this.breathOsc.start();
  }

  public setVolumes(sfx: number, music: number): void {
    this.sfxVolume = sfx;
    this.musicVolume = music;
    if (this.masterSfx && this.ctx) {
      this.masterSfx.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.05);
    }
    if (this.masterMusic && this.ctx) {
      this.masterMusic.gain.setTargetAtTime(music, this.ctx.currentTime, 0.05);
    }
  }

  public updateContinuous(params: {
    active: boolean;
    rpm: number;
    throttle: number;
    driftAmount: number;
    rainIntensity: number;
    breathActive: boolean;
    breathCharge: number;
  }): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc1 || !this.engineOsc2 || !this.engineSub || !this.turboOsc || !this.turboGain || !this.screechGain || !this.screechOsc || !this.rainGain || !this.breathGain || !this.breathOsc) {
      return;
    }

    const now = this.ctx.currentTime;
    if (!params.active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.turboGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.08);
      this.rainGain.gain.setTargetAtTime(params.rainIntensity * 0.08, now, 0.2);
      this.breathGain.gain.setTargetAtTime(0, now, 0.1);
      return;
    }

    // Inline-6 firing frequency = RPM / 20
    const baseHz = Math.max(36, (params.rpm / 60) * 3);
    this.engineOsc1.frequency.setTargetAtTime(baseHz, now, 0.03);
    this.engineOsc2.frequency.setTargetAtTime(baseHz * 1.995, now, 0.03);
    this.engineSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.03);

    const engLevel = 0.08 + params.throttle * 0.11 + (params.rpm / 8400) * 0.07;
    this.engineGain.gain.setTargetAtTime(engLevel, now, 0.04);

    // Twin-turbo spool above 3800 RPM
    const boost = Math.max(0, (params.rpm - 3600) / 4800) * (0.4 + params.throttle * 0.6);
    this.turboOsc.frequency.setTargetAtTime(1600 + boost * 2900, now, 0.06);
    this.turboGain.gain.setTargetAtTime(boost * 0.025, now, 0.06);

    // Blow-off valve flutter on sharp RPM drop
    if (this.lastRpm - params.rpm > 900 && this.lastRpm > 4600) {
      this.playBlowOffValve();
    }
    this.lastRpm = params.rpm;

    // Tyre screech scaled by slip angle
    const screech = Math.max(0, Math.min(1, params.driftAmount));
    this.screechOsc.frequency.setTargetAtTime(980 + screech * 340, now, 0.04);
    this.screechGain.gain.setTargetAtTime(screech * 0.055, now, 0.05);

    // Rain ambience
    this.rainGain.gain.setTargetAtTime(params.rainIntensity * 0.13, now, 0.25);

    // Godzilla atomic breath beam / charge hum
    if (params.breathActive) {
      this.breathOsc.frequency.setTargetAtTime(96 + Math.sin(now * 28) * 14, now, 0.04);
      this.breathGain.gain.setTargetAtTime(0.22, now, 0.06);
    } else if (params.breathCharge > 0.05) {
      this.breathOsc.frequency.setTargetAtTime(120 + params.breathCharge * 520, now, 0.05);
      this.breathGain.gain.setTargetAtTime(params.breathCharge * 0.085, now, 0.06);
    } else {
      this.breathGain.gain.setTargetAtTime(0, now, 0.12);
    }
  }

  public startMusic(): void {
    if (this.musicInterval !== null || !this.ctx || !this.masterMusic) return;
    const bassNotes = [41.2, 41.2, 48.99, 41.2, 36.71, 36.71, 43.65, 38.89]; // dark cinematic E1 tension ostinato
    this.musicInterval = window.setInterval(() => {
      if (!this.ctx || !this.masterMusic || this.musicVolume <= 0.01) return;
      const now = this.ctx.currentTime;
      const freq = bassNotes[this.musicStep % bassNotes.length];
      this.musicStep++;

      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, now);
      filter.frequency.exponentialRampToValueAtTime(95, now + 0.36);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterMusic);
      osc.start(now);
      osc.stop(now + 0.4);
    }, 390);
  }

  public stopMusic(): void {
    if (this.musicInterval !== null) {
      window.clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
  }

  // Authentic RB26DETT startup sequence for Scene 3 cinematic
  public playRB26Start(): void {
    if (!this.ctx || !this.masterSfx) return;
    const now = this.ctx.currentTime;

    // Starter motor crank (0.0 - 0.55s)
    const crank = this.ctx.createOscillator();
    crank.type = 'square';
    crank.frequency.setValueAtTime(110, now);
    const crankGain = this.ctx.createGain();
    crankGain.gain.setValueAtTime(0.08, now);
    crankGain.gain.setValueAtTime(0.01, now + 0.14);
    crankGain.gain.setValueAtTime(0.09, now + 0.22);
    crankGain.gain.setValueAtTime(0.01, now + 0.36);
    crankGain.gain.setValueAtTime(0.1, now + 0.44);
    crankGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    const crankFilter = this.ctx.createBiquadFilter();
    crankFilter.type = 'bandpass';
    crankFilter.frequency.value = 340;
    crank.connect(crankFilter);
    crankFilter.connect(crankGain);
    crankGain.connect(this.masterSfx);
    crank.start(now);
    crank.stop(now + 0.6);

    // Inline-6 bark & rev flare (0.55 - 2.3s)
    const rev1 = this.ctx.createOscillator();
    const rev2 = this.ctx.createOscillator();
    rev1.type = 'sawtooth';
    rev2.type = 'triangle';
    rev1.frequency.setValueAtTime(55, now + 0.54);
    rev1.frequency.exponentialRampToValueAtTime(245, now + 0.92);
    rev1.frequency.exponentialRampToValueAtTime(115, now + 1.45);
    rev1.frequency.exponentialRampToValueAtTime(290, now + 1.78);
    rev1.frequency.exponentialRampToValueAtTime(70, now + 2.55);

    rev2.frequency.setValueAtTime(110, now + 0.54);
    rev2.frequency.exponentialRampToValueAtTime(490, now + 0.92);
    rev2.frequency.exponentialRampToValueAtTime(230, now + 1.45);
    rev2.frequency.exponentialRampToValueAtTime(580, now + 1.78);
    rev2.frequency.exponentialRampToValueAtTime(140, now + 2.55);

    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(880, now + 0.54);
    f.frequency.exponentialRampToValueAtTime(340, now + 2.55);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now + 0.52);
    g.gain.linearRampToValueAtTime(0.28, now + 0.62);
    g.gain.linearRampToValueAtTime(0.22, now + 1.4);
    g.gain.linearRampToValueAtTime(0.26, now + 1.76);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.75);

    rev1.connect(f);
    rev2.connect(f);
    f.connect(g);
    g.connect(this.masterSfx);
    rev1.start(now + 0.52);
    rev2.start(now + 0.52);
    rev1.stop(now + 2.8);
    rev2.stop(now + 2.8);
  }

  public playBlowOffValve(): void {
    if (!this.ctx || !this.masterSfx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2600, now);
    filter.Q.value = 5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.setValueAtTime(0.015, now + 0.06);
    g.gain.setValueAtTime(0.075, now + 0.11);
    g.gain.setValueAtTime(0.012, now + 0.16);
    g.gain.setValueAtTime(0.05, now + 0.21);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterSfx);
    src.start(now);
    src.stop(now + 0.36);
  }

  public playGearShift(): void {
    if (!this.ctx || !this.masterSfx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.07);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.masterSfx);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playHeavyGun(): void {
    if (!this.ctx || !this.masterSfx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterSfx);
    src.start(now);
    src.stop(now + 0.12);
  }

  public playMinigunShot(): void {
    if (!this.ctx || !this.masterSfx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850 + Math.random() * 400;
    filter.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterSfx);
    src.start(now);
    src.stop(now + 0.05);
  }

  public playRocketLaunch(count = 1): void {
    if (!this.ctx || !this.masterSfx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(2100, now + 0.35);
    const g = this.ctx.createGain();
    const peak = Math.min(0.32, 0.16 + count * 0.02);
    g.gain.setValueAtTime(peak, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterSfx);
    src.start(now);
    src.stop(now + 0.46);
  }

  public playMineDeploy(): void {
    if (!this.ctx || !this.masterSfx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1180, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterSfx);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playOilSpray(): void {
    if (!this.ctx || !this.masterSfx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterSfx);
    src.start(now);
    src.stop(now + 0.45);
  }

  public playExplosion(scale = 1): void {
    if (!this.ctx || !this.masterSfx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + 0.6 * scale);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.45, 0.32 * scale), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65 * scale);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterSfx);
    src.start(now);
    src.stop(now + 0.7 * scale);
  }

  public playReloadComplete(): void {
    if (!this.ctx || !this.masterSfx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.setValueAtTime(720, now + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterSfx);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playGodzillaRoar(): void {
    if (!this.ctx || !this.masterSfx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Iconic deep brassy Legendary roar
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(160, now);
    osc1.frequency.exponentialRampToValueAtTime(340, now + 0.25);
    osc1.frequency.exponentialRampToValueAtTime(72, now + 1.9);
    osc2.frequency.setValueAtTime(120, now);
    osc2.frequency.exponentialRampToValueAtTime(195, now + 0.3);
    osc2.frequency.exponentialRampToValueAtTime(52, now + 1.9);

    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(420, now);
    f.frequency.exponentialRampToValueAtTime(190, now + 1.9);
    f.Q.value = 2.0;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.14);
    g.gain.setValueAtTime(0.28, now + 0.9);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.0);

    osc1.connect(f);
    osc2.connect(f);
    f.connect(g);
    g.connect(this.masterSfx);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 2.05);
    osc2.stop(now + 2.05);

    // Layer low growl noise
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const nf = this.ctx.createBiquadFilter();
    nf.type = 'lowpass';
    nf.frequency.value = 280;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.18, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
    src.connect(nf);
    nf.connect(ng);
    ng.connect(this.masterSfx);
    src.start(now);
    src.stop(now + 1.85);
  }

  public playFootstep(): void {
    if (!this.ctx || !this.masterSfx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(75, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.28);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g);
    g.connect(this.masterSfx);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playThunder(intensity = 0.85, distance = 0.45): void {
    if (!this.ctx || !this.masterSfx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const dist = Math.max(0, Math.min(1, distance));
    const gainScale = Math.max(0.18, intensity * (1.15 - dist * 0.65));

    // Main rolling low-frequency thunder body
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    const startHz = 420 - dist * 240;
    const endHz = 52 - dist * 14;
    const dur = 2.0 + dist * 2.2;
    f.frequency.setValueAtTime(Math.max(120, startHz), now);
    f.frequency.exponentialRampToValueAtTime(Math.max(32, endHz), now + dur * 0.9);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.3 * gainScale, now + 0.08 + dist * 0.25);
    g.gain.exponentialRampToValueAtTime(0.08 * gainScale, now + dur * 0.48);
    g.gain.linearRampToValueAtTime(0.14 * gainScale, now + dur * 0.62);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.masterSfx);
    src.start(now);
    src.stop(now + dur + 0.12);

    // Close strikes add a sharp crisp electrical crack!
    if (dist < 0.42) {
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const cf = this.ctx.createBiquadFilter();
      cf.type = 'bandpass';
      cf.frequency.setValueAtTime(1400, now);
      cf.frequency.exponentialRampToValueAtTime(280, now + 0.28);
      cf.Q.value = 0.7;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.24 * (1 - dist / 0.42) * intensity, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      crack.connect(cf);
      cf.connect(cg);
      cg.connect(this.masterSfx);
      crack.start(now);
      crack.stop(now + 0.36);
    }
  }

  public playWaterSplash(intensity = 0.5, deep = false): void {
    if (!this.ctx || !this.masterSfx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const amp = Math.max(0.04, Math.min(1, intensity));
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = deep ? 'lowpass' : 'bandpass';
    f.frequency.setValueAtTime(deep ? 680 : 1250, now);
    f.frequency.exponentialRampToValueAtTime(deep ? 160 : 420, now + (deep ? 0.55 : 0.26));
    f.Q.value = deep ? 0.9 : 0.65;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime((deep ? 0.26 : 0.14) * amp, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, now + (deep ? 0.62 : 0.32));
    src.connect(f);
    f.connect(g);
    g.connect(this.masterSfx);
    src.start(now);
    src.stop(now + (deep ? 0.65 : 0.35));
  }

  public playPhoneRing(): void {
    if (!this.ctx || !this.masterSfx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.22;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 920;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(g);
      g.connect(this.masterSfx);
      osc.start(t);
      osc.stop(t + 0.16);
    }
  }
}
