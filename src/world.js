import {
  species,
  stages,
  goals,
  radii,
  skills,
  traits,
  events,
} from "./species.js";
export const TAU = Math.PI * 2;
export const clamp = (n, l = 0, h = 1) => Math.min(h, Math.max(l, n));
const len = (x, y) => Math.sqrt(x * x + y * y);
export const towards = (a, b, f) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f;
export function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
// Sparse grid. Cell buckets are reused across fixed time steps.
class Grid {
  constructor() {
    this.map = new Map();
    this.pool = [];
    this.around = [];
  }
  rebuild(items, cell) {
    this.cell = cell;
    for (const a of this.map.values()) {
      a.length = 0;
      this.pool.push(a);
    }
    this.map.clear();
    for (const a of items)
      if (!a.out) {
        const k = Math.floor(a.x / cell) + 65536 * Math.floor(a.y / cell);
        let b = this.map.get(k);
        if (!b) this.map.set(k, (b = this.pool.pop() || []));
        b.push(a);
      }
  }
  near(a) {
    const k = Math.floor(a.x / this.cell) + 65536 * Math.floor(a.y / this.cell),
      out = this.around;
    out.length = 0;
    for (let j = -65536; j <= 65536; j += 65536)
      for (let i = -1; i <= 1; i++) {
        let b = this.map.get(k + i + j);
        if (b) for (const n of b) out.push(n);
      }
    return out;
  }
}
const population = [135, 62, 42, 31, 21, 14, 11, 5, 4];
export class World {
  constructor(seed = Date.now(), dispatch = () => {}) {
    this.rand = rng(seed);
    this.emit = dispatch;
    this.grid = new Grid();
    this.p = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      dx: 0,
      dy: 1,
      r: 1,
      angle: Math.PI / 2,
      hp: 100,
      food: 95,
      energy: 100,
      inv: 0,
      boost: 0,
      pull: 0,
      pulse: 0,
      stretch: 0,
      kx: 0,
      ky: 0,
    };
    this.t = 0;
    this.lv = 0;
    this.xp = 0;
    this.score = 0;
    this.combo = 0;
    this.peak = 0;
    this.chain = 0;
    this.eaten = 0;
    this.counters = 0;
    this.hits = 0;
    this.hunts = 0;
    this.perks = {};
    this.cd = [0, 0, 0];
    this.state = "play";
    this.items = [];
    this.nextEvent = 19;
    this.zone = null;
    this.prev = -1;
    this.lock = 8;
    this.tick = 0;
    this.cause = "";
    for (let type = 0; type < population.length; type++)
      for (let j = 0; j < population[type]; j++) {
        const a = {
          id: this.items.length,
          type,
          sp: species[type],
          seed: this.rand() * TAU,
        };
        this.spawn(a, true);
        if (type < 4 && j % 4 !== 0) {
          let b = this.items[a.id - (j % 4)];
          a.x = b.x + this.rand() * 4 - 2;
          a.y = b.y + this.rand() * 4 - 2;
        }
        this.items.push(a);
      }
    // First few seconds offer food in every direction.
    const spots = [
      [0, 0, 2],
      [0, 0.6, 3.1],
      [0, -0.6, 3.6],
      [1, -3.4, 1.4],
      [1, -4.5, 1.1],
      [2, 3, 1.6],
      [3, 5.8, -2],
      [4, -6, 5.3],
      [5, -5, -6],
      [7, 4.8, 6.4],
      [1, 1.4, -3.6],
      [0, -2, -2],
      [0, -2.8, -2.7],
      [0, -3, -3.4],
      [6, 7.5, -9.5],
    ];
    for (const a of this.items)
      if (len(a.x, a.y) < 6.7) {
        a.x += a.x > 0 ? 9 : -9;
      }
    for (const [id, x, y] of spots) {
      const a = this.items.find((n) => n.type === id && !n.first);
      a.x = x;
      a.y = y;
      a.first = true;
    }
  }
  spawn(a, initial = false, x, y) {
    const { p, rand, lv } = this,
      b = a.sp,
      angle = rand() * TAU,
      r = (initial ? Math.sqrt(rand()) * 33 : 21 + rand() * 11) * p.r;
    let scale = 0.884 + rand() * 0.22;
    if (b.enemy) scale *= 1 + 0.22 * lv;
    if (a.type < 3) scale *= 1 + 0.14 * lv;
    a.x = x ?? p.x + Math.cos(angle) * (r + (initial && b.enemy ? 8 : 0));
    a.y = y ?? p.y + Math.sin(angle) * (r + (initial && b.enemy ? 11 : 0));
    a.r = b.r * scale;
    a.angle = angle + 1.8;
    a.vx = 0;
    a.vy = 0;
    a.ax = 0;
    a.ay = 0;
    a.out = 0;
    a.fade = initial ? 1 : 0;
    a.mode = "roam";
    a.timer = 0;
    a.cd = initial ? 4 : 1.4;
    a.bite = 0;
    a.bloom = 0;
    a.z = rand() - 0.5;
  }
  cost(i) {
    return Math.round(skills[i].cost * (this.perks.gill ? 0.85 : 1));
  }
  ready(i) {
    return this.cd[i] <= 0 && this.p.energy >= this.cost(i);
  }
  use(i, ix = 0, iy = 0) {
    if (this.state !== "play" || !this.ready(i)) return false;
    const { p, perks } = this;
    this.cd[i] = skills[i].cd * (i === 0 && perks.jet ? 0.75 : 1);
    p.energy -= this.cost(i);
    if (!i) {
      const d = len(ix, iy);
      if (d > 0.1) {
        p.dx = ix / d;
        p.dy = iy / d;
      }
      p.boost = 0.235;
      p.inv = Math.max(0.33, p.inv);
      p.kx *= 0.1;
      p.ky *= 0.1;
    } else if (i === 1) p.pull = 2.45 + (perks.tide ? 1 : 0);
    else p.pulse = 0.48;
    this.emit("skill", { i });
    return true;
  }
  canEat(a) {
    return a.mode === "weak" || a.r <= (a.sp.enemy ? 0.91 : 0.965) * this.p.r;
  }
  get growth() {
    return clamp(this.xp / goals[this.lv]);
  }
  get reach() {
    return this.p.r * (this.perks.silk ? 1.65 : 1.18);
  }
  get wave() {
    return (this.perks.tide ? 5.32 : 3.8) * this.p.r;
  }
  get scale() {
    return radii[this.lv] + (radii[this.lv + 1] - radii[this.lv]) * this.growth;
  }
  get label() {
    return stages[this.lv];
  }
  finish(win = false) {
    if (this.state !== "play") return;
    this.state = win ? "won" : "lost";
    this.emit("end", { win });
  }
  choose(key) {
    if (this.state !== "evolve" || !this.choices.some((a) => a.key === key))
      return false;
    this.perks[key] = true;
    this.lv++;
    this.xp = 0;
    this.state = "play";
    const { p } = this;
    p.inv = 2;
    p.energy = 100;
    p.hp = Math.min(100, p.hp + 15);
    p.food = Math.min(100, p.food + 18);
    this.chain = Math.max(this.chain, 2.6);
    this.emit("picked", { key });
    return true;
  }
  absorb(a) {
    const { p, perks } = this,
      rare = a.type === 7,
      counter = a.mode === "weak";
    a.out = 1.8 + this.rand() * 2.4;
    this.eaten++;
    this.combo++;
    this.peak = Math.max(this.peak, this.combo);
    this.chain = 2.75 + (perks.chain ? 1.4 : 0);
    let chain = Math.min(10, this.combo - 1);
    const xp =
      a.sp.xp *
      (1 + 0.032 * chain * (perks.chain ? 2 : 1)) *
      (counter ? 1.45 : 1);
    this.xp = Math.min(goals[this.lv], this.xp + xp);
    const zoom = this.scale / p.r;
    p.r = this.scale;
    for (const other of this.items) {
      other.x = p.x + (other.x - p.x) * zoom;
      other.y = p.y + (other.y - p.y) * zoom;
    }
    const pts = Math.round(xp * 10 * (1 + chain * 0.065));
    this.score += pts;
    p.food = Math.min(100, p.food + Math.min(14, 1.08 + xp * 0.29));
    p.hp = Math.min(
      100,
      p.hp + (perks.heart ? 2 : 0) + (rare ? 12 : counter ? 5 : 0),
    );
    p.energy = Math.min(100, p.energy + (rare ? 35 : counter ? 18 : 0.85));
    if (counter) this.counters++;
    p.stretch = Math.min(1, p.stretch + 0.75);
    this.emit("eat", { a, pts, counter, rare });
    if (this.xp >= goals[this.lv]) {
      if (this.lv === goals.length - 1) {
        this.finish(true);
        return;
      }
      this.state = "evolve";
      const bag = traits.filter((t) => !perks[t.key]);
      this.choices = [];
      while (this.choices.length < 3)
        this.choices.push(
          bag.splice(Math.floor(this.rand() * bag.length), 1)[0],
        );
      this.emit("evolve", {});
    }
  }
  hurt(a) {
    const { p } = this;
    if (p.inv > 0) return;
    a.hit = true;
    const n = (a.type === 8 ? 36 : 24) * (this.perks.shield ? 0.62 : 1);
    p.hp = Math.max(0, p.hp - n);
    p.inv = this.perks.shield ? 2.1 : 1.25;
    this.hits++;
    p.kx = a.tx * 14 * p.r;
    p.ky = a.ty * 14 * p.r;
    this.cause = a.sp.name + "的扑击";
    this.emit("hit", { a, n });
    if (!p.hp) this.finish();
  }
  // Neighbours are sampled in staggered groups. Steering is integrated each tick.
  steer(a, x, y, d) {
    const { p, t } = this;
    let sx = Math.cos(a.seed + t * 0.6) * 0.3,
      sy = Math.sin(a.seed * 2 + t * 0.55) * 0.3;
    let nearest = 6 * p.r,
      prey = null,
      threat = null,
      fear = 3.75 * p.r;
    if (a.type !== 0) {
      for (const b of this.grid.near(a)) {
        if (b === a || b.out) continue;
        const dx = b.x - a.x,
          dy = b.y - a.y,
          dist = len(dx, dy) || 0.001;
        if (a.type === b.type) {
          const w =
            dist < (a.r + b.r) * 1.3 ? -0.88 : dist < 5 * p.r ? 0.11 : 0;
          sx += (dx * w) / dist;
          sy += (dy * w) / dist;
        } else if (
          b.r < a.r * 0.73 &&
          a.type >= 4 &&
          a.type !== 7 &&
          dist < nearest &&
          (b.type !== 0 || !a.sp.enemy)
        ) {
          nearest = dist;
          prey = b;
        } else if (
          b.r > a.r * 1.35 &&
          b.type >= 4 &&
          b.type !== 7 &&
          dist < fear
        ) {
          fear = dist;
          threat = b;
        }
      }
      if (threat) {
        sx += (a.x - threat.x) / fear;
        sy += (a.y - threat.y) / fear;
      }
      if (prey) {
        sx += (prey.x - a.x) / nearest;
        sy += (prey.y - a.y) / nearest;
        if (a.bite <= 0 && nearest < a.r + prey.r * 0.44) {
          prey.out = 2 + this.rand() * 2;
          a.bloom = 0.4;
          this.hunts++;
          a.bite = a.sp.enemy ? 2.5 : 4.3;
          this.emit("hunt", { a, prey });
        }
      }
      if (this.canEat(a) && d < (a.type === 7 ? 6.5 : 3.7) * p.r) {
        sx -= (x / d) * 2.2;
        sy -= (y / d) * 2.2;
      }
    }
    let speed = a.sp.speed * Math.pow(p.r, 0.76);
    if (a.type === 2) sx += Math.sin(t * 5 + a.seed) * 0.6;
    if (a.type === 4 || a.type === 5)
      speed *=
        0.5 +
        1.32 *
          Math.pow(
            0.5 + 0.5 * Math.sin(t * (a.type === 5 ? 3.8 : 6) + a.seed),
            3,
          );
    if (a.sp.enemy && !this.canEat(a) && d < 15 * p.r && t > 4 && a.cd <= 0) {
      sx = x / d;
      sy = y / d;
      speed *= 1.24;
      if (d < (a.type === 8 ? 7.45 : 6.1) * p.r && this.lock <= 0) {
        a.mode = "aim";
        a.timer = a.type === 8 ? 1.2 : 0.97;
        this.lock = Math.max(1.56, 3.42 - 0.56 * this.lv);
        a.tx = x / d;
        a.ty = y / d;
        this.emit("warn", { a });
      }
    }
    const factor = speed / Math.max(0.35, len(sx, sy));
    a.ax = sx * factor;
    a.ay = sy * factor;
  }
  attack(a, dt, x, y, d) {
    const { p } = this,
      elite = a.type === 8;
    a.timer -= dt;
    if (a.mode === "aim") {
      if (a.timer > (elite ? 0.57 : 0.69)) {
        a.tx = x / d;
        a.ty = y / d;
      }
      a.angle = Math.atan2(a.ty, a.tx);
      a.vx = -a.tx * p.r * 0.51;
      a.vy = -a.ty * p.r * 0.51;
      a.range = (elite ? 10.8 : 8.7) * p.r;
      if (a.timer <= 0) {
        a.hit = false;
        a.timer = 0.365;
        a.mode = "leap";
        this.emit("strike", { a });
      }
    } else if (a.mode === "leap") {
      const v = a.range / 0.365;
      a.vx = a.tx * v;
      a.vy = a.ty * v;
      if (d < (p.r + a.r) * 0.81) this.hurt(a);
      if (a.timer <= 0) {
        a.mode = a.hit ? "rest" : "weak";
        a.timer = elite ? 1.55 : 2.15;
        a.vx *= 0.06;
        a.vy *= 0.06;
        if (!a.hit) this.emit("weak", { a });
      }
    } else {
      a.vx *= 1 - dt * 4;
      a.vy *= 1 - dt * 4;
      if (a.timer <= 0) {
        a.mode = "roam";
        a.cd = elite ? 2.1 : 3.2;
        a.ax = 0;
        a.ay = 0;
      }
    }
  }
  event(type) {
    const { p, rand } = this;
    const ang = Math.atan2(p.dy, p.dx) + (rand() - 0.5) * 1.24;
    const x = p.x + p.r * 6 * Math.cos(ang),
      y = p.y + p.r * 6 * Math.sin(ang);
    this.zone = {
      x,
      y,
      r: p.r * 5.6,
      angle: ang + 1.46,
      t: -2.8,
      type,
      spawned: false,
      inside: false,
    };
    this.prev = type;
    let i = 0;
    for (const a of this.items)
      if (
        (a.type === 7 || a.type === 1) &&
        len(a.x - p.x, a.y - p.y) > 17 * p.r &&
        i < (a.type === 7 ? 9 : 7)
      ) {
        this.spawn(
          a,
          false,
          x + (rand() - 0.5) * 4 * p.r,
          y + (rand() - 0.5) * 4 * p.r,
        );
        i++;
      }
    this.emit("zone", { type, name: events[type] });
  }
  environment(dt) {
    const { p, rand } = this;
    this.nextEvent -= dt;
    if (this.nextEvent <= 0) {
      let n = Math.floor(rand() * 3);
      if (n === this.prev) n = (n + 1) % 3;
      this.event(n);
      this.nextEvent = 23 + rand() * 11;
    }
    const z = this.zone;
    if (!z) return;
    z.t += dt;
    z.inside = len(z.x - p.x, z.y - p.y) < z.r;
    if (z.t < 0) return;
    if (z.t > 12) {
      this.zone = null;
      return;
    }
    if (z.type === 2 && !z.spawned) {
      let i = 0;
      for (const a of this.items)
        if (
          a.type === 6 &&
          a.mode === "roam" &&
          len(a.x - p.x, a.y - p.y) > 15 * p.r &&
          i < 4
        ) {
          this.spawn(
            a,
            false,
            z.x + Math.cos(i * 1.57) * z.r * 0.85,
            z.y + Math.sin(i * 1.57) * z.r * 0.85,
          );
          i++;
          a.cd = 0.45;
          a.r = p.r * 1.22;
        }
      z.spawned = true;
    }
    if (z.inside) {
      if (!z.type) {
        p.hp -= dt * 7.8;
        p.food = Math.max(0, p.food - dt * 6.1);
        this.cause = "缺氧云团";
      }
      if (z.type === 1) {
        p.x += Math.cos(z.angle) * dt * 4 * p.r;
        p.y += Math.sin(z.angle) * dt * 4 * p.r;
      }
    }
  }
  step(dt, ix = 0, iy = 0) {
    if (this.state !== "play") return;
    this.t += dt;
    this.lock -= dt;
    this.tick++;
    this.chain -= dt;
    if (this.chain <= 0) this.combo = 0;
    const { p, t, perks } = this;
    p.inv = Math.max(0, p.inv - dt);
    p.pull = Math.max(0, p.pull - dt);
    p.pulse = Math.max(0, p.pulse - dt);
    p.boost = Math.max(0, p.boost - dt);
    p.stretch *= Math.exp(-dt * 7);
    for (let i = 0; i < 3; i++) this.cd[i] = Math.max(0, this.cd[i] - dt);
    const m = len(ix, iy);
    if (!p.boost && m > 0.08) {
      p.dx = ix / m;
      p.dy = iy / m;
    }
    const speed = Math.pow(p.r, 0.82) * 5.25 * (perks.jet ? 1.22 : 1);
    const v = p.boost ? speed * 3.55 : speed * clamp(m);
    const f = 1 - Math.exp(-dt * (p.boost ? 32 : 12));
    p.vx += (p.dx * v - p.vx) * f;
    p.vy += (p.dy * v - p.vy) * f;
    p.angle = towards(p.angle, Math.atan2(p.dy, p.dx), 1 - Math.exp(-dt * 13));
    p.x += (p.vx + p.kx) * dt;
    p.y += (p.vy + p.ky) * dt;
    p.kx *= 1 - dt * 6;
    p.ky *= 1 - dt * 6;
    p.energy = Math.min(100, p.energy + dt * 9 * (perks.gill ? 1.55 : 1));
    p.food = Math.max(
      0,
      p.food - dt * (2.25 + 0.27 * this.lv) * (perks.heart ? 0.75 : 1),
    );
    if (!p.food) {
      p.hp -= dt * 6.7;
      this.cause = "饥饿";
    } else if (p.food > 72) p.hp = Math.min(100, p.hp + dt * 0.54);
    this.environment(dt);
    if (p.hp <= 0) {
      p.hp = 0;
      this.finish();
      return;
    }
    if (this.tick % 5 === 1) this.grid.rebuild(this.items, p.r * 6);
    for (const a of this.items) {
      if (a.out > 0) {
        a.out -= dt;
        if (a.out <= 0) this.spawn(a);
        continue;
      }
      const dx = p.x - a.x,
        dy = p.y - a.y,
        d = len(dx, dy) || 0.001;
      if (d > 34 * p.r) {
        this.spawn(a);
        continue;
      }
      a.fade = Math.min(1, a.fade + dt * 2.4);
      a.bite -= dt;
      a.cd -= dt;
      a.bloom = Math.max(0, a.bloom - dt);
      if (a.mode === "roam") {
        if ((this.tick + a.id) % 5 === 0) this.steer(a, dx, dy, d);
        a.vx += (a.ax - a.vx) * dt * 4;
        a.vy += (a.ay - a.vy) * dt * 4;
        a.angle = towards(a.angle, Math.atan2(a.vy, a.vx), dt * 4);
      } else this.attack(a, dt, dx, dy, d);
      if (this.state !== "play") return;
      if (this.canEat(a)) {
        const close = this.reach + a.r * 0.68;
        const wave =
          p.pulse > 0 && d < this.wave * Math.min(1, (0.48 - p.pulse) * 3.6);
        if (d < close || wave || (p.pull && d < 4.95 * p.r)) {
          const s = wave ? 24 : p.pull ? 6 : 4.5;
          a.x += dx * dt * s;
          a.y += dy * dt * s;
          if (wave || d < p.r * (p.boost ? 1.42 : 1.02) + a.r * 0.68) {
            this.absorb(a);
            if (this.state !== "play") return;
            continue;
          }
        }
      }
      if (this.zone?.type === 1 && this.zone.t >= 0) {
        const z = this.zone;
        if (len(a.x - z.x, a.y - z.y) < z.r) {
          a.x += Math.cos(z.angle) * dt * 2.5 * p.r;
          a.y += Math.sin(z.angle) * dt * 2.5 * p.r;
        }
      }
      a.x += a.vx * dt;
      a.y += a.vy * dt;
    }
  }
}
