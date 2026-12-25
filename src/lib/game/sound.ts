import type { Sound } from "./realm";

const score: Record<Sound, readonly number[]> = {
  sword: [220, 115], fire: [156, 230, 345], dash: [660, 990],
  pickup: [988, 1480], upgrade: [494, 659, 831, 988], level: [392, 494, 587, 784, 988, 1175],
  portal: [330, 494, 659, 988], hurt: [139, 83], dead: [330, 294, 220, 165], kill: [131, 98], click: [620, 831],
};

export class GameAudio {
  private context?: AudioContext;
  private theme?: GainNode;
  private enabled = true;

  setEnabled(value: boolean) {
    this.enabled = value;
    if (!value) this.stopTheme();
  }

  unlock() {
    if (!this.enabled || typeof AudioContext === "undefined") return;
    try {
      this.context ??= new AudioContext();
      if (this.context.state === "suspended") void this.context.resume().catch(() => {});
    } catch { this.enabled = false; }
  }

  play(id: Sound) {
    const audio = this.context;
    if (!this.enabled || !audio) return;
    const long = id === "level" || id === "dead" || id === "upgrade" || id === "portal";
    const length = id === "dead" ? .21 : long ? .105 : .056;
    score[id].forEach((freq, i) => {
      const start = audio.currentTime + length * .79 * i;
      const tone = audio.createOscillator();
      const envelope = audio.createGain();
      tone.type = id === "sword" || id === "kill" ? "sawtooth" : long ? "square" : "triangle";
      tone.frequency.setValueAtTime(freq, start);
      if (id === "sword" || id === "fire") tone.frequency.exponentialRampToValueAtTime(freq * .45, start + length);
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.linearRampToValueAtTime(long ? .024 : .04, start + .005);
      envelope.gain.exponentialRampToValueAtTime(.0001, start + length * 1.5);
      tone.connect(envelope).connect(audio.destination);
      tone.start(start);
      tone.stop(start + length * 1.55);
    });
  }

  prologue() {
    this.stopTheme();
    this.unlock();
    const audio = this.context;
    if (!audio || !this.enabled) return;
    const master = this.theme = audio.createGain();
    master.connect(audio.destination);
    const start = audio.currentTime;
    function note(freq: number, when: number, seconds: number, amount: number, attack: number) {
      const a = audio!;
      const osc = a.createOscillator();
      const envelope = a.createGain();
      osc.type = freq < 300 ? "triangle" : "sine";
      osc.frequency.value = freq;
      const t = start + when;
      envelope.gain.setValueAtTime(.00001, t);
      envelope.gain.linearRampToValueAtTime(amount, t + attack);
      envelope.gain.exponentialRampToValueAtTime(.00001, t + seconds);
      osc.connect(envelope).connect(master);
      osc.start(t); osc.stop(t + seconds);
    }
    [[73.42,110,146.83,220,293.66], [58.27,87.31,116.54,174.61,261.63], [65.41,98,130.81,196,293.66], [73.42,110,146.83,220,329.63]].forEach((chord, j) => {
      chord.forEach((freq, i) => { note(freq, j * 2.3, 4.6, .046, .52); note(freq * 4, .12 + i * .32 + j * 2.3, 2.7, .025, .023); });
    });
    note(1174.66, 3.1, 4.1, .035, .012);
    note(587.33, 6.22, 4.2, .046, .054);
  }

  stopTheme() {
    if (this.theme && this.context) this.theme.gain.setTargetAtTime(0, this.context.currentTime, .13);
    this.theme = undefined;
  }

  close() { void this.context?.close().catch(() => {}); }
}
