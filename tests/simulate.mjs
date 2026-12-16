import { World, rng } from "../src/world.js";
import { writeFileSync } from "node:fs";
export function run(seed, style) {
  const random = rng(seed),
    w = new World(seed);
  let angle = 0,
    x = 0,
    y = 0,
    track = [];
  for (let i = 0; i < 60 * 320; i++) {
    if (w.state === "evolve") {
      track.push(Math.round(w.t));
      w.choose(w.choices[0].key);
    }
    if (w.state !== "play") break;
    if (i % 12 === 0 && style !== "idle") {
      let { p } = w,
        score = 0,
        target = null,
        aim = null;
      if (style !== "drift")
        for (let a of w.items) {
          if (a.out) continue;
          const dx = a.x - p.x,
            dy = a.y - p.y,
            d = Math.hypot(dx, dy) / p.r;
          if (d > 8) continue;
          if (a.mode === "aim") aim = a;
          if (!w.canEat(a)) continue;
          const s =
            Math.pow(a.sp.xp, 0.6) / (d + 0.1) + (a.mode === "weak" ? 4 : 0);
          if (s > score) {
            score = s;
            target = a;
          }
        }
      if (i % 60 === 0) angle += (random() - 0.5) * 3.3;
      if (target) angle = Math.atan2(target.y - p.y, target.x - p.x);
      if (style === "dodge" && aim && aim.timer < 0.64) {
        angle = Math.atan2(aim.ty, aim.tx) + Math.PI / 2;
      }
      x = Math.cos(angle);
      y = Math.sin(angle);
      if (style === "dodge") {
        if (aim && aim.timer < 0.45) w.use(0, x, y);
        else if (p.energy > 58 && w.ready(1)) w.use(1);
        else if (p.energy > 80 && w.ready(2)) w.use(2);
      }
    }
    w.step(1 / 60, x, y);
  }
  return {
    seed,
    style,
    state: w.state,
    time: Math.round(w.t),
    lv: w.lv + 1,
    track: track.join("/"),
    eat: w.eaten,
    hits: w.hits,
    counters: w.counters,
    hunts: w.hunts,
    hp: Math.round(w.p.hp),
  };
}
const count = Number(process.argv[2]) || 5,
  all = [];
for (let style of ["idle", "drift", "hunt", "dodge"]) {
  const a = Array.from({ length: count }, (_, i) => run(i + 40, style));
  all.push(...a);
  if (!process.argv[3]) console.table(a);
}
if (process.argv[3])
  writeFileSync(process.argv[3], JSON.stringify(all, null, 2));
for (const style of ["idle", "drift", "hunt", "dodge"]) {
  const group = all.filter((a) => a.style === style),
    wins = group.filter((a) => a.state === "won"),
    lost = group.filter((a) => a.state === "lost");
  const mean = (a, k) =>
    (a.reduce((s, row) => s + row[k], 0) / a.length).toFixed(1);
  console.log({
    style,
    n: group.length,
    won: wins.length,
    lost: lost.length,
    timeout: group.length - wins.length - lost.length,
    time: mean(group, "time"),
    hits: mean(group, "hits"),
    counters: mean(group, "counters"),
    food: mean(group, "eat"),
  });
}
