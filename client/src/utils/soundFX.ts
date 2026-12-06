class SoundEffectsEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'triangle',
    vol = 0.06,
    endFreq: number | null = null,
    delay = 0
  ): void {
    if (!this.enabled) return;
    try {
      const ac = this.getCtx();
      if (!ac) return;
      const start = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + dur);
      }
      gain.gain.setValueAtTime(vol, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(start);
      osc.stop(start + dur);
    } catch {
      // Ignore audio errors when autoplay policy blocks before gesture
    }
  }

  /** Suara gesekan kartu kertas sintetis singkat (white-noise filtered burst) */
  private cardSwish(dur = 0.065, vol = 0.055, highpass = 1200): void {
    if (!this.enabled) return;
    try {
      const ac = this.getCtx();
      if (!ac) return;
      const sampleCount = Math.floor(ac.sampleRate * dur);
      const buffer = ac.createBuffer(1, sampleCount, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
      }
      const src = ac.createBufferSource();
      src.buffer = buffer;

      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = highpass;
      filter.Q.value = 1.1;

      const gain = ac.createGain();
      gain.gain.setValueAtTime(vol, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      src.start();
    } catch {
      // Ignore
    }
  }

  tap(): void {
    this.tone(540, 0.05, 'sine', 0.045, 680);
  }

  slide(): void {
    this.cardSwish(0.05, 0.035, 1600);
  }

  drop(): void {
    this.cardSwish(0.055, 0.05, 1300);
    this.tone(360, 0.07, 'triangle', 0.05, 480);
  }

  draw(): void {
    this.cardSwish(0.08, 0.065, 1500);
    this.tone(340, 0.09, 'triangle', 0.055, 520);
  }

  discard(): void {
    this.cardSwish(0.075, 0.065, 950);
    this.tone(420, 0.095, 'triangle', 0.06, 220);
  }

  shuffle(): void {
    for (let i = 0; i < 4; i++) {
      setTimeout(() => this.cardSwish(0.045, 0.05, 1400 + i * 180), i * 55);
    }
  }

  pureChime(): void {
    this.tone(660, 0.12, 'sine', 0.055, 880, 0);
    this.tone(880, 0.16, 'sine', 0.05, 1175, 0.06);
  }

  sort(): void {
    this.cardSwish(0.07, 0.05, 1700);
    this.tone(440, 0.06, 'sine', 0.045);
    this.tone(620, 0.08, 'sine', 0.05, null, 0.055);
  }

  error(): void {
    this.tone(185, 0.16, 'sawtooth', 0.05, 125);
  }

  win(): void {
    [523, 659, 784, 1046].forEach((f, i) => {
      this.tone(f, 0.22, 'triangle', 0.075, null, i * 0.09);
    });
  }

  lose(): void {
    [330, 280, 210].forEach((f, i) => {
      this.tone(f, 0.2, 'sine', 0.065, null, i * 0.115);
    });
  }
}

export const SoundFX = new SoundEffectsEngine();
