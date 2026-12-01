import type { RollEvent } from './game';

/**
 * Every Roll & Ring sound, made in code with WebAudio. The recipes are pure
 * functions; `createSfx` is the only code here that touches an AudioContext,
 * and it builds nothing until `unlock`, because browsers block audio until the
 * person interacts with the page.
 */

/** C5. */
export const CHIME_BASE = 523.25;
/** Semitones above CHIME_BASE for each ring. */
export const CHIME_STEPS: Record<number, number> = { 10: 0, 20: 2, 30: 4, 40: 7, 50: 9, 100: 12 };
export const BELL_BASE = 660;
/** Inharmonic, like a struck bell. */
export const BELL_RATIOS = [1, 2, 2.76, 5.4, 8.9];
export const BELL_GAINS = [1, 0.6, 0.45, 0.25, 0.15];
/** Seconds for the fundamental to die away. */
export const BELL_DECAY = 2.5;
export const ROLL_MAX_GAIN = 0.25;
/** Game over: C E G C. */
export const ARPEGGIO_STEPS = [0, 4, 7, 12];

/** The landing chime's pitch: higher rings ring higher, a 100 an octave above a 10. */
export function chimeFrequency(points: number): number {
  const steps = CHIME_STEPS[points];
  return steps === undefined ? CHIME_BASE : CHIME_BASE * 2 ** (steps / 12);
}

/** One sine per bell ratio; higher partials die away faster. */
export function bellPartials(base: number): { frequency: number; gain: number; decay: number }[] {
  return BELL_RATIOS.map((ratio, i) => ({
    frequency: base * ratio,
    gain: BELL_GAINS[i],
    decay: BELL_DECAY / Math.sqrt(ratio),
  }));
}

/** The rolling rumble's volume at `speed`, full at `fullSpeed`. */
export function rollGain(speed: number, fullSpeed: number): number {
  return ROLL_MAX_GAIN * Math.min(Math.max(speed / fullSpeed, 0), 1);
}

export interface Sfx {
  /** Creates the AudioContext on first call, resumes it after that. */
  unlock(): void;
  play(event: RollEvent): void;
  /** Sets the rolling rumble from the ball's speed; 0 when no ball is rolling. */
  roll(speed: number): void;
  /** Returns the new muted state. */
  toggleMute(): boolean;
  readonly muted: boolean;
  /** Closes the AudioContext. */
  close(): void;
}

/** Lasts for the session, across rounds and booth visits, but not a reload. */
let sessionMuted = false;

interface Audio {
  ctx: AudioContext;
  master: GainNode;
  noise: AudioBuffer;
  rumble: GainNode;
  rumbleFilter: BiquadFilterNode;
}

/** The sound player. `fullSpeed` is the ball speed at which the rumble is loudest. */
export function createSfx(fullSpeed: number): Sfx {
  let audio: Audio | null = null;

  const build = (): Audio | null => {
    const AudioCtor = globalThis.AudioContext as typeof AudioContext | undefined;
    if (!AudioCtor) return null;
    const ctx = new AudioCtor();
    const master = ctx.createGain();
    master.gain.value = sessionMuted ? 0 : 1;
    master.connect(ctx.destination);

    // One second of white noise, for the rumble and the clacks.
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 200;
    const rumble = ctx.createGain();
    rumble.gain.value = 0;
    source.connect(rumbleFilter).connect(rumble).connect(master);
    source.start();
    return { ctx, master, noise, rumble, rumbleFilter };
  };

  /** A tone sliding from `from` to `to` Hz, decaying over `duration` seconds. */
  const tone = (
    a: Audio,
    options: {
      type: OscillatorType;
      from: number;
      to?: number;
      duration: number;
      gain: number;
      delay?: number;
      lowpass?: number;
    },
  ) => {
    const { type, from, to = from, duration, gain, delay = 0, lowpass } = options;
    const start = a.ctx.currentTime + delay;
    const osc = a.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, start + duration);
    const env = a.ctx.createGain();
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    let node: AudioNode = osc;
    if (lowpass) {
      const filter = a.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      node = node.connect(filter);
    }
    node.connect(env).connect(a.master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  };

  /** 40 ms of noise through a 2000 Hz highpass. */
  const clack = (a: Audio) => {
    const start = a.ctx.currentTime;
    const source = a.ctx.createBufferSource();
    source.buffer = a.noise;
    const filter = a.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2000;
    const env = a.ctx.createGain();
    env.gain.setValueAtTime(0.4, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.04);
    source.connect(filter).connect(env).connect(a.master);
    source.start(start);
    source.stop(start + 0.05);
  };

  const sounds = (a: Audio, event: RollEvent) => {
    switch (event.type) {
      case 'hop':
        tone(a, { type: 'sine', from: 120, to: 60, duration: 0.12, gain: 0.5 });
        break;
      case 'rail':
        clack(a);
        break;
      case 'land': {
        clack(a);
        const f = chimeFrequency(event.points);
        tone(a, { type: 'triangle', from: f, duration: 0.6, gain: 0.4 });
        if (event.hot) {
          [2, 2.5, 3, 4].forEach((m, i) =>
            tone(a, { type: 'sine', from: f * m, duration: 0.08, gain: 0.2, delay: i * 0.05 }),
          );
        }
        break;
      }
      case 'gutter':
        tone(a, { type: 'sawtooth', from: 220, to: 110, duration: 0.4, gain: 0.3, lowpass: 800 });
        break;
      case 'bell':
        for (const p of bellPartials(BELL_BASE)) {
          tone(a, { type: 'sine', from: p.frequency, duration: p.decay, gain: 0.3 * p.gain });
        }
        break;
      case 'over':
        ARPEGGIO_STEPS.forEach((s, i) =>
          tone(a, {
            type: 'triangle',
            from: CHIME_BASE * 2 ** (s / 12),
            duration: 0.4,
            gain: 0.35,
            delay: i * 0.12,
          }),
        );
        break;
    }
  };

  return {
    unlock() {
      if (!audio) audio = build();
      else if (audio.ctx.state === 'suspended') void audio.ctx.resume();
    },
    play(event) {
      if (audio) sounds(audio, event);
    },
    roll(speed) {
      if (!audio) return;
      const now = audio.ctx.currentTime;
      audio.rumbleFilter.frequency.setTargetAtTime(200 + speed, now, 0.05);
      audio.rumble.gain.setTargetAtTime(rollGain(speed, fullSpeed), now, 0.05);
    },
    toggleMute() {
      sessionMuted = !sessionMuted;
      if (audio) audio.master.gain.setValueAtTime(sessionMuted ? 0 : 1, audio.ctx.currentTime);
      return sessionMuted;
    },
    get muted() {
      return sessionMuted;
    },
    close() {
      if (audio) void audio.ctx.close();
      audio = null;
    },
  };
}
