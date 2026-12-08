import fs from 'node:fs';
import path from 'node:path';

const SAMPLE_RATE = 22050;
const OUT_DIR = path.resolve(process.cwd(), 'public/audio');

function writeWav(filename, samples) {
  const numSamples = samples.length;
  const buffer = Buffer.alloc(44 + numSamples * 2);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + numSamples * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(numSamples * 2, 40);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, filename), buffer);
}

function render(durationSec, fn) {
  const count = Math.floor(durationSec * SAMPLE_RATE);
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const t = i / SAMPLE_RATE;
    out[i] = fn(t, durationSec);
  }
  return out;
}

// 1. Jump: snappy upward retro sweep
writeWav(
  'jump.wav',
  render(0.14, (t, d) => {
    const env = Math.pow(1 - t / d, 1.4);
    const freq = 260 + 440 * (t / d);
    return env * 0.45 * Math.sin(2 * Math.PI * freq * t);
  }),
);

// 2. Coin: bright two-note B5 -> E6 chime
writeWav(
  'coin.wav',
  render(0.19, (t, d) => {
    const freq = t < 0.065 ? 987.77 : 1318.51;
    const localT = t < 0.065 ? t : t - 0.065;
    const env = Math.exp(-localT * 18) * (1 - Math.pow(t / d, 6));
    return env * 0.42 * (Math.sin(2 * Math.PI * freq * t) + 0.3 * Math.sin(4 * Math.PI * freq * t));
  }),
);

// 3. Dragon prep: warm rising fire-charge rumble
writeWav(
  'dragon-prep.wav',
  render(0.32, (t, d) => {
    const p = t / d;
    const env = Math.sin(Math.PI * p) * 0.48;
    const freq = 110 + 180 * p * p;
    const pulse = 0.65 + 0.35 * Math.sin(2 * Math.PI * 18 * t);
    const wave = Math.sin(2 * Math.PI * freq * t) + 0.4 * Math.sin(2 * Math.PI * freq * 1.5 * t);
    return env * pulse * wave * 0.6;
  }),
);

// 4. Fireball launch: whoosh + bright flare
writeWav(
  'fireball.wav',
  render(0.22, (t, d) => {
    const p = t / d;
    const env = Math.pow(1 - p, 1.3);
    const noise = Math.sin(1234.5 * Math.sin(t * 9000)) * 0.35;
    const sweep = Math.sin(2 * Math.PI * (420 - 240 * p) * t) * 0.45;
    return env * (noise + sweep);
  }),
);

// 5. Fire impact: punchy low thud + ember crackle
writeWav(
  'fire-hit.wav',
  render(0.2, (t, d) => {
    const p = t / d;
    const env = Math.pow(1 - p, 1.8);
    const thud = Math.sin(2 * Math.PI * (150 - 95 * p) * t) * 0.65;
    const crackle = Math.sin(t * 17000) * Math.sin(t * 73) * 0.3;
    return env * (thud + crackle);
  }),
);

// 6a. Fart attack v1: exaggerated cartoon PFFFRRT-blub-squeak (low burst + bubbly flutter + silly high squeak tail-off)
writeWav(
  'fart.wav',
  render(0.36, (t, d) => {
    const p = t / d;
    const attack = Math.min(1, t / 0.015);
    const fade = Math.pow(1 - p, 0.55);
    const bubble = 1 + 0.28 * Math.sin(2 * Math.PI * 31 * t) + 0.14 * Math.sin(2 * Math.PI * 19 * t);
    const lowFreq = (92 - 34 * p) * bubble;
    const phase = 2 * Math.PI * lowFreq * t;
    const brass =
      0.55 * Math.sin(phase) +
      0.38 * Math.sin(2 * phase) +
      0.26 * Math.sin(3 * phase) +
      0.16 * Math.sin(4 * phase) +
      0.1 * Math.sin(6 * phase);
    // Ridiculous high squeak tail-off in last 25%
    const tailGate = p > 0.72 ? Math.sin(((p - 0.72) / 0.28) * Math.PI) : 0;
    const tailSqueak = tailGate * 0.42 * Math.sin(2 * Math.PI * (340 + 260 * ((p - 0.72) / 0.28)) * t);
    return attack * fade * (0.62 * brass) + tailSqueak;
  }),
);

// 6b. Fart attack v2: bubbly wet double-toot (blub-BRRRAP-pop!)
writeWav(
  'fart-2.wav',
  render(0.34, (t, d) => {
    const p = t / d;
    const doubleEnv = (p < 0.35 ? Math.sin((p / 0.35) * Math.PI) : Math.pow(1 - (p - 0.35) / 0.65, 0.75)) * Math.min(1, t / 0.01);
    const wobble = 1 + 0.34 * Math.sin(2 * Math.PI * 24 * t);
    const baseFreq = (p < 0.35 ? 128 : 84 - 28 * p) * wobble;
    const phase = 2 * Math.PI * baseFreq * t;
    const raspy =
      0.58 * Math.sin(phase) +
      0.35 * Math.sin(2 * phase) +
      0.25 * Math.sin(3 * phase) +
      0.15 * Math.sin(5 * phase);
    const pop = p > 0.8 ? Math.sin(((p - 0.8) / 0.2) * Math.PI) * 0.35 * Math.sin(2 * Math.PI * 460 * t) : 0;
    return doubleEnv * 0.6 * raspy + pop;
  }),
);

