let audioCtx: AudioContext | null = null;
let isMuted = false;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined' || isMuted) return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setSoundMuted(muted: boolean) {
  isMuted = muted;
}

export function getSoundMuted(): boolean {
  return isMuted;
}

function playTone(freq: number, durationSec: number, type: OscillatorType = 'sine', volume = 0.08, delaySec = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  } catch {
    // Ignore Web Audio failures in headless environments
  }
}

export function playSuccessChime() {
  playTone(523.25, 0.14, 'triangle', 0.09, 0);
  playTone(659.25, 0.16, 'triangle', 0.09, 0.09);
  playTone(783.99, 0.24, 'triangle', 0.1, 0.18);
}

export function playSoftTap() {
  playTone(440, 0.07, 'sine', 0.05, 0);
}

export function playWheelSpinFx() {
  playTone(330, 0.08, 'triangle', 0.06, 0);
  playTone(392, 0.08, 'triangle', 0.06, 0.1);
  playTone(493.88, 0.12, 'triangle', 0.07, 0.2);
}

export function playAlertGo() {
  playTone(880, 0.18, 'triangle', 0.11, 0);
}

export function playFanfare() {
  playTone(523.25, 0.12, 'triangle', 0.1, 0);
  playTone(659.25, 0.12, 'triangle', 0.1, 0.08);
  playTone(783.99, 0.14, 'triangle', 0.11, 0.16);
  playTone(1046.5, 0.28, 'triangle', 0.12, 0.24);
}

export function playWrongTone() {
  playTone(240, 0.14, 'sawtooth', 0.06, 0);
  playTone(185, 0.22, 'sawtooth', 0.06, 0.11);
}

