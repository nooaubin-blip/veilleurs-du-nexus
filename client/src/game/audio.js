// Moteur audio procédural du jeu (Web Audio API).
// Aucun fichier son externe : la musique d'ambiance est générative et les
// bruitages sont synthétisés à la volée. Le module est un singleton tolérant
// aux navigateurs sans Web Audio (toutes les fonctions deviennent des no-op).

let ctx = null;
let master = null;
let musicBus = null;
let sfxBus = null;
let musicVolume = 0.6;
let sfxVolume = 0.9;
let muted = false;
let noiseBuffer = null;

function supported() {
  return typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
}

// Crée le contexte audio et le graphe de gain à la première utilisation.
function ensure() {
  if (ctx) return ctx;
  if (!supported()) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(ctx.destination);
  musicBus = ctx.createGain();
  musicBus.gain.value = musicVolume;
  musicBus.connect(master);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = sfxVolume;
  sfxBus.connect(master);
  return ctx;
}

// À appeler sur une interaction utilisateur : débloque la lecture automatique.
export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

// Volume de la musique (buses séparées : musique / bruitages).
export function setMusicVolume(v) {
  musicVolume = Math.max(0, Math.min(1, Number(v) || 0));
  if (musicBus) musicBus.gain.value = musicVolume;
}

// Volume des effets sonores.
export function setSfxVolume(v) {
  sfxVolume = Math.max(0, Math.min(1, Number(v) || 0));
  if (sfxBus) sfxBus.gain.value = sfxVolume;
}

export function setMuted(m) {
  muted = Boolean(m);
  if (master) master.gain.value = muted ? 0 : 1;
}

export function isMuted() {
  return muted;
}

// --- Briques de synthèse ---------------------------------------------------

function tone(dest, { freq = 440, type = 'sine', dur = 0.2, gain = 0.3, attack = 0.006, slideTo = null, delay = 0 }) {
  const c = ensure();
  if (!c || !dest) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(1, freq), t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), t0 + Math.max(0.001, attack));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(dest);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

function getNoise(c) {
  if (noiseBuffer) return noiseBuffer;
  const len = Math.floor(c.sampleRate * 0.5);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buf;
  return buf;
}

function noise(dest, { dur = 0.2, gain = 0.3, filter = 1500, q = 1, type = 'lowpass', delay = 0 }) {
  const c = ensure();
  if (!c || !dest) return;
  const t0 = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = getNoise(c);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = filter;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(t0);
  src.stop(t0 + dur + 0.03);
}

// --- Bruitages -------------------------------------------------------------

const SFX = {
  click: () => tone(sfxBus, { freq: 620, slideTo: 420, type: 'triangle', dur: 0.09, gain: 0.16 }),
  buy: () => {
    tone(sfxBus, { freq: 523.25, type: 'sine', dur: 0.12, gain: 0.22 });
    tone(sfxBus, { freq: 783.99, type: 'sine', dur: 0.16, gain: 0.2, delay: 0.08 });
  },
  sell: () => {
    tone(sfxBus, { freq: 440, slideTo: 220, type: 'triangle', dur: 0.18, gain: 0.2 });
    noise(sfxBus, { dur: 0.12, gain: 0.1, filter: 2500 });
  },
  place: () => {
    tone(sfxBus, { freq: 180, slideTo: 120, type: 'sine', dur: 0.16, gain: 0.28 });
    noise(sfxBus, { dur: 0.08, gain: 0.12, filter: 900 });
  },
  reroll: () => {
    for (let i = 0; i < 3; i += 1) {
      tone(sfxBus, { freq: 500 + i * 160, type: 'square', dur: 0.06, gain: 0.11, delay: i * 0.05 });
    }
  },
  lock: () => tone(sfxBus, { freq: 900, slideTo: 300, type: 'square', dur: 0.1, gain: 0.14 }),
  levelup: () => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      tone(sfxBus, { freq: f, type: 'triangle', dur: 0.18, gain: 0.18, delay: i * 0.07 })
    );
  },
  attack: () => {
    noise(sfxBus, { dur: 0.09, gain: 0.16, filter: 2200 });
    tone(sfxBus, { freq: 300, slideTo: 160, type: 'sawtooth', dur: 0.1, gain: 0.1 });
  },
  hit: () => {
    noise(sfxBus, { dur: 0.16, gain: 0.26, filter: 1200 });
    tone(sfxBus, { freq: 150, slideTo: 80, type: 'sine', dur: 0.14, gain: 0.2 });
  },
  ability: () => {
    tone(sfxBus, { freq: 300, slideTo: 900, type: 'sawtooth', dur: 0.35, gain: 0.15 });
    noise(sfxBus, { dur: 0.3, gain: 0.13, filter: 3000, type: 'highpass' });
  },
  victory: () => {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
      tone(sfxBus, { freq: f, type: 'triangle', dur: 0.3, gain: 0.2, delay: i * 0.1 })
    );
  },
  defeat: () => {
    [392, 349.23, 293.66, 220].forEach((f, i) =>
      tone(sfxBus, { freq: f, type: 'sine', dur: 0.4, gain: 0.2, delay: i * 0.13 })
    );
  },
  eliminated: () => tone(sfxBus, { freq: 110, slideTo: 60, type: 'sine', dur: 0.9, gain: 0.28 }),
  matchStart: () => {
    [392, 523.25, 659.25].forEach((f, i) =>
      tone(sfxBus, { freq: f, type: 'sawtooth', dur: 0.4, gain: 0.14, delay: i * 0.09 })
    );
  },
  error: () => tone(sfxBus, { freq: 220, slideTo: 160, type: 'square', dur: 0.2, gain: 0.14 }),
};

