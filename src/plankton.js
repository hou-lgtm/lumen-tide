import * as T from "three";
import { rng, TAU } from "./world.js";
// Faint out-of-focus diatoms at different depths. Baked once, no screen-space blur passes.
function specimen(id) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 384;
  const c = canvas.getContext("2d"),
    rand = rng(id * 531 + 21);
  c.translate(192, 192);
  c.strokeStyle = "#5cc9ea";
  c.fillStyle = "#85eaff";
  c.lineWidth = 2;
  function dot(x, y, r, a, solid = false) {
    c.globalAlpha = a;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    if (solid) c.fill();
    else c.stroke();
  }
  if (id === 0) {
    for (let j = 0; j < 38; j++) {
      c.rotate(TAU / 38);
      for (let i = 0; i < 9; i++)
        dot(43 + 12 * i, 0, 2 + i * 0.32, 0.63, i % 3 !== 2);
      c.globalAlpha = 0.35;
      c.beginPath();
      c.moveTo(38, 8);
      c.lineTo(149, 16);
      c.stroke();
    }
    for (let r of [18, 28, 31, 39, 141, 144, 148]) dot(0, 0, r, 0.82);
    dot(0, 0, 149, 0.17, true);
  } else if (id === 1) {
    for (let j = 0; j < 12; j++) {
      c.rotate(TAU / 12);
      c.beginPath();
      c.moveTo(0, -23);
      c.bezierCurveTo(48, -68, 25, -132, 0, -164);
      c.bezierCurveTo(0, -132, -54, -70, 0, -23);
      c.globalAlpha = 0.47;
      c.fill();
      c.stroke();
      for (let k = 0; k < 12; k++)
        dot(rand() * 25 - 12, -40 - rand() * 82, 1 + rand() * 6, 0.78);
    }
    dot(0, 0, 25, 0.7, true);
  } else if (id === 2) {
    dot(0, 0, 127, 0.48, true);
    dot(0, 0, 134, 0.8);
    dot(0, 0, 139, 0.66);
    dot(20, 0, 52, 0.69);
    for (let i = 0; i < 110; i++) {
      const a = rand() * TAU,
        k = rand() * 118;
      dot(k * Math.sin(a), k * Math.cos(a), rand() * 10 + 2, 0.5, rand() < 0.4);
    }
    for (let i = 0; i < 70; i++) {
      c.rotate(TAU / 70);
      c.beginPath();
      c.moveTo(0, 140);
      c.quadraticCurveTo(18, 158, 7, 172);
      c.stroke();
    }
  } else {
    c.lineCap = "round";
    for (let i = 0; i < 16; i++) {
      c.save();
      c.rotate((rand() - 0.5) * 1.8);
      let x = 0;
      for (let j = 0; j < 32; j++) {
        x += Math.sin(i * 0.3 + j * 0.24) * 1.8;
        dot(x, 140 - j * 9, rand() * 4 + 1, 0.7, true);
      }
      c.restore();
    }
  }
  const soft = document.createElement("canvas");
  soft.width = soft.height = 384;
  const ctx = soft.getContext("2d");
  ctx.filter = "blur(" + (id === 2 ? 5 : 2.4) + "px)";
  ctx.drawImage(canvas, 0, 0);
  const tex = new T.CanvasTexture(soft);
  return tex;
}
export function depths(scene) {
  const textures = [0, 1, 2, 3].map(specimen),
    rand = rng(45);
  const geom = new T.PlaneGeometry(1, 1),
    temp = new T.Object3D(),
    tint = new T.Color();
  const clouds = textures.map((tex) => {
    const m = new T.MeshBasicMaterial({
      map: tex,
      depthWrite: false,
      blending: T.AdditiveBlending,
      transparent: true,
      toneMapped: false,
    });
    const s = new T.InstancedMesh(geom, m, 6);
    s.renderOrder = -5;
    s.frustumCulled = false;
    s.count = 0;
    scene.add(s);
    return s;
  });
  const field = Array.from({ length: 23 }, (_, i) => {
    const s = clouds[i % 4];
    const [x, y, r] = [
      [-0.48, 0.33, 0.44],
      [0.465, -0.25, 0.61],
      [0.29, 0.43, 0.26],
      [-0.44, -0.43, 0.55],
      [0.45, 0.14, 0.27],
      [-0.31, -0.08, 0.25],
    ][i] || [rand() - 0.5, rand() - 0.5, 0.09 + rand() * 0.38];
    return { s, x, y, r, i };
  });
  return (t, x, y, w, h, home, low) => {
    const wrap = (k) => k - Math.round(k);
    for (const s of clouds) s.count = 0;
    for (const b of field) {
      if (low && b.i >= 10) break;
      const f = 0.16 + 0.18 * Math.sin(b.i * 37.3),
        u = b.i < 6 && home;
      temp.position.set(
        w *
          wrap(b.x - (home ? 0 : x * 0.006) + 0.014 * Math.sin(b.i + t * 0.24)),
        h *
          wrap(b.y - (home ? 0 : y * 0.004) + 0.015 * Math.cos(b.i + t * 0.15)),
        -6 - b.i * 0.47,
      );
      temp.scale.setScalar((u ? 1.13 : 0.9) * Math.min(w, h) * b.r);
      temp.rotation.z = t * 0.026 * (b.i % 2 ? -1 : 1) + b.i;
      const alpha = (u ? 0.235 : home ? 0.075 : 0.082) + f * 0.1;
      temp.updateMatrix();
      b.s.setMatrixAt(b.s.count, temp.matrix);
      b.s.setColorAt(b.s.count++, tint.setScalar(alpha ** 2.02));
    }
    for (const s of clouds) {
      s.instanceMatrix.needsUpdate = true;
      s.instanceColor.needsUpdate = true;
    }
  };
}
