class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private musicEnabled = false;
  private sfxVolume = 0.75;
  private musicVolume = 0.35;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public configure(opts: {
    sfxEnabled: boolean;
    musicEnabled: boolean;
    sfxVolume: number;
    musicVolume: number;
  }): void {
    this.sfxEnabled = opts.sfxEnabled;
    this.sfxVolume = opts.sfxVolume;
    this.musicVolume = opts.musicVolume;

    const musicChanged = this.musicEnabled !== opts.musicEnabled;
    this.musicEnabled = opts.musicEnabled;
    if (musicChanged) {
      if (this.musicEnabled) {
        this.startMusic();
      } else {
        this.stopMusic();
      }
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0,
    slideToFreq?: number,
  ): void {
    if (!this.sfxEnabled || this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideToFreq), now + durationSec);
    }

    const peak = Math.max(0.001, gainPeak * this.sfxVolume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playClick(): void {
    this.playTone(620, 0.055, 'triangle', 0.14, 0, 840);
  }

  public playTurn(): void {
    this.playTone(210, 0.04, 'sine', 0.07, 0, 290);
  }

  public playEat(combo = 1, isSpecial = false): void {
    const pitchBoost = Math.min(combo - 1, 8) * 45;
    if (isSpecial) {
      this.playTone(523.25 + pitchBoost, 0.12, 'triangle', 0.24, 0, 784 + pitchBoost);
      this.playTone(783.99 + pitchBoost, 0.16, 'sine', 0.22, 0.06, 1174 + pitchBoost);
      this.playTone(1046.5 + pitchBoost, 0.2, 'sine', 0.18, 0.12);
    } else {
      this.playTone(440 + pitchBoost, 0.09, 'triangle', 0.2, 0, 660 + pitchBoost);
      this.playTone(660 + pitchBoost, 0.11, 'sine', 0.14, 0.045);
    }
  }

  public playCoin(): void {
    this.playTone(987.77, 0.07, 'sine', 0.18, 0);
    this.playTone(1318.51, 0.18, 'sine', 0.2, 0.065);
  }

  public playPowerup(): void {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.14, 'triangle', 0.18, idx * 0.055);
    });
  }

  public playBombBonus(): void {
    this.playTone(130, 0.22, 'sawtooth', 0.22, 0, 55);
    this.playTone(587.33, 0.14, 'triangle', 0.22, 0.05, 880);
    this.playTone(880, 0.18, 'sine', 0.2, 0.11, 1174.66);
    this.playTone(1174.66, 0.26, 'sine', 0.18, 0.17);
  }

  public playVictory(): void {
    const melody = [523.25, 659.25, 783.99, 1046.5];
    melody.forEach((n, idx) => {
      this.playTone(n, 0.24, 'triangle', 0.24, idx * 0.09);
    });
    this.playTone(1046.5, 0.45, 'sine', 0.2, 0.36);
  }

  public playGameOver(): void {
    this.playTone(320, 0.18, 'sawtooth', 0.16, 0, 210);
    this.playTone(210, 0.24, 'sawtooth', 0.15, 0.15, 130);
    this.playTone(145, 0.36, 'triangle', 0.18, 0.32, 75);
  }

  public playTick(): void {
    this.playTone(880, 0.05, 'sine', 0.11, 0);
  }

  private startMusic(): void {
    if (this.musicTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Chill synthwave / retro-arcade arpeggio in D minor / F major pentatonic
    const bassNotes = [146.83, 146.83, 174.61, 174.61, 130.81, 130.81, 164.81, 130.81];
    const leadNotes = [293.66, 349.23, 440, 523.25, 440, 349.23, 392, 523.25];

    const stepMs = 210;
    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || this.musicVolume <= 0.01) return;
      const audioCtx = this.ensureContext();
      if (!audioCtx || audioCtx.state !== 'running') return;

      const step = this.musicStep % 16;
      this.musicStep++;

      const now = audioCtx.currentTime;
      // Soft bass pulse on even steps
      if (step % 2 === 0) {
        const bFreq = bassNotes[Math.floor(step / 2) % bassNotes.length];
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(bFreq, now);
        const peak = 0.08 * this.musicVolume;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(peak, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.36);
      }

      // Gentle melodic pluck
      if (step % 2 === 0 || step % 4 === 3) {
        const lFreq = leadNotes[step % leadNotes.length];
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(lFreq, now);
        const peak = 0.05 * this.musicVolume;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(peak, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.21);
      }
    }, stepMs);
  }

  public stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
