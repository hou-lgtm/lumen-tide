import * as T from "three";
import { screenBox } from "./viewport.js";
import { form } from "./forms.js";
import { species } from "./species.js";
import { rng, clamp, TAU } from "./world.js";
import { depths } from "./plankton.js";
import { bioVS, bioFS, seaVS, seaFS, dustVS, dustFS } from "./shaders.js";
const rgb = (hex) => {
  let n = parseInt(hex, 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const palette = species.map((s) => rgb(s.color)),
  aqua = rgb("4deaff"),
  sun = rgb("ffe898"),
  white = rgb("d2ffff");
class Batch {
  constructor(scene, geos, materials, max, order) {
    this.attr = ["pose", "flow"].map(() =>
      new T.InstancedBufferAttribute(new Float32Array(4 * max), 4).setUsage(
        T.DynamicDrawUsage,
      ),
    );
    this.meshes = [];
    this.max = max;
    this.n = 0;
    geos.forEach((g, i) => {
      if (!g) return;
      g.setAttribute("pose", this.attr[0]);
      g.setAttribute("flow", this.attr[1]);
      const mesh = new T.Mesh(g, materials[i]);
      mesh.frustumCulled = false;
      mesh.renderOrder = order + i;
      this.meshes.push(mesh);
      scene.add(mesh);
    });
  }
  add(x, y, z, r, a, b, c, d) {
    if (this.n >= this.max) return;
    this.attr[0].setXYZW(this.n, x, y, z, r);
    this.attr[1].setXYZW(this.n++, a, b, c, d);
  }
  flush() {
    for (let mesh of this.meshes) {
      mesh.visible = this.n > 0;
      mesh.geometry.instanceCount = this.n;
    }
    if (this.n)
      for (let a of this.attr) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.n * 4);
        a.needsUpdate = true;
      }
    this.n = 0;
  }
}
export class Sea {
  constructor(canvas) {
    const r = (this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    }));
    const scene = (this.scene = new T.Scene());
    this.camera = new T.PerspectiveCamera(35, 1, 0.1, 180);
    this.t = 0;
    this.quality = 1;
    this.low = false;
    this.frames = 0;
    this.elapsed = 0;
    const rand = rng(4321),
      noise = new Uint8Array(256 * 256);
    for (let i = 0; i < noise.length; i++) noise[i] = rand() * 255;
    const tex = new T.DataTexture(noise, 256, 256, T.RedFormat);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.minFilter = tex.magFilter = T.LinearFilter;
    tex.needsUpdate = true;
    const uniforms = (this.uniforms = {
      uTime: { value: 0 },
      noiseTex: { value: tex },
      ratio: { value: new T.Vector2() },
      offset: { value: new T.Vector2() },
    });
    const bg = (this.bg = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms,
        vertexShader: seaVS,
        fragmentShader: seaFS,
        depthWrite: false,
        depthTest: false,
      }),
    ));
    bg.frustumCulled = false;
    bg.renderOrder = -20;
    scene.add(bg);
    this.atmosphere = depths(scene);
    const base = { vertexShader: bioVS, fragmentShader: bioFS, uniforms };
    this.skin = [
      new T.ShaderMaterial(base),
      new T.ShaderMaterial({ ...base, transparent: true, depthWrite: false }),
    ];
    const plane = new T.InstancedBufferGeometry();
    plane.copy(new T.PlaneGeometry(2, 2));
    this.glows = new Batch(
      scene,
      [plane],
      [
        new T.ShaderMaterial({
          uniforms,
          vertexShader: dustVS,
          fragmentShader: dustFS,
          blending: T.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        }),
      ],
      2000,
      4,
    );
    this.batches = new Map();
    this.particles = Array.from({ length: 795 }, (_, i) => ({
      x: rand() - 0.5,
      y: rand() - 0.5,
      s: rand(),
      phase: TAU * rand(),
      layer: rand(),
      color: i % 9 === 0 ? sun : i % 3 ? aqua : white,
    }));
    this.sparks = Array.from({ length: 470 }, () => ({ life: 0 }));
    this.si = 0;
    this.bites = [];
    this.reset();
    this.resize();
  }
  reset() {
    this.cx = 0;
    this.cy = 0;
    this.cr = 1;
    this.bites.length = 0;
    for (let s of this.sparks) s.life = 0;
    this.kick = 0;
  }
  resize() {
    const W = (this.W = screenBox.width),
      H = (this.H = screenBox.height);
    const ratio = (this.dpr = Math.max(
      0.65,
      Math.min(2, devicePixelRatio || 1, Math.sqrt(2380000 / (W * H))) *
        this.quality,
    ));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(W, H, false);
    const unit = Math.max(Math.min(W, H) / 17.4, Math.max(W, H) / 42);
    this.w = W / unit;
    this.h = H / unit;
    this.unit = unit;
    this.uniforms.ratio.value.set(this.w / 17.4, this.h / 17.4);
    this.setView(this.w, this.h);
  }
  setView(w, h) {
    const camera = this.camera,
      d = Math.max(w, h) * 1.38;
    camera.aspect = w / h;
    camera.fov = (2 * Math.atan((h * 0.5) / d) * 180) / Math.PI;
    camera.position.set(0, 0, d);
    camera.updateProjectionMatrix();
  }
  adapt(dt) {
    if (dt > 0.18 || dt <= 0) return;
    this.frames++;
    this.elapsed += dt;
    if (this.elapsed < 2.6) return;
    const fps = (this.fps = this.frames / this.elapsed);
    this.frames = 0;
    this.elapsed = 0;
    let q = this.quality;
    if (fps < 43) q = Math.max(0.55, q - 0.14);
    else if (fps > 56) q = Math.min(1, q + 0.06);
    this.low = q < 0.82;
    if (this.quality !== q) {
      this.quality = q;
      this.resize();
    }
  }
  batch(id, hi, lv = 0) {
    const k = id + "_" + hi + "_" + lv;
    if (!this.batches.has(k))
      this.batches.set(
        k,
        new Batch(
          this.scene,
          form(id, hi, lv),
          this.skin,
          id === 9 ? 1 : 150,
          id === 9 ? 3 : 0,
        ),
      );
    return this.batches.get(k);
  }
  glow(x, y, z, r, c, alpha) {
    this.glows.add(x, y, z, r, ...c, alpha);
  }
  animal(
    id,
    x,
    y,
    z,
    r,
    angle,
    phase,
    stretch = 0,
    flash = 0,
    lv = 0,
    high = false,
  ) {
    const hi = high || id === 9 || r * this.unit > (this.low ? 48 : 28);
    this.batch(id, hi, lv).add(x, y, z, r, angle, phase, stretch, flash);
    const color = id === 9 ? aqua : palette[id];
    this.glow(
      x,
      y,
      z - 0.1,
      r * (id === 9 ? 3.2 : 2.4),
      color,
      id === 9 ? 0.63 : 0.43,
    );
    if (id === 9) {
      const t = angle - 1.571;
      this.glow(
        x + Math.sin(t) * 0.415 * r,
        y - Math.cos(t) * 0.415 * r,
        z + 0.93 * r,
        0.79 * r,
        sun,
        0.46,
      );
      this.glow(x, y, z + 0.94 * r, 1.31 * r, aqua, 0.1);
    } else if (id === 7 || id === 0) this.glow(x, y, z + r, r * 1.8, sun, 0.58);
  }
  pop(x, y, r, color, n = 15) {
    for (let i = 0; i < n; i++) {
      const s = this.sparks[this.si++ % this.sparks.length],
        a = Math.random() * TAU,
        v = (0.9 + Math.random() * 4.7) * r;
      Object.assign(s, {
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.28 + 0.39 * Math.random(),
        r: r * (0.11 + 0.19 * Math.random()),
        color: i % 4 ? color : white,
      });
    }
  }
  ingest(a, p) {
    this.bites.push({
      type: a.type,
      x: a.x,
      y: a.y,
      r: a.r,
      angle: a.angle,
      seed: a.seed,
      age: 0,
    });
    this.pop(p.x, p.y, p.r, palette[a.type], a.sp.enemy ? 32 : 13);
  }
  drawScene() {
    for (const b of this.batches.values()) b.flush();
    this.glows.flush();
    this.renderer.render(this.scene, this.camera);
  }
  gallery() {
    const r = this.renderer,
      old = this.dpr;
    r.setPixelRatio(1);
    r.setSize(152, 152, false);
    this.setView(4, 4);
    const images = [];
    this.bg.visible = false;
    this.scene.children.forEach((c) => {
      if (c.isInstancedMesh) c.count = 0;
    });
    for (let i = 0; i < 10; i++) {
      const r0 = [1.26, 1.28, 1.33, 1.3, 0.98, 1, 1.02, 1.22, 1, 0.84][i];
      this.animal(
        i,
        0,
        [4, 5, 9].includes(i) ? 0.43 : 0,
        0,
        r0,
        1.25,
        0,
        0,
        0,
        0,
        true,
      );
      this.drawScene();
      images.push(r.domElement.toDataURL("image/png"));
    }
    this.bg.visible = true;
    r.setPixelRatio(old);
    this.resize();
    return images;
  }
  dust(home) {
    const { t, w, h, cx, cy, cr } = this;
    const wrap = (x) => x - Math.floor(x + 0.5);
    const N = this.low ? 330 : home ? 795 : 630;
    for (let i = 0; i < N; i++) {
      const a = this.particles[i],
        speed = 0.14 + 0.75 * a.layer,
        u = a.phase;
      const x =
        w * wrap(a.x + (0.34 * Math.sin(t * 0.32 + u) - (cx * speed) / cr) / w);
      const y =
        h *
        wrap(
          a.y +
            (0.18 * t * speed +
              0.24 * Math.sin(t * 0.6 + u) -
              (cy * speed) / cr) /
              h,
        );
      const z = -5 + 6 * a.layer,
        glint = 0.6 + 0.4 * Math.sin(t * 1.5 + u);
      if (i < 86) {
        this.glow(
          x,
          y,
          z,
          0.1 + 0.55 * a.s,
          a.color,
          -(0.045 + 0.29 * a.s * glint),
        );
      } else {
        const r = (0.024 + 0.068 * a.s * a.s) * (home ? 1.24 : 1);
        this.glow(x, y, z, r, a.color, 0.5 + glint * 1.4);
        if (i % 5 === 0) this.glow(x, y, z, r * 4.3, a.color, 0.23 * glint);
      }
    }
  }
  menu() {
    const { w, h, t } = this,
      wide = w > h;
    const cx = 0.16 * Math.cos(t * 0.71),
      cy = 0.045 * h + 0.21 * Math.sin(t * 1.13);
    const r = wide ? 1.68 : Math.min(2.72, h * 0.081);
    this.animal(
      9,
      cx,
      cy,
      0.48,
      r,
      1.93 + 0.092 * Math.sin(t * 0.74),
      0,
      0,
      0,
      0,
      true,
    );
    const layout = wide
      ? [
          [5, -0.3, 0.08, 1.9, 1.12],
          [1, -0.41, -0.245, 1.07, 1],
          [3, 0.335, 0.17, 1.84, 2.6],
          [4, 0.24, -0.19, 1.14, 1.06],
          [7, -0.165, 0.215, 0.7, 1],
          [2, 0.41, -0.2, 0.86, 2.3],
          [1, 0.18, 0.3, 0.59, 1],
          [3, -0.23, -0.31, 0.66, 1],
          [0, 0.155, 0.03, 0.41, 1],
        ]
      : [
          [5, -0.403, 0.105, 1.48, 1.03],
          [1, -0.37, -0.176, 0.85, 1],
          [3, 0.408, 0.19, 1.18, 2.6],
          [4, 0.386, -0.145, 0.94, 1.06],
          [7, -0.266, 0.198, 0.53, 1],
          [2, 0.47, -0.34, 0.62, 2.3],
          [1, 0.458, 0.372, 0.51, 1],
          [3, -0.46, -0.36, 0.69, 1],
          [0, 0.287, 0.057, 0.34, 1],
        ];
    for (let i = 0; i < layout.length; i++) {
      const [id, x, y, rr, a] = layout[i];
      this.animal(
        id,
        x * w + 0.34 * Math.cos(t * 0.33 + i),
        y * h + 0.31 * Math.sin(t * 0.6 - i),
        -0.65,
        rr,
        a + 0.19 * Math.sin(t * 0.44 + i),
        i,
        0,
        -0.065,
        0,
        true,
      );
    }
    for (let j = 0; j < 18; j++) {
      let s = j % 2 === 0 ? 1 : -1,
        k = j * 781.92;
      const x =
          s * w * (0.18 + 0.245 * (0.5 + 0.5 * Math.sin(k))) +
          0.45 * Math.cos(t * 0.3 + j),
        y = h * 0.35 * Math.cos(k * 0.68) + 0.3 * Math.sin(t * 0.52 + j);
      if (
        !wide &&
        ((y > h * 0.21 && Math.abs(x) < w * 0.376) ||
          (y < -0.21 * h && Math.abs(x) < w * 0.37))
      )
        continue;
      this.animal(
        j % 4 ? 0 : 1,
        x,
        y,
        -1.9,
        0.087 + 0.125 * (j % 3),
        j + t * 0.36,
        j,
        0,
        -0.13,
      );
    }
    for (let i = 0; i < 110; i++) {
      const a = i * 5.3 + t * 0.24,
        r0 = r * (1.42 + 0.008 * i),
        k = 0.39 + 0.37 * Math.sin(i * 1.1 + t);
      this.glow(
        cx + Math.cos(a) * r0,
        cy + Math.sin(a) * r0 * 0.76 - 0.59 * Math.cos(a),
        Math.sin(a) * 1.3,
        r * (0.035 + 0.037 * Math.sin(5 * i)),
        i % 3 ? aqua : sun,
        k + 0.23,
      );
    }
  }
  play(world, dt) {
    const p = world.p;
    const follow = 1 - Math.exp(-dt * 7.8);
    this.cx += (p.x + 0.054 * p.vx - this.cx) * follow;
    this.cy += (p.y + 0.054 * p.vy - this.cy) * follow;
    this.cr += (Math.pow(p.r, 0.885) - this.cr) * (1 - Math.exp(-dt * 3.1));
    this.kick *= 1 - dt * 9;
    const { cr, cx, cy, w, h } = this;
    this.ox = cx + this.kick * Math.sin(this.t * 95) * cr;
    this.oy = cy + this.kick * Math.cos(this.t * 78) * cr;
    const X = (x) => (x - this.ox) / cr,
      Y = (y) => (y - this.oy) / cr;
    for (const a of world.items) {
      if (a.out) continue;
      const x = X(a.x),
        y = Y(a.y),
        r = a.r / cr;
      if (Math.abs(x) > w * 0.5 + r * 2.6 || Math.abs(y) > h * 0.5 + r * 2.6)
        continue;
      const d = Math.hypot(p.x - a.x, p.y - a.y) / p.r;
      const fade = a.fade * (1 - 0.64 * clamp((d - 10) / 10));
      const glow =
        a.mode === "weak"
          ? 0.52
          : a.mode === "aim"
            ? 0.26 + 0.23 * Math.cos(world.t * 28)
            : a.bloom > 0
              ? a.bloom
              : fade - 1;
      this.animal(
        a.type,
        x,
        y,
        -0.38 + a.z * 0.63,
        r * a.fade * (1 + a.bloom * 0.24),
        a.angle,
        a.seed,
        a.mode === "leap" ? -0.17 : 0,
        glow,
      );
    }
    const r = p.r / cr;
    this.animal(
      9,
      X(p.x),
      Y(p.y),
      0.52,
      r,
      p.angle,
      0,
      (p.boost ? -0.22 : 0) + p.stretch * 0.26,
      p.inv > 0 ? 0.16 + 0.16 * Math.sin(this.t * 28) : 0,
      world.lv,
    );
    for (let i = this.bites.length - 1; i >= 0; i--) {
      const b = this.bites[i];
      b.age += dt;
      const f = b.age / 0.32;
      if (f >= 1) {
        this.bites.splice(i, 1);
        continue;
      }
      const a = f * 2.8,
        dx = b.x - p.x,
        dy = b.y - p.y;
      this.animal(
        b.type,
        X(p.x) + ((dx * Math.cos(a) - dy * Math.sin(a)) * (1 - f)) / cr,
        Y(p.y) + ((dx * Math.sin(a) + dy * Math.cos(a)) * (1 - f)) / cr,
        1.38,
        (b.r * (1 - f)) / cr,
        b.angle + a * 2,
        b.seed,
        0,
        f,
      );
    }
    if (p.boost || Math.hypot(p.vx, p.vy) > 1.1) {
      const { dx, dy } = p,
        k = (Math.random() - 0.5) * p.r;
      if (p.boost || Math.random() < dt * 31)
        this.pop(
          p.x - p.r * dx * 1.22 + k * dy,
          p.y - p.r * dy * 1.22 - k * dx,
          p.r * (p.boost ? 0.95 : 0.37),
          aqua,
          p.boost ? 3 : 1,
        );
    }
    for (let s of this.sparks) {
      if (s.life <= 0) continue;
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.life > 0)
        this.glow(
          X(s.x),
          Y(s.y),
          1.6,
          (s.r * Math.min(1, 4 * s.life)) / cr,
          s.color,
          2.9,
        );
    }
  }
  render(world, dt, home = false) {
    this.t += dt;
    this.uniforms.uTime.value = this.t;
    this.uniforms.offset.value.set(this.cx / this.cr, this.cy / this.cr);
    if (home) this.menu();
    else this.play(world, dt);
    this.atmosphere(
      this.t,
      this.cx / this.cr,
      this.cy / this.cr,
      this.w,
      this.h,
      home,
      this.low,
    );
    this.dust(home);
    this.drawScene();
  }
}