// 6c. Fart attack v3: dramatic trombone brassy raspy buzz + downward duck-quack tail
writeWav(
  'fart-3.wav',
  render(0.38, (t, d) => {
    const p = t / d;
    const env = Math.min(1, t / 0.012) * Math.pow(1 - p, 0.6);
    const flutter = 1 + 0.22 * Math.sin(2 * Math.PI * 36 * t) * Math.cos(2 * Math.PI * 13 * t);
    const freq = (108 - 55 * Math.pow(p, 0.8)) * flutter;
    const phase = 2 * Math.PI * freq * t;
    const buzz =
      0.52 * Math.sin(phase) +
      0.4 * Math.sin(2 * phase) +
      0.3 * Math.sin(3 * phase) +
      0.18 * Math.sin(5 * phase);
    const duckTail = p > 0.7 ? Math.sin(((p - 0.7) / 0.3) * Math.PI) * 0.32 * Math.sin(2 * Math.PI * (240 - 90 * (p - 0.7)) * t) : 0;
    return env * 0.58 * buzz + duckTail;
  }),
);

// 7. Hypnosis activation: shimmering mystical warble
writeWav(
  'hypnosis.wav',
  render(0.42, (t, d) => {
    const p = t / d;
    const env = Math.sin(Math.PI * p);
    const lfo = 1 + 0.08 * Math.sin(2 * Math.PI * 11 * t);
    const f1 = 520 * lfo;
    const f2 = 780 * lfo;
    return env * 0.34 * (Math.sin(2 * Math.PI * f1 * t) + 0.7 * Math.sin(2 * Math.PI * f2 * t));
  }),
);

// 8. Enemy defeat: crisp descending pop/bonk
writeWav(
  'defeat.wav',
  render(0.22, (t, d) => {
    const p = t / d;
    const env = Math.pow(1 - p, 1.5);
    const freq = 480 * Math.pow(0.35, p);
    return env * 0.5 * (Math.sin(2 * Math.PI * freq * t) + 0.25 * Math.sin(4 * Math.PI * freq * t));
  }),
);

// 8b. Hypnotist playful approach: flirty cartoon two-note chime + cheeky upward pitch trill ("Mwah~♪")
writeWav(
  'hypnotist-approach.wav',
  render(0.36, (t, d) => {
    const p = t / d;
    // Two bouncy playful notes (G5 -> B5 -> E6 glide) with gentle vibrato
    const vibrato = 1 + 0.025 * Math.sin(2 * Math.PI * 18 * t);
    let freq = 783.99;
    let localEnv = 1;
    if (p < 0.38) {
      const lp = p / 0.38;
      freq = (740 + 160 * lp) * vibrato;
      localEnv = Math.sin(lp * Math.PI);
    } else {
      const lp = (p - 0.38) / 0.62;
      freq = (987.77 + 330 * Math.sin(lp * Math.PI * 0.5)) * vibrato;
      localEnv = Math.sin(Math.min(1, lp * 3) * (Math.PI / 2)) * Math.pow(1 - lp, 0.8);
    }
    return localEnv * 0.36 * (Math.sin(2 * Math.PI * freq * t) + 0.28 * Math.sin(4 * Math.PI * freq * t));
  }),
);

// 8c. Hypnotist fart-hit reaction: comical startled squeak-gasp ("Eek!")
writeWav(
  'hypnotist-hit.wav',
  render(0.22, (t, d) => {
    const p = t / d;
    const env = Math.sin(Math.min(1, p * 6) * (Math.PI / 2)) * Math.pow(1 - p, 1.2);
    const freq = 620 + 480 * Math.sin(p * Math.PI) + 70 * Math.sin(2 * Math.PI * 28 * t);
    return env * 0.44 * (Math.sin(2 * Math.PI * freq * t) + 0.25 * Math.sin(3 * Math.PI * freq * t));
  }),
);

// 8d. Hypnotist defeat: exaggerated cartoon dizzy slide whistle down + silly twirl chime
writeWav(
  'hypnotist-defeat.wav',
  render(0.46, (t, d) => {
    const p = t / d;
    const env = Math.min(1, t / 0.015) * Math.pow(1 - p, 0.8);
    const wobble = 1 + 0.09 * Math.sin(2 * Math.PI * 16 * t);
    const slide = 960 * Math.pow(0.24, p) * wobble;
    const chime = 0.22 * Math.sin(2 * Math.PI * (slide * 1.5) * t);
    return env * (0.45 * Math.sin(2 * Math.PI * slide * t) + chime);
  }),
);

// 9. Background music: 8.0-second seamless loopable cheerful chiptune adventure loop
const melody = [
  523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 523.25,
  587.33, 698.46, 880.0, 698.46, 783.99, 659.25, 587.33, 523.25,
];
const bass = [
  130.81, 130.81, 196.0, 196.0, 174.61, 174.61, 130.81, 196.0,
  146.83, 146.83, 174.61, 174.61, 196.0, 196.0, 130.81, 196.0,
];

writeWav(
  'music.wav',
  render(8.0, (t, d) => {
    const stepDur = d / melody.length;
    const step = Math.min(melody.length - 1, Math.floor(t / stepDur));
    const localT = t - step * stepDur;
    const noteEnv = Math.sin(Math.min(1, localT / 0.03) * (Math.PI / 2)) * Math.exp(-localT * 3.8);
    const mFreq = melody[step];
    const bFreq = bass[step];
    const lead = 0.22 * noteEnv * (Math.sin(2 * Math.PI * mFreq * t) + 0.15 * Math.sin(4 * Math.PI * mFreq * t));
    const low = 0.16 * Math.sin(2 * Math.PI * bFreq * t);
    // Smooth fade at exact boundaries to guarantee zero-click loop
    const edge = Math.min(1, t / 0.015, (d - t) / 0.015);
    return edge * (lead + low);
  }),
);

console.log('Generated 14 procedural WAV audio assets in public/audio/');
