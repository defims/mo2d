// SPDX-License-Identifier: MIT OR Apache-2.0

/**
 * Kernel 5: Arc-Length Audio DSP using Web Audio API.
 * Never auto-plays before user gesture; synthesizes sound strictly from SoundTrigger deltas & audio needle sweeps.
 */
class ArcLengthAudioDSP {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private lastTriggerAt = 0;

  isEnabled(): boolean {
    return this.enabled;
  }

  toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on && !this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (on && this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  triggerTone(freq: number, dur = 0.14, wave: OscillatorType = 'triangle', gainPeak = 0.08): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastTriggerAt < 0.055) return;
    this.lastTriggerAt = now;

    const safeFreq = Math.max(60, Math.min(2400, freq));
    const safeDur = Math.max(0.04, Math.min(0.6, dur));

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(safeFreq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + safeDur + 0.02);
  }
}

export const audioDsp = new ArcLengthAudioDSP();
