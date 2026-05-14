"use client";

// Simple Web Audio API Sound Generator for Ringing/Calling Tones
// This mimics the 'WhatsApp' experience without needing external assets.

let audioCtx: AudioContext | null = null;

function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  return audioCtx;
}

export const playTone = (frequency: number, type: OscillatorType, duration: number) => {
  const ctx = getAudioCtx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, ctx.currentTime);
  
  gain.gain.setValueAtTime(0.1, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start();
  osc.stop(ctx.currentTime + duration);
};

export class CallSoundManager {
  private interval: any = null;

  playRinging() {
    if (this.interval) return;
    this.interval = setInterval(() => {
      // WhatsApp-like double beep ringing
      playTone(400, "sine", 0.4);
      setTimeout(() => playTone(400, "sine", 0.4), 150);
    }, 2000);
  }

  playCalling() {
    if (this.interval) return;
    this.interval = setInterval(() => {
      // WhatsApp-style outgoing tone (single pulse)
      playTone(480, "sine", 0.8);
    }, 2500);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }
}