export function playSfx(name) {
  const c = ensure();
  if (!c || muted) return;
  const fn = SFX[name];
  if (!fn) return;
  try {
    fn();
  } catch {
    /* un échec audio ne doit jamais casser le jeu */
  }
}

// --- Musique générative ----------------------------------------------------

// Progression : calm = Am–F–C–G, combat = Dm–Bb–F–G (fréquences en Hz).
const MOODS = {
  calm: {
    tempo: 60,
    chords: [
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
      [261.63, 329.63, 392.0],
      [196.0, 246.94, 293.66],
    ],
    bass: [110.0, 87.31, 130.81, 98.0],
    arp: [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 587.33, 493.88],
    padGain: 0.075,
    arpGain: 0.1,
    bassGain: 0.16,
  },
  combat: {
    tempo: 100,
    chords: [
      [293.66, 349.23, 440.0],
      [233.08, 293.66, 349.23],
      [261.63, 329.63, 392.0],
      [196.0, 246.94, 293.66],
    ],
    bass: [146.83, 116.54, 130.81, 98.0],
    arp: [587.33, 698.46, 880.0, 698.46, 659.25, 783.99, 659.25, 587.33],
    padGain: 0.06,
    arpGain: 0.09,
    bassGain: 0.2,
  },
};

let musicState = null;

function padNote(freq, t0, dur, mood) {
  const c = ctx;
  if (!c) return;
  const g = c.createGain();
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 1500;
  f.Q.value = 0.7;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(mood.padGain, t0 + Math.min(1.3, dur * 0.4));
  g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
  g.connect(f).connect(musicBus);
  for (const detune of [-6, 6]) {
    const osc = c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    osc.detune.value = detune;
    osc.connect(g);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }
}

function bassNote(freq, t0, dur, mood) {
  const c = ctx;
  if (!c) return;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(mood.bassGain, t0 + 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(musicBus);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function pluckNote(freq, t0, dur, mood) {
  const c = ctx;
  if (!c) return;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(mood.arpGain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(musicBus);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

function scheduler() {
  if (!musicState || !ctx) return;
  const mood = MOODS[musicState.mood] || MOODS.calm;
  const beat = 60 / mood.tempo;
  while (musicState.nextTime < ctx.currentTime + 0.6) {
    const t = musicState.nextTime;
    const step = musicState.step;
    const bar = Math.floor(step / 8) % mood.chords.length;
    const inBar = step % 8;

    if (inBar === 0) {
      const chord = mood.chords[bar];
      for (const freq of chord) padNote(freq, t, beat * 7.6, mood);
      bassNote(mood.bass[bar], t, beat * 3.6, mood);
      bassNote(mood.bass[bar], t + beat * 4, beat * 3.6, mood);
    }
    // Arpège léger sur les temps pairs, une octave au-dessus du pad.
    if (inBar % 2 === 0) {
      const idx = (step / 2) % mood.arp.length;
      pluckNote(mood.arp[idx] * (inBar === 0 ? 1 : 0.5), t, beat * 0.9, mood);
    }
    musicState.nextTime += beat;
    musicState.step += 1;
  }
}

export function startMusic(mood = 'calm') {
  const c = ensure();
  if (!c) return;
  if (c.state === 'suspended') c.resume().catch(() => {});
  if (musicState && musicState.mood === mood) return;
  stopMusic();
  musicState = { mood, step: 0, nextTime: c.currentTime + 0.12, timer: 0 };
  musicState.timer = setInterval(scheduler, 200);
  scheduler();
}

export function setMood(mood) {
  if (!musicState || musicState.mood === mood || !MOODS[mood]) return;
  musicState.mood = mood;
}

export function stopMusic() {
  if (musicState) {
    clearInterval(musicState.timer);
    musicState = null;
  }
}
