import * as T from "three";
import { TAU, rng } from "./world.js";
// Local +Y is forward. A body is baked into two indexed buffers for instancing.
// Surface codes: cytoplasm, luminescent pearl, glassy eye, membrane, iridescent tissue, organelle.
export function form(id, high = true, stage = 0) {
  const groups = [[], []],
    random = rng(2348 + id);
  const size = high ? (id === 9 ? 36 : 20) : 12;
  function part(g, color, alpha = 1, kind = 0, wave = 0) {
    groups[alpha < 1 ? 1 : 0].push({
      g,
      color: parseInt(color, 16),
      alpha,
      kind,
      wave,
    });
  }
  function ell(
    x,
    y,
    z,
    w,
    h,
    d,
    color,
    alpha = 1,
    kind = 0,
    rot = 0,
    wave = 0,
    n = size,
  ) {
    n = Math.max(5, Math.floor(n));
    const g = new T.SphereGeometry(1, n, Math.max(4, Math.floor(n * 0.68)));
    g.scale(w, h, d);
    g.rotateZ(rot);
    g.translate(x, y, z);
    part(g, color, alpha, kind, wave);
  }
  function dot(x, y, z, r, color, kind = 1, wave = 0) {
    ell(x, y, z, r, r, r, color, 1, kind, 0, wave, high ? 9 : 5);
  }
  function line(
    points,
    radius,
    color,
    wave = 0.1,
    alpha = 1,
    tip = 0.12,
    kind = 4,
    seg = high ? 14 : 6,
  ) {
    const curve = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
    );
    const sides = high ? 7 : 4,
      g = new T.TubeGeometry(curve, seg, radius, sides, false);
    const a = g.attributes.position,
      v = new T.Vector3();
    for (let i = 0; i <= seg; i++) {
      const f = i / seg,
        c = curve.getPointAt(f);
      for (let j = 0; j <= sides; j++) {
        const ix = i * (sides + 1) + j;
        v.fromBufferAttribute(a, ix)
          .sub(c)
          .multiplyScalar(1 - (1 - tip) * Math.pow(f, 1.22))
          .add(c);
        a.setXYZ(ix, v.x, v.y, v.z);
      }
    }
    g.computeVertexNormals();
    part(g, color, alpha, kind, wave);
  }
  function ring(n, fn) {
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n;
      fn(Math.cos(a), Math.sin(a), a, i);
    }
  }
  function organelles(n, r, col, spread = 1) {
    for (let i = 0; i < n; i++) {
      const a = random() * TAU,
        k = r * (0.42 + 0.48 * random()),
        z = Math.sqrt(r * r - k * k) * (0.96 * random() - 0.23);
      const u = 0.025 + random() * 0.065;
      ell(
        k * Math.cos(a) * spread,
        k * Math.sin(a),
        z,
        u,
        u * 1.46,
        u,
        col,
        1,
        i % 3 ? 0 : 1,
        a,
        0,
        high ? 9 : 5,
      );
    }
  }
  function nucleus(r, c, x = 0, y = 0, z = 0) {
    ell(x, y, z, r, r * 1.03, r, c, 1, 5, 0, 0, size * 0.78);
    if (high)
      for (let i = 0; i < 5; i++)
        dot(
          x + r * (random() - 0.5),
          y + r * (random() - 0.5),
          z + r * 0.9,
          r * 0.11,
          "fffacf",
        );
  }
  function shell(w, h, c, a = 0.36, y = 0) {
    ell(0, y, 0, w, h, w * 0.87, c, a, 3);
  }
  switch (id) {
    case 0:
      nucleus(0.67, "ffaf34");
      ring(high ? 7 : 4, (x, y, a, i) =>
        dot(
          x * 0.66,
          y * 0.66,
          0.25 * Math.sin(3 * a),
          0.245,
          i % 2 ? "ffba36" : "ffe583",
        ),
      );
      shell(1, 1, "ffb134", 0.32);
      break;
    case 1:
      ring(6, (x, y, a) =>
        ell(
          x * 0.48,
          y * 0.48,
          0,
          0.23,
          0.395,
          0.26,
          "37ed9a",
          1,
          4,
          a - 1.57,
          0,
          size * 0.5,
        ),
      );
      nucleus(0.32, "caff75", 0, 0, 0.22);
      if (high) organelles(14, 0.88, "c0ffc4");
      shell(1, 1, "6df9b0", 0.27);
      break;
    case 2:
      ell(0, 0, 0, 0.5, 1, 0.57, "29bbfa", 0.52, 3);
      for (let i = -1; i <= 1; i++)
        nucleus(0.25, i ? "71f9ff" : "427fff", 0.07 * i, 0.48 * i);
      if (high)
        ring(12, (x, y) =>
          line(
            [
              [x * 0.42, y * 0.93, 0],
              [x * 0.6, y * 1.01, 0],
              [x * 0.65 - 0.11, y * 1.14, 0],
            ],
            0.023,
            "83ebff",
            0.28,
            0.78,
            0.1,
            4,
            5,
          ),
        );
      break;
    case 3:
      nucleus(0.46, "e079fd");
      ring(high ? 13 : 8, (x, y, a, i) => {
        const z = 0.32 * Math.sin(a * 3);
        ell(
          x * 0.72,
          y * 0.72,
          z,
          0.19,
          0.22,
          0.22,
          i % 2 ? "c758ea" : "ff9ce1",
          1,
          4,
          a,
          0.04,
          high ? 12 : 6,
        );
        if (high) dot(x * 0.72, y * 0.72, z + 0.18, 0.055, "ffe2f7");
      });
      shell(1.02, 1.02, "db7eff", 0.32);
      if (high) organelles(10, 0.9, "f6b2ff");
      break;
    case 4:
      ell(0, 0, 0, 0.63, 1, 0.54, "12d9c7", 0.42, 3);
      for (let s of [-1, 1]) {
        line(
          [
            [0, -0.47, 0],
            [0.33 * s, -1.1, 0],
            [s * 0.14, -1.72, 0.1],
            [s * 0.43, -2.22, 0],
            [s * 0.3, -2.73, 0.2],
          ],
          0.05,
          "5efdef",
          0.9,
          0.85,
        );
        ell(
          s * 0.46,
          -0.16,
          0,
          0.18,
          0.72,
          0.15,
          "77fac1",
          0.68,
          4,
          -s * 0.35,
          0.28,
        );
      }
      nucleus(0.34, "4bd4ac", 0, 0.33);
      organelles(high ? 14 : 4, 0.75, "beff80", 0.53);
      break;
    case 5:
      ell(0, 0.26, 0, 0.98, 0.79, 0.84, "6b85ff", 0.33, 3);
      ell(0, 0.02, 0, 1, 0.34, 0.74, "adbaff", 0.28, 4);
      nucleus(0.43, "ad81ff", 0, 0.33, 0);
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.24,
          y = -1.78 + 0.1 * Math.abs(i),
          q = Math.sin(i * 7);
        line(
          [
            [x, 0.17, 0],
            [x * 1.2, -0.6, 0.1],
            [x * 0.85 + q * 0.16, -1.07, 0.15],
            [x * 1.3, y, 0.12],
            [x * 1.25 - 0.24 * q, y - 0.22, 0],
          ],
          0.054,
          "938eff",
          0.88,
          0.87,
        );
        dot(x, -0.03, 0.65 - 0.036 * i * i, 0.097, "d6dfff", 1, 0.1);
      }
      break;
    case 6:
    case 8: {
      const elite = id === 8,
        tint = elite ? "ff6c35" : "ff284e",
        light = elite ? "ffcf75" : "ff8496";
      ell(0, 0, 0, 0.84, 0.96, 0.79, tint, 0.52, 3);
      ell(0, -0.08, -0.12, 0.72, 0.76, 0.63, "900d39", 1, 5);
      ring(elite ? 14 : 8, (x, y, a, i) => {
        const k = elite ? 1.21 : 1;
        line(
          [
            [0.52 * x, 0.55 * y, 0],
            [x * 0.96, y * 0.8 - 0.1, 0.03],
            [x * k * 0.98 - 0.13 * y, y * k - 0.3, 0.15],
          ],
          0.155,
          i % 2 ? light : tint,
          0.16,
          1,
          0.025,
          4,
          high ? 8 : 4,
        );
        if (high || elite) dot(0.58 * x, 0.58 * y, 0.45, 0.107, tint, 0);
      });
      for (let s of [-1, 1]) {
        line(
          [
            [s * 0.58, 0.16, 0.1],
            [s * 0.78, 0.72, 0.22],
            [s * 0.56, 1.09, 0.31],
            [s * 0.21, 1.28, 0.43],
          ],
          0.205,
          light,
          0.1,
          1,
          0.028,
        );
        ell(0.265 * s, 0.19, 0.64, 0.26, 0.15, 0.13, "39142c", 1, 2, s * 0.45);
        ell(
          0.228 * s,
          0.19,
          0.76,
          0.135,
          0.077,
          0.054,
          "ffca55",
          1,
          1,
          s * 0.45,
        );
        line(
          [
            [s * 0.22, -0.63, 0],
            [s * 0.38, -1.08, 0],
            [s * 0.24, -1.5, 0.24],
          ],
          0.16,
          tint,
          0.44,
        );
        if (elite)
          line(
            [
              [0.33 * s, -0.32, 0.5],
              [0.93 * s, -0.23, 0.44],
              [1.21 * s, 0.4, 0.25],
              [1.04 * s, 0.88, 0],
            ],
            0.15,
            "ffbe60",
            0.085,
          );
      }
      if (elite) nucleus(0.23, "ff9043", 0, -0.3, 0.55);
      break;
    }
    case 7:
      ring(5, (x, y, a) => {
        ell(
          x * 0.52,
          y * 0.52,
          0,
          0.29,
          0.69,
          0.31,
          "ffad37",
          1,
          4,
          a - 1.57,
          0.13,
        );
        dot(x * 0.97, y * 0.97, 0.17, 0.123, "fff19e", 1, 0.13);
      });
      nucleus(0.47, "fff17f", 0, 0, 0.27);
      shell(0.86, 0.86, "ffd753", 0.21);
      break;
    case 9: {
      // A translucent larva with paired coral gills, ribbon fins and trailing photophores.
      const tint = ["50e5ff", "59ffe3", "80bdff", "ffdc8e"][stage];
      for (let i = -2 - stage; i <= 2 + stage; i++) {
        const s = i / (2 + stage),
          end = -2.08 - 0.79 * (1 - Math.abs(s)) + 0.12 * Math.sin(i * 2),
          x = s * 0.75 - 0.24;
        line(
          [
            [s * 0.4, -0.42, -0.32],
            [s * 0.52, -1.08, -0.15],
            [s * 0.84 - 0.22, -1.54, -0.05],
            [x - 0.15, end + 0.37, 0],
            [x, end, 0.08],
          ],
          0.048 - Math.abs(s) * 0.014,
          i % 2 ? "73faff" : tint,
          0.76,
          0.86,
          0.1,
        );
        dot(x, end, 0.08, 0.033 + (i % 2 === 0 ? 0.018 : 0), "c4ffff", 1, 0.76);
      }
      for (const s of [-1, 1]) {
        ell(
          s * 0.32,
          -1.03,
          -0.12,
          0.27,
          0.88,
          0.22,
          tint,
          0.54,
          4,
          s * 0.42,
          0.54,
        );
        ell(
          s * 0.81,
          -0.46,
          -0.19,
          0.33,
          0.67,
          0.18,
          "50d4ff",
          0.61,
          4,
          s * 0.66,
          0.33,
        );
        line(
          [
            [s * 0.59, -0.06, 0],
            [s * 1.03, -0.5, 0.05],
            [s * 1.24, -0.96, 0],
          ],
          0.043,
          "9affff",
          0.38,
          0.88,
        );
        for (let i = 0; i < 3 + stage; i++) {
          let a = 0.89 - i * (1.48 / (2 + stage)),
            c = Math.cos(a),
            u = Math.sin(a),
            k = 1.19 + 0.1 * Math.sin(i + 1) + stage * 0.075;
          const x = s * c * k,
            y = 0.32 + u * k * 0.87;
          line(
            [
              [0.48 * s, 0.3, -0.08],
              [s * c * 0.94, 0.37 + u * 0.81, -0.19],
              [x, y, -0.14],
            ],
            0.124,
            i % 2 ? "84cfff" : "60f4ff",
            0.24,
            0.84,
            0.31,
          );
          ell(
            x,
            y,
            -0.11,
            0.103,
            0.219,
            0.104,
            i % 2 ? "ff8a96" : "ffb99b",
            1,
            4,
            -s * (1.57 - a),
            0.24,
            high ? 21 : 10,
          );
          dot(x + 0.075 * c * s, y + 0.1 * u, -0.042, 0.048, "fff1c7", 1, 0.24);
          if (high)
            for (let j = 0; j < 3; j++) {
              let v = j * 0.075;
              ell(
                x - s * (0.18 * c - v + 0.1 * u),
                y - 0.18 * u + 0.095 * c + v,
                0,
                0.034,
                0.084,
                0.044,
                "ffcfbc",
                0.86,
                4,
                -s * 0.4,
                0.24,
                10,
              );
            }
        }
        line(
          [
            [s * 0.28, 0.82, 0.05],
            [s * 0.41, 1.22, 0.07],
            [s * 0.34, 1.5, 0.14],
          ],
          0.036,
          tint,
          0.15,
          0.88,
          0.3,
        );
        dot(s * 0.34, 1.5, 0.14, 0.064, "ffe39f", 1, 0.15);
      }
      ell(0, -0.41, -0.08, 0.66, 0.93, 0.57, "25befa", 0.36, 3, 0, 0.17);
      ell(0, 0.19, -0.05, 0.947, 0.943, 0.85, tint, 0.52, 3);
      ell(0, 0.2, -0.08, 0.88, 0.865, 0.79, "54baff", 0.3, 4);
      ell(0, 0.25, -0.12, 0.79, 0.79, 0.67, "54cde5", 1, 4);
      ell(0, 0.25, 0.22, 0.815, 0.773, 0.56, "92faff", 0.48, 3);
      nucleus(0.275, "ff922e", 0, -0.415, 0.39);
      ell(0, -0.415, 0.39, 0.4, 0.4, 0.4, "ffe2a3", 0.3, 3);
      ring(10, (x, y, a, i) =>
        dot(
          x * 0.39,
          y * 0.37 - 0.415,
          0.47,
          0.032,
          i % 2 ? "ffe981" : "f7ffff",
          1,
          0.1,
        ),
      );
      if (high) organelles(38, 0.82, "adefff");
      for (let s of [-1, 1]) {
        const x = 0.35 * s;
        ell(x, 0.309, 0.727, 0.144, 0.19, 0.122, "06234a", 1, 2, -s * 0.08);
        ell(x, 0.3, 0.784, 0.114, 0.16, 0.087, "07152f", 1, 2, -s * 0.08);
        dot(x - 0.037, 0.37, 0.865, 0.042, "ffffff");
        dot(x + 0.05, 0.262, 0.863, 0.018, "7af0ff");
        ell(
          s * 0.555,
          0.103,
          0.63,
          0.137,
          0.063,
          0.046,
          "ff92ad",
          0.93,
          0,
          s * 0.05,
        );
        for (let k = 0; k < 3; k++)
          dot(
            s * (0.61 + 0.074 * k),
            0.29 + 0.108 * k,
            0.59 - 0.093 * k,
            0.024,
            "e1ffff",
          );
      }
      line(
        [
          [-0.104, 0.17, 0.789],
          [0, 0.12, 0.802],
          [0.104, 0.17, 0.789],
        ],
        0.018,
        "183e5b",
        0,
        1,
        1,
        2,
      );
      for (let i = -1; i <= 1; i++)
        ell(
          i * 0.115,
          0.735 - 0.05 * Math.abs(i),
          0.657,
          0.03,
          i ? 0.054 : 0.096,
          0.03,
          "f8ffff",
          1,
          1,
          -i * 0.38,
        );
      break;
    }
  }
  return groups.map((parts) => {
    if (!parts.length) return null;
    const pos = [],
      normal = [],
      pigment = [],
      info = [],
      index = [];
    for (const { g, color, alpha, kind, wave } of parts) {
      const offset = pos.length / 3,
        c = [
          (color >> 16) / 255,
          ((color >> 8) & 255) / 255,
          (color & 255) / 255,
        ];
      for (let i of g.index.array) index.push(i + offset);
      for (const v of g.attributes.position.array) pos.push(v);
      for (const v of g.attributes.normal.array) normal.push(v);
      for (let i = 0; i < g.attributes.position.count; i++) {
        pigment.push(...c);
        info.push(alpha, kind, wave);
      }
      g.dispose();
    }
    const geo = new T.InstancedBufferGeometry();
    for (let [name, a] of Object.entries({
      position: pos,
      normal,
      pigment,
      info,
    }))
      geo.setAttribute(name, new T.Float32BufferAttribute(a, 3));
    geo.setIndex(index);
    return geo;
  });
}
