// Small procedural synth. All sources are unlocked on the first user gesture.
export class Sound {
  constructor(enabled) {
    this.enabled = enabled;
    this.lastEat = -1;
    this.sleep = false;
  }
  start() {
    if (!this.enabled) return;
    try {
      if (this.ctx) {
        if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
        return;
      }
      const c = (this.ctx = new (window.AudioContext ||
        window.webkitAudioContext)());
      this.bus = c.createGain();
      this.bus.gain.value = 0.54;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -15;
      this.bus.connect(comp).connect(c.destination);
      const buffer = (this.buffer = c.createBuffer(
          1,
          c.sampleRate * 3,
          c.sampleRate,
        )),
        ar = buffer.getChannelData(0);
      for (let i = 0; i < ar.length; i++) ar[i] = Math.random() * 2 - 1;
      const water = c.createBufferSource(),
        f = c.createBiquadFilter(),
        lfo = c.createOscillator(),
        mod = c.createGain(),
        g = c.createGain();
      lfo.frequency.value = 0.09;
      mod.gain.value = 148;
      f.frequency.value = 384;
      g.gain.value = 0.114;
      lfo.connect(mod).connect(f.frequency);
      lfo.start();
      water.buffer = buffer;
      water.loop = true;
      water.connect(f).connect(g).connect(this.bus);
      water.start();
      for (let key of [110, 164.81, 220.34, 329.6]) {
        const o = c.createOscillator(),
          v = c.createGain(),
          l = c.createOscillator(),
          m = c.createGain();
        l.frequency.value = 0.04 + key * 0.0003;
        m.gain.value = 0.009;
        v.gain.value = 0.012;
        o.frequency.value = key;
        l.connect(m).connect(v.gain);
        l.start();
        o.connect(v).connect(this.bus);
        o.start();
      }
      this.delay = c.createDelay();
      this.delay.delayTime.value = 0.195;
      const echo = c.createGain();
      echo.gain.value = 0.19;
      this.delay.connect(echo).connect(this.bus);
      echo.connect(this.delay);
    } catch (e) {
      this.ctx = null;
    }
  }
  quiet(sleep) {
    this.sleep = sleep;
    if (!this.bus) return;
    this.bus.gain.setTargetAtTime(
      this.enabled && !sleep ? 0.54 : 0,
      this.ctx.currentTime,
      0.025,
    );
  }
  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) this.start();
    this.quiet(false);
    this.play("click");
  }
  note(hz, end, dur, vol = 0.2, wait = 0, type = "sine") {
    const c = this.ctx,
      t = c.currentTime + wait,
      g = c.createGain(),
      o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(end, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.bus);
    g.connect(this.delay);
    o.start(t);
    o.stop(t + dur + 0.01);
  }
  wash(freq, end, dur, gain) {
    const c = this.ctx,
      t = c.currentTime,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.buffer;
    f.type = "bandpass";
    f.Q.value = 0.84;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(end, t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.034);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.bus);
    s.start(t);
    s.stop(t + dur + 0.01);
  }
  play(k, num = 0) {
    if (!this.ctx || !this.enabled || this.sleep) return;
    const n = (...a) => this.note(...a),
      arp = (arr, d = 0.094) =>
        arr.forEach((f, i) => n(f, f * 1.005, 0.72, 0.18, i * d));
    switch (k) {
      case "eat": {
        if (this.ctx.currentTime - this.lastEat < 0.045) return;
        this.lastEat = this.ctx.currentTime;
        const f = [330, 392, 440, 494, 587, 660, 784, 880, 988, 1175][
          Math.min(9, num - 1)
        ];
        n(174, 556, 0.132, 0.36);
        n(f * 0.84, f * 1.06, 0.28, 0.18, 0.031);
        if (num % 5 === 0) arp([f * 0.667, f, f * 1.5], 0.057);
        break;
      }
      case "skill":
        if (!num) {
          this.wash(480, 3400, 0.34, 0.41);
          n(140, 520, 0.25, 0.24);
        } else if (num === 1) {
          this.wash(1800, 200, 0.9, 0.3);
          arp([392, 494, 587, 784]);
        } else {
          n(198, 46, 0.82, 0.41);
          this.wash(560, 2500, 0.57, 0.56);
          arp([660, 440, 330]);
        }
        break;
      case "hit":
        this.wash(1300, 85, 0.38, 0.6);
        n(186, 44, 0.32, 0.49, 0, "triangle");
        break;
      case "warn":
      case "zone":
        for (let i = 0; i < 2; i++)
          n(565, 430, 0.19, 0.13, i * 0.205, "triangle");
        break;
      case "strike":
        this.wash(2800, 340, 0.28, 0.26);
        break;
      case "weak":
        n(715, 995, 0.21, 0.12);
        break;
      case "evolve":
      case "picked":
        arp(k === "evolve" ? [330, 494, 660, 784, 988, 1318] : [494, 659, 988]);
        break;
      case "counter":
        arp([784, 988, 1175]);
        break;
      case "won":
        arp([262, 330, 392, 523, 660, 784, 1047, 1318], 0.125);
        break;
      case "lost":
        arp([392, 330, 247, 196, 147], 0.18);
        break;
      default:
        n(495, 700, 0.17, 0.13);
    }
  }
}
