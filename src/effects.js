import { TAU, clamp } from "./world.js";
import { screenBox } from "./viewport.js";
import { events } from "./species.js";
export class Effects {
  constructor(el) {
    this.el = el;
    this.c = el.getContext("2d");
    this.resize();
    this.reset();
  }
  reset() {
    this.flash = 0;
    this.rings = [];
    this.labels = [];
    this.age = 0;
  }
  resize() {
    const d = Math.min(devicePixelRatio || 1, 1.75);
    this.el.width = screenBox.width * d;
    this.el.height = screenBox.height * d;
    this.c.setTransform(d, 0, 0, d, 0, 0);
  }
  clear() {
    this.c.clearRect(0, 0, screenBox.width, screenBox.height);
  }
  ring(a, col, max, ttl = 0.5) {
    this.rings.push({ x: a.x, y: a.y, t: 0, col, max, ttl });
  }
  label(a, text, col = "#ffeb9e", size = 17) {
    if (this.labels.length > 9) this.labels.shift();
    this.labels.push({
      x: a.x,
      y: a.y,
      text,
      col,
      size,
      t: 0,
      shift: (Math.random() - 0.5) * 16,
    });
  }
  score(pts, counter, rare) {
    const last = this.labels[this.labels.length - 1];
    if (last?.group && last.t < 0.18 && !counter && !last.counter) {
      last.pts += pts;
      last.text = "+" + last.pts;
      if (rare) last.col = "#ffdf86";
      return;
    }
    this.labels.push({
      group: true,
      counter,
      pts,
      text: (counter ? "反猎  " : "") + "+" + pts,
      col: counter || rare ? "#ffdf86" : "#c4fff4",
      size: counter ? 19 : 15,
      t: 0,
    });
  }
  draw(world, sea, stick, dt) {
    this.clear();
    const c = this.c,
      { p, t, zone: z } = world,
      { W, H } = sea;
    const k = sea.unit / sea.cr,
      X = (x) => (x - sea.ox) * k + W / 2,
      Y = (y) => (sea.oy - y) * k + H / 2;
    const x = X(p.x),
      y = Y(p.y),
      r = p.r * k;
    const round = (
      x,
      y,
      r,
      col,
      width = 1,
      fill = null,
      from = 0,
      to = TAU,
    ) => {
      c.beginPath();
      c.arc(x, y, Math.max(0.1, r), from, to);
      if (fill) {
        c.fillStyle = fill;
        c.fill();
      }
      if (col) {
        c.lineWidth = width;
        c.strokeStyle = col;
        c.stroke();
      }
    };
    const caption = (txt, x, y, col, size) => {
      c.font = "800 " + size + 'px "Microsoft YaHei UI",system-ui';
      c.lineWidth = 3.5;
      c.lineJoin = "round";
      c.textAlign = "center";
      c.strokeStyle = "#03162dbb";
      c.strokeText(txt, x, y);
      c.fillStyle = col;
      c.fillText(txt, x, y);
    };
    c.save();
    if (z) {
      const u = X(z.x),
        v = Y(z.y),
        R = z.r * k,
        col = ["#cc95ff", "#68edff", "#ff7888"][z.type];
      const g = c.createRadialGradient(u, v, 0, u, v, R);
      g.addColorStop(0, col + "06");
      g.addColorStop(0.84, col + "22");
      g.addColorStop(1, col + "63");
      if (z.t < 0) c.setLineDash([10, 6]);
      c.globalAlpha = clamp(12 - z.t) * (0.78 + 0.22 * Math.sin(t * 6));
      round(u, v, R, col, 2, g);
      c.setLineDash([]);
      c.save();
      c.translate(u, v);
      c.rotate(-z.angle);
      for (let j = 0; j < 24; j++) {
        const f = (t * (z.type === 1 ? 0.88 : 0.18) + j * 0.193) % 1,
          dx = R * (f * 1.7 - 0.85),
          dy = R * 0.75 * Math.sin(j * 8.6);
        if (dx * dx + dy * dy > 0.82 * R * R) continue;
        if (z.type === 1) {
          c.strokeStyle = col + "91";
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(dx - 23, dy);
          c.lineTo(dx + 4, dy);
          c.moveTo(dx - 2, dy - 5);
          c.lineTo(dx + 4, dy);
          c.lineTo(dx - 2, dy + 5);
          c.stroke();
        } else round(dx, dy, 2 + 5 * f, col + "68", 1);
      }
      c.restore();
      c.globalAlpha = 1;
      if (u > -R && u < W + R && v > -R && v < H + R)
        caption(
          events[z.type] +
            (z.t < 0 ? "  " + Math.ceil(-z.t) : z.inside ? " · 离开区域" : ""),
          clamp(u, 78, W - 78),
          clamp(v - R * 0.7, 106, H - 110),
          col,
          14,
        );
    }
    if (this.flash > 0 || p.hp < 29) {
      const g = c.createRadialGradient(
        W / 2,
        H / 2,
        10,
        W / 2,
        H / 2,
        Math.max(W, H) * 0.54,
      );
      g.addColorStop(0, "#ee275400");
      g.addColorStop(1, "#ff2448");
      c.globalAlpha = Math.max(this.flash * 0.64, 0.18 + 0.1 * Math.sin(t * 6));
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      c.globalAlpha = 1;
      this.flash = Math.max(0, this.flash - dt * 2.6);
    }
    const rr = r * 1.52;
    if (p.pull > 0) {
      for (let j = 0; j < 6; j++) {
        c.beginPath();
        for (let i = 0; i < 32; i++) {
          const f = i / 32,
            h = (j * TAU) / 6 + f * 1.85 - t * 2.5,
            d = r * (1.1 + 3.85 * f);
          c.lineTo(x + Math.cos(h) * d, y + Math.sin(h) * d);
        }
        c.lineWidth = 1.5;
        c.strokeStyle = "#71fff69a";
        c.stroke();
      }
      round(x, y, 4.95 * r, "#81fff88c", 1, "#4cebed0d");
    }
    if (p.pulse > 0)
      round(
        x,
        y,
        world.wave * k * clamp((0.48 - p.pulse) * 3.6),
        "#f7ccff",
        2,
        "#d2aeff18",
      );
    if (p.inv > 0) round(x, y, rr, "#caffff92", 1.7, "#8afdff0d");
    let lock = false;
    for (let a of world.items) {
      if (a.out) continue;
      let u = X(a.x),
        v = Y(a.y),
        s = a.r * k;
      if (a.mode === "aim" || a.mode === "leap") {
        const aim = a.mode === "aim",
          locked = a.timer < (a.type === 8 ? 0.57 : 0.69);
        lock = lock || aim;
        c.save();
        c.translate(u, v);
        c.rotate(-a.angle);
        const length = a.range * k || r * 9,
          breadth = s * 0.81;
        const shade = c.createLinearGradient(0, -breadth, 0, breadth);
        for (let [p, h] of [
          [0, "55"],
          [0.5, "09"],
          [1, "55"],
        ])
          shade.addColorStop(p, "#ff304f" + h);
        c.fillStyle = shade;
        c.fillRect(
          s * 0.83,
          -breadth,
          Math.max(0, length - s * 0.83),
          breadth * 2,
        );
        c.strokeStyle = locked ? "#ff4962" : "#ffb688";
        c.lineWidth = locked ? 2.35 : 1.65;
        if (!locked) c.setLineDash([7, 6]);
        c.beginPath();
        c.moveTo(s * 0.97, 0);
        c.lineTo(length, 0);
        c.stroke();
        c.setLineDash([]);
        for (let j = 0; j < 3; j++) {
          let pos = s * 1.15 + (length - s * 1.15) * ((t * 1.7 + j / 3) % 1);
          c.beginPath();
          c.moveTo(pos - 8, 7);
          c.lineTo(pos, 0);
          c.lineTo(pos - 8, -7);
          c.stroke();
        }
        c.restore();
        round(
          u,
          v,
          s * 1.43,
          "#ff525d",
          2.6,
          null,
          -Math.PI / 2,
          TAU * clamp(1 - a.timer / 1.2) - Math.PI / 2,
        );
        if (aim)
          caption(
            locked ? "横移！" : "锁定",
            clamp(u, 34, W - 34),
            clamp(v - s * 1.54, 108, H - 96),
            "#ffb8af",
            14,
          );
      } else if (a.mode === "weak") {
        round(
          u,
          v,
          s * 1.43,
          "#ffdd80",
          2.5,
          null,
          -Math.PI / 2,
          TAU * clamp(a.timer / (a.type === 8 ? 1.55 : 2.15)) - Math.PI / 2,
        );
        if (u > -s && u < W + s && v > 0 && v < H)
          caption("可反猎", u, v - s * 1.51, "#ffe795", 14);
      } else if (
        a.type >= 3 &&
        world.canEat(a) &&
        Math.hypot(x - u, y - v) < 6 * r
      ) {
        round(u, v, s * 1.27, "#80ffd9c0", 1.7, null, 0.2, 1.1);
        round(u, v, s * 1.27, "#80ffd9c0", 1.7, null, 3.34, 4.24);
      }
    }
    if (!lock && world.t < 4.7) caption("你", x, y - 1.92 * r, "#beffff", 13);
    if (p.food <= 22)
      caption(
        p.food <= 0 ? "饥饿 · 生命流失" : "饱食不足",
        x,
        y + 2.48 * r,
        "#ffd98e",
        14,
      );
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const b = this.rings[i],
        f = (b.t += dt) / b.ttl;
      if (f > 1) {
        this.rings.splice(i, 1);
        continue;
      }
      c.globalAlpha = 1 - f;
      round(X(b.x), Y(b.y), b.max * k * (1 - (1 - f) ** 2), b.col, 2.25);
    }
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const a = this.labels[i],
        f = (a.t += dt) / 0.8;
      if (f > 1) {
        this.labels.splice(i, 1);
        continue;
      }
      c.globalAlpha = clamp((1 - f) * 2.15);
      const u = a.group ? x + (lock ? -2.6 : 1.94) * r : X(a.x) + a.shift;
      const v = a.group ? y - r * 1.4 - 104 * f : Y(a.y) - r * 1.6 - 56 * f;
      caption(a.text, u, v, a.col, a.size * (1 + 0.22 * Math.exp(-f * 11)));
    }
    c.globalAlpha = 1;
    if (stick) {
      const { x, y, dx, dy } = stick;
      round(x, y, 47, "#b7ffff8a", 1.6, "#08375860");
      round(x + dx * 39, y - dy * 39, 20, "#e1fffda6", 1.6, "#8deaff8a");
    }
    c.restore();
  }
}
