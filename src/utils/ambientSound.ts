export type AmbientPreset = 'off' | 'aquarium' | 'terrarium_rain' | 'night_garden';
export type PlaceMaterial = 'stone' | 'water' | 'paper';

function createPinkNoiseBuffer(ctx: AudioContext, durationSec = 4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const output = buffer.getChannelData(0);

  // Paul Kellet's pink noise algorithm
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
    b6 = white * 0.115926;
  }

  return buffer;
}

class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private pinkBuffer: AudioBuffer | null = null;

  private preset: AmbientPreset = 'off';
  private volume = 0.65;
  private sfxEnabled = true;

  // Active ambient nodes & timers
  private noiseSource: AudioBufferSourceNode | null = null;
  private ambientBus: GainNode | null = null;
  private bubbleTimerId: number | null = null;
  private cricketTimerId: number | null = null;

  /** Must be called inside a user gesture handler for iOS Safari / Chrome Mobile autoplay policy */
  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(this.sfxEnabled ? 0.85 : 0, this.ctx.currentTime);
      this.sfxGain.connect(this.ctx.destination);

      this.pinkBuffer = createPinkNoiseBuffer(this.ctx, 4);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getPreset(): AmbientPreset {
    return this.preset;
  }

  public getVolume(): number {
    return this.volume;
  }

  public isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    const ctx = this.ensureContext();
    if (ctx && this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(enabled ? 0.85 : 0, ctx.currentTime, 0.05);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && this.preset !== 'off') {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public setPreset(next: AmbientPreset): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      this.preset = next;
      return;
    }

    if (next === this.preset) return;
    this.preset = next;

    // Fade out existing ambient cleanly (0.25s) before tearing down
    const now = ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(0, now, 0.08);
    this.clearTimers();

    if (next === 'off') {
      window.setTimeout(() => {
        if (this.preset === 'off') {
          this.teardownAmbientNodes();
        }
      }, 280);
      return;
    }

    // Rebuild new ambient layer and fade in smoothly (0.35s)
    window.setTimeout(() => {
      if (this.preset !== next) return;
      this.teardownAmbientNodes();
      this.startPresetLayer(next);
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.12);
      }
    }, 180);
  }

  private clearTimers(): void {
    if (this.bubbleTimerId !== null) {
      window.clearTimeout(this.bubbleTimerId);
      this.bubbleTimerId = null;
    }
    if (this.cricketTimerId !== null) {
      window.clearTimeout(this.cricketTimerId);
      this.cricketTimerId = null;
    }
  }

  private teardownAmbientNodes(): void {
    if (this.noiseSource) {
      try {
        this.noiseSource.stop();
        this.noiseSource.disconnect();
      } catch {
        // ignore if already stopped
      }
      this.noiseSource = null;
    }
    if (this.ambientBus) {
      try {
        this.ambientBus.disconnect();
      } catch {
        // ignore
      }
      this.ambientBus = null;
    }
  }

  private startPresetLayer(preset: Exclude<AmbientPreset, 'off'>): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.pinkBuffer) return;

    const bus = ctx.createGain();
    bus.connect(this.masterGain);
    this.ambientBus = bus;

    const source = ctx.createBufferSource();
    source.buffer = this.pinkBuffer;
    source.loop = true;
    this.noiseSource = source;

    if (preset === 'aquarium') {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 180;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;

      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.18;

      source.connect(hp);
      hp.connect(lp);
      lp.connect(noiseGain);
      noiseGain.connect(bus);
      source.start();

      this.scheduleNextBubble();
    } else if (preset === 'terrarium_rain') {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 140;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1350;

      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.55;

      source.connect(hp);
      hp.connect(lp);
      lp.connect(noiseGain);
      noiseGain.connect(bus);
      source.start();
    } else if (preset === 'night_garden') {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 720;

      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.12;

      source.connect(lp);
      lp.connect(noiseGain);
      noiseGain.connect(bus);
      source.start();

      this.scheduleNextCricket();
    }
  }

  private scheduleNextBubble(): void {
    if (this.preset !== 'aquarium') return;
    const delayMs = 650 + Math.random() * 2100;
    this.bubbleTimerId = window.setTimeout(() => {
      if (this.preset !== 'aquarium') return;
      const burstCount = Math.random() < 0.25 ? (Math.random() < 0.5 ? 2 : 3) : 1;
      for (let i = 0; i < burstCount; i++) {
        window.setTimeout(() => {
          if (this.preset === 'aquarium' && this.ambientBus) {
            this.triggerSingleBubble(this.ambientBus, 0.08);
          }
        }, i * (95 + Math.random() * 75));
      }
      this.scheduleNextBubble();
    }, delayMs);
  }

  private triggerSingleBubble(destination: AudioNode, peakGain = 0.11): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.06 + Math.random() * 0.06; // 60-120ms
    const startFreq = 280 + Math.random() * 420; // 280-700Hz
    const endFreq = startFreq * (1.8 + Math.random() * 0.7); // 1.8x-2.5x

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);

    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    osc.connect(gain);
    gain.connect(destination);

    osc.start(now);
    osc.stop(now + dur + 0.015);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  private scheduleNextCricket(): void {
    if (this.preset !== 'night_garden') return;
    const pauseMs = 2800 + Math.random() * 4200; // 2.8 - 7.0s
    this.cricketTimerId = window.setTimeout(() => {
      if (this.preset !== 'night_garden') return;
      const chirps = 2 + Math.floor(Math.random() * 3); // 2-4 chirps
      for (let i = 0; i < chirps; i++) {
        window.setTimeout(() => {
          if (this.preset === 'night_garden') {
            this.triggerCricketChirp();
          }
        }, i * 165);
      }
      this.scheduleNextCricket();
    }, pauseMs);
  }

  private triggerCricketChirp(): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambientBus) return;

    const now = ctx.currentTime;
    const dur = 0.11;
    const carrierFreq = 4050 + Math.random() * 450; // 4050-4500 Hz
    const lfoFreq = 26 + Math.random() * 6; // 26-32 Hz

    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(carrierFreq, now);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(lfoFreq, now);

    const amGain = ctx.createGain();
    amGain.gain.setValueAtTime(0.025, now);

    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(0.025, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0005, now);
    env.gain.linearRampToValueAtTime(0.9, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    lfo.connect(lfoDepth);
    lfoDepth.connect(amGain.gain);
    carrier.connect(amGain);
    amGain.connect(env);
    env.connect(this.ambientBus);

    carrier.start(now);
    lfo.start(now);
    carrier.stop(now + dur + 0.01);
    lfo.stop(now + dur + 0.01);

    carrier.onended = () => {
      carrier.disconnect();
      lfo.disconnect();
      lfoDepth.disconnect();
      amGain.disconnect();
      env.disconnect();
    };
  }

  public playPlaceSound(material: PlaceMaterial): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const now = ctx.currentTime;

    if (material === 'stone') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.08);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

      osc.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(now);
      osc.stop(now + 0.095);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    } else if (material === 'water') {
      this.triggerSingleBubble(this.sfxGain, 0.12);
    } else if (material === 'paper') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(1320, now);

      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.25);

      osc.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(now);
      osc.stop(now + 0.26);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    }
  }

  public playMistSound(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.pinkBuffer) return;

    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.pinkBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2200, now);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(5200, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    source.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(this.sfxGain);

    source.start(now, Math.random() * 2, 0.25);
    source.onended = () => {
      source.disconnect();
      hp.disconnect();
      lp.disconnect();
      gain.disconnect();
    };
  }

  public dispose(): void {
    this.clearTimers();
    this.teardownAmbientNodes();
    this.preset = 'off';
    if (this.ctx) {
      if (this.ctx.state !== 'closed') {
        this.ctx.suspend().catch(() => {});
      }
    }
  }
}

export const ambientSound = new AmbientSoundEngine();
