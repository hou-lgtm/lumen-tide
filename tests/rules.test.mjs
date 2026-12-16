import test from "node:test";
import { strict as assert } from "node:assert";
import { World } from "../src/world.js";
import { radii, goals } from "../src/species.js";
const step = (w, n, x = 0, y = 0) => {
  for (let i = 0; i < n; i++) w.step(1 / 60, x, y);
};
const isolate = (w = new World(4)) => {
  w.items = [];
  w.nextEvent = Infinity;
  return w;
};
const position = (a, x, y) =>
  Object.assign(a, {
    x,
    y,
    vx: 0,
    vy: 0,
    ax: 0,
    ay: 0,
    cd: 0,
    fade: 1,
    out: 0,
  });
test("one small target is consumed, one oversized target is not", () => {
  const w = new World(2);
  w.items = [
    position(w.items[0], 0.6, 0),
    position(
      w.items.find((a) => a.type === 5),
      0,
      0.4,
    ),
  ];
  step(w, 10);
  assert.equal(w.eaten, 1);
  assert.ok(w.p.r > 1);
  assert.ok(!w.items[1].out);
});
test("combo increases reward and ends after interruption", () => {
  const w = new World(42),
    a = w.items[0],
    b = w.items[1];
  w.absorb(a);
  const score = w.score,
    xp = w.xp;
  w.absorb(b);
  assert.equal(w.combo, 2);
  assert.ok(w.score > score * 2);
  assert.ok(w.xp > xp * 2);
  step(isolate(w), 170);
  assert.equal(w.combo, 0);
  assert.equal(w.peak, 2);
});
test("dash has a cost, invulnerability, cooldown and stamina recovery", () => {
  const w = isolate();
  assert.ok(w.use(0, 1, 0));
  assert.equal(w.p.energy, 78);
  assert.equal(w.use(0), false);
  step(w, 10);
  assert.ok(w.p.x > 1.5 && w.p.inv > 0);
  step(w, 168);
  assert.equal(w.p.energy, 100);
  assert.equal(w.cd[0], 0);
  w.p.energy = 16;
  assert.equal(w.use(1), false);
});
test("pull works, area skill does not consume an active giant", () => {
  for (const k of [1, 2]) {
    const w = new World(8);
    w.items = [
      position(w.items[0], 2.45, 0),
      position(w.items.at(-1), 0, 2.65),
    ];
    w.use(k);
    step(w, 29);
    assert.equal(w.eaten, 1);
    assert.ok(!w.items[1].out);
  }
});
test("four bounded phases, choices freeze simulation and cannot repeat", () => {
  const w = new World(9);
  let count = 0;
  for (let i = 0; i < 4; i++) {
    w.xp = goals[i] - 1;
    w.absorb(w.items[i]);
    assert.equal(w.p.r, radii[i + 1]);
    if (i === 3) break;
    assert.equal(w.state, "evolve");
    assert.equal(new Set(w.choices).size, 3);
    const t = w.t;
    step(w, 90, 1, 0);
    assert.equal(w.t, t);
    assert.ok(!w.choose("invalid"));
    assert.ok(w.choices.every((c) => !w.perks[c.key]));
    assert.ok(w.choose(w.choices[0].key));
    count++;
  }
  assert.equal(count, 3);
  assert.equal(w.state, "won");
  const score = w.score;
  step(w, 500);
  assert.equal(w.score, score);
  assert.equal(w.p.r, 3.25);
});
test("oxygen depletion and injury never shrink the player", () => {
  const w = new World(2),
    a = w.items.at(-1);
  w.absorb(w.items[0]);
  const r = w.p.r;
  isolate(w);
  w.event(0);
  Object.assign(w.zone, { x: 0, y: 0, t: 0 });
  step(w, 60);
  assert.ok(w.p.hp < 94 && w.p.food < 94);
  a.tx = 1;
  a.ty = 0;
  w.hurt(a);
  step(w, 8);
  assert.ok(w.p.x > 0);
  assert.equal(w.p.r, r);
});
test("hunger can kill, current has delayed force, swarm has delayed spawn", () => {
  const w = isolate();
  w.p.food = 0;
  step(w, 1000);
  assert.equal(w.state, "lost");
  assert.equal(w.cause, "饥饿");
  const u = isolate();
  u.event(1);
  Object.assign(u.zone, { x: 0, y: 0, angle: 0 });
  step(u, 140);
  assert.equal(u.p.x, 0);
  step(u, 70);
  assert.ok(u.p.x > 2);
  const v = new World(9);
  v.event(2);
  assert.ok(!v.zone.spawned);
  step(v, 180);
  assert.ok(v.zone.spawned);
  assert.ok(v.items.some((a) => a.type === 6 && a.r === 1.22));
});
test("predator targets, telegraphs, hits and recovers without free reversal", () => {
  const w = new World(7);
  let a = w.items.find((a) => a.type === 6);
  w.items = [position(a, 5, 0)];
  w.t = 5;
  w.lock = 0;
  step(w, 6);
  assert.equal(a.mode, "aim");
  assert.equal(w.p.hp, 100);
  step(w, 60);
  assert.equal(a.mode, "leap");
  step(w, 25);
  assert.equal(a.mode, "rest");
  assert.equal(w.hits, 1);
  assert.ok(w.p.hp < 80);
  assert.ok(!w.canEat(a));
});
test("side-step opens a temporary counter window", () => {
  const w = new World(7);
  let a = w.items.find((a) => a.type === 6);
  w.items = [position(a, 4, 0)];
  w.t = 5;
  w.lock = 0;
  step(w, 31);
  w.use(0, 0, 1);
  step(w, 60, 0, 1);
  assert.equal(w.hits, 0);
  assert.equal(a.mode, "weak");
  assert.ok(w.canEat(a));
  position(a, w.p.x, w.p.y);
  step(w, 1);
  assert.equal(w.counters, 1);
  assert.equal(w.eaten, 1);
});
test("ecosystem runs autonomously and pool stays bounded", () => {
  const w = new World(64);
  const n = w.items.length;
  step(w, 420);
  assert.ok(w.hunts > 1);
  assert.equal(w.items.length, n);
  for (let a of w.items) assert.ok(Number.isFinite(a.x + a.y + a.angle));
});
test("fixed seed produces deterministic outcomes", () => {
  const w = new World(76),
    v = new World(76);
  step(w, 200, 0, 1);
  step(v, 200, 0, 1);
  assert.deepEqual(w.p, v.p);
  assert.equal(w.score, v.score);
});
