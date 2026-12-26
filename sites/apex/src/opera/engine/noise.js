// Stage noises made in code: a shutter, a line running out, the thud of the trap, and a cock in the wrong key. Off until the reader asks (the Sound button).
let ac = null, out = null;
export async function stageNoiseOn() {
  const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!AC) return;
  ac ??= new AC(); out ??= (() => { const g = ac.createGain(); g.gain.value = 0.45; g.connect(ac.destination); return g; })();
  if (ac.state === 'suspended') await ac.resume();
}
const noiseBuf = (len) => { const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
const env = (g, t0, a, peak, r) => { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + r); };
const noise = (t0, len, type, f0, f1, q, peak, a = 0.004) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf(len + 0.05); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + len); env(g, t0, a, peak, len - a); s.connect(f).connect(g).connect(out); s.start(t0); s.stop(t0 + len + 0.05); };
const tone = (t0, len, f0, f1, peak, type = 'sine') => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + len); env(g, t0, 0.005, peak, len - 0.005); o.connect(g).connect(out); o.start(t0); o.stop(t0 + len + 0.02); };
/** kind: clack | run | thud | cock | bump | creak | clap | thunder | hum | chop | clatter | plank | rope */
export function stageNoise(kind) {
  if (!ac || ac.state !== 'running') return; const t = ac.currentTime + 0.02;
  if (kind === 'clack') { noise(t, 0.05, 'bandpass', 2400, 1500, 2.5, 0.9); tone(t, 0.09, 190, 95, 0.8); tone(t + 0.07, 0.05, 420, 300, 0.25); }
  else if (kind === 'bump') { tone(t, 0.16, 120, 60, 0.7); noise(t, 0.08, 'lowpass', 700, 200, 0.7, 0.5, 0.002); }
  else if (kind === 'creak') { tone(t, 0.32, 210, 150, 0.22, 'sawtooth'); noise(t, 0.3, 'bandpass', 900, 500, 6, 0.18); }
  else if (kind === 'thud') { tone(t, 0.35, 78, 38, 1); noise(t, 0.2, 'lowpass', 400, 80, 0.7, 0.8, 0.002); }
  else if (kind === 'clap') for (let i = 0; i < 130; i++) { const f = Math.random() * 3.6, up = Math.min(1, f / 0.5, (3.7 - f) / 1.6), c = 900 + Math.random() * 1300; noise(t + f, 0.03, 'bandpass', c, c * 0.7, 1.6, Math.max(0.01, 0.16 * up * (0.4 + Math.random() * 0.6)), 0.002); } // a small house clapping, each pair of hands its own pitch
  else if (kind === 'thunder') { // balls rolling down a sloped wooden trough (Sabbattini's thunder): a low roll with a few knocks in it
    noise(t, 2.4, 'lowpass', 260, 70, 0.8, 0.9, 0.08);
    for (const [d, f, g] of [[0.12, 70, 0.8], [0.5, 58, 0.6], [0.95, 64, 0.55], [1.5, 50, 0.4]]) tone(t + d, 0.4, f, f * 0.6, g);
  } else if (kind === 'hum') { tone(t, 1.8, 98, 96, 0.22, 'triangle'); tone(t, 1.8, 98.9, 97.5, 0.2, 'triangle'); tone(t, 1.6, 196, 193, 0.06, 'sine'); } // a brass body: two near notes beating slowly
  else if (kind === 'chop') { noise(t, 0.07, 'bandpass', 3000, 1800, 2, 1); tone(t, 0.14, 260, 120, 0.9); noise(t + 0.02, 0.16, 'lowpass', 900, 200, 0.8, 0.5, 0.002); } // one stroke into wood
  else if (kind === 'clatter') { let d = 0; for (let i = 0; i < 6; i++) { const g = 0.75 * 0.72 ** i; tone(t + d, 0.07, 520 - i * 40, 300, g); noise(t + d, 0.05, 'bandpass', 2600, 1600, 3, g * 0.8); d += 0.16 * 0.8 ** i; } } // small brass and timber falling and settling
  else if (kind === 'plank') { tone(t, 0.26, 150, 118, 0.18, 'sawtooth'); noise(t, 0.24, 'bandpass', 620, 420, 7, 0.14); } // a plank taking a man's weight
  else if (kind === 'rope') { // a line taking the strain over a sheave: low, slow, grained
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), am = ac.createOscillator(), amg = ac.createGain();
    s.buffer = noiseBuf(1.0); f.type = 'bandpass'; f.Q.value = 9; f.frequency.setValueAtTime(340, t); f.frequency.linearRampToValueAtTime(260, t + 0.9);
    am.type = 'triangle'; am.frequency.value = 13; amg.gain.value = 0.25; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.25); g.gain.linearRampToValueAtTime(0.0001, t + 0.95);
    am.connect(amg).connect(g.gain); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + 1.0); am.start(t); am.stop(t + 1.0);
  }
  else if (kind === 'run') { // a line running out over a pulley: a rasp that quickens, cut off short
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), am = ac.createOscillator(), amg = ac.createGain();
    s.buffer = noiseBuf(0.7); f.type = 'bandpass'; f.Q.value = 4; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(3600, t + 0.55);
    am.type = 'square'; am.frequency.setValueAtTime(22, t); am.frequency.linearRampToValueAtTime(70, t + 0.55); amg.gain.value = 0.5; g.gain.setValueAtTime(0.45, t); g.gain.linearRampToValueAtTime(0.9, t + 0.5); g.gain.setValueAtTime(0.0001, t + 0.58);
    am.connect(amg).connect(g.gain); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + 0.7); am.start(t); am.stop(t + 0.7);
  } else if (kind === 'cock') { // cock-a-doodle-doo, each leap a tritone or a quarter-tone off: nobody's key
    const notes = [[0, 0.13, 520, 740], [0.17, 0.12, 590, 590], [0.34, 0.45, 835, 905], [0.84, 0.5, 700, 262]];
    for (const [a, len, f0, f1] of notes) {
      const o = ac.createOscillator(), vib = ac.createOscillator(), vg = ac.createGain(), g = ac.createGain(), b1 = ac.createBiquadFilter(), b2 = ac.createBiquadFilter(), sum = ac.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t + a); o.frequency.linearRampToValueAtTime(f1, t + a + len); vib.frequency.value = 9; vg.gain.value = f0 * 0.025; vib.connect(vg).connect(o.frequency);
      b1.type = 'bandpass'; b1.frequency.value = 950; b1.Q.value = 3; b2.type = 'bandpass'; b2.frequency.value = 2700; b2.Q.value = 4; o.connect(b1).connect(sum); o.connect(b2).connect(sum);
      env(g, t + a, 0.025, 0.55, len - 0.02); sum.connect(g).connect(out); o.start(t + a); vib.start(t + a); o.stop(t + a + len + 0.03); vib.stop(t + a + len + 0.03);
    }
  }
}
/** Stop the sound at once (held, or sound turned off, or the credits open) and let it go on again: the context is suspended, so a crow already scheduled waits too. */
/** Whether the sound is going: "none" before Sound is first pressed, else the context's state (for the tests). */
export const stageNoiseState = () => ac?.state ?? 'none';
export function stageNoiseHush(on) { if (!ac) return; if (on) ac.suspend(); else ac.resume(); }
