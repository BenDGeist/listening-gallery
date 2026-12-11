// Procedural plants built from real leaf geometry (no cut-out textures), merged into one mesh per plant.
// Every vertex carries a `flex` value (0 at the base, growing toward the tips) that a shader uses to sway the leaves.
import * as THREE from "three";

export const plantTime = { value: 0 };
const UP = new THREE.Vector3(0, 1, 0);

export const plantMaterial = (() => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = plantTime;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float flex;\nuniform float uTime;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 wp = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float ph = wp.x * 0.9 + wp.z * 0.6 + position.y * 1.7;
        float f = flex * flex;
        transformed.x += (sin(uTime * 1.05 + ph) * 0.03 + sin(uTime * 2.6 + ph * 2.3) * 0.01) * f;
        transformed.z += (cos(uTime * 0.85 + ph * 1.3) * 0.028) * f;
        transformed.y += sin(uTime * 1.6 + ph) * 0.008 * f;`);
  };
  return m;
})();

class Builder {
  constructor() { this.pos = []; this.col = []; this.flex = []; this.idx = []; }
  vert(p, c, f) { this.pos.push(p.x, p.y, p.z); this.col.push(c.r, c.g, c.b); this.flex.push(f); return this.pos.length / 3 - 1; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("flex", new THREE.Float32BufferAttribute(this.flex, 1));
    g.setIndex(this.idx); g.computeVertexNormals(); return g;
  }
}

const dirFrom = (yaw, elev) => new THREE.Vector3(Math.cos(yaw) * Math.cos(elev), Math.sin(elev), Math.sin(yaw) * Math.cos(elev));
const yawOf = (d) => Math.atan2(d.z, d.x);
const elevOf = (d) => Math.asin(THREE.MathUtils.clamp(d.y / d.length(), -1, 1));

// One leaf (or stem): a strip of 3 vertices per row that arcs under gravity, folded along its midrib.
function blade(b, o) {
  const segs = o.segs ?? 8;
  const h = new THREE.Vector3(Math.cos(o.yaw), 0, Math.sin(o.yaw));
  const side = new THREE.Vector3(-h.z, 0, h.x);
  const p = o.origin.clone();
  const pts = [], elevs = [], rows = [];
  const tmp = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const e = o.elev - (o.droop ?? 0) * Math.pow(t, 1.4);
    const dir = h.clone().multiplyScalar(Math.cos(e)).addScaledVector(UP, Math.sin(e));
    if (i > 0) {
      const ePrev = o.elev - (o.droop ?? 0) * Math.pow((i - 1) / segs, 1.4);
      p.add(h.clone().multiplyScalar(Math.cos(ePrev)).addScaledVector(UP, Math.sin(ePrev)).multiplyScalar(o.len / segs));
    }
    const n = new THREE.Vector3().crossVectors(side, dir).normalize();
    const w = (o.width * (o.widthFn ? o.widthFn(t) : 1)) / 2;
    const f = (o.flex0 ?? 0) + t * (o.flexScale ?? 1);
    tmp.copy(o.base).lerp(o.tip ?? o.base, t);
    const mid = o.rowColor ? o.rowColor(t, i, tmp.clone()) : tmp.clone().offsetHSL(0, 0, 0.035);
    const edge = o.edge ? tmp.clone().lerp(o.edge, 0.85) : tmp.clone().offsetHSL(0, 0, -0.02);
    const c = p.clone().addScaledVector(n, (o.fold ?? 0.15) * w);
    rows.push([b.vert(p.clone().addScaledVector(side, -w), edge, f), b.vert(c, mid, f), b.vert(p.clone().addScaledVector(side, w), edge, f)]);
    pts.push(p.clone()); elevs.push(e);
  }
  for (let i = 0; i < segs; i++) {
    const [l0, c0, r0] = rows[i], [l1, c1, r1] = rows[i + 1];
    b.idx.push(l0, c0, l1, c0, c1, l1, c0, r0, c1, r0, r1, c1);
  }
  return { pts, elevs, h };
}

const taper = (t) => Math.pow(Math.sin(Math.PI * (0.08 + 0.92 * t)), 0.75);
const heart = (stalk) => (t) => (t < stalk ? 0.07 : Math.pow(Math.sin(Math.PI * ((t - stalk) / (1 - stalk))), 0.6) * (1.12 - 0.3 * ((t - stalk) / (1 - stalk))));

// A feather frond: a curved rachis lined with drooping leaflets (kentia palms, Boston ferns).
function frond(b, o, rand) {
  const segs = 14;
  const r = blade(b, { origin: o.origin, yaw: o.yaw, elev: o.elev, len: o.len, width: o.rachisW ?? 0.012, droop: o.droop, segs,
    base: o.stem ?? o.base, tip: o.base, flex0: o.flex0, flexScale: o.flexScale, fold: 0 });
  const n = o.pairs ?? 22;
  for (let k = 0; k < n; k++) {
    const t = 0.12 + (0.86 * k) / (n - 1);
    const fi = t * segs, i0 = Math.floor(fi), fr = fi - i0;
    const at = r.pts[Math.min(i0, segs)].clone().lerp(r.pts[Math.min(i0 + 1, segs)], fr);
    const e = r.elevs[Math.min(i0, segs)];
    const l = o.leafLen * Math.pow(Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)), 0.7) * (1 - 0.3 * t);
    for (const s of [-1, 1]) {
      blade(b, { origin: at, yaw: o.yaw + s * (1.2 - 0.45 * t) + (rand() - 0.5) * 0.15, elev: e - 0.35 - rand() * 0.2, len: l, width: o.leafW,
        widthFn: taper, droop: o.leafDroop ?? 0.7, segs: 3, fold: 0.25, base: o.base.clone().offsetHSL(0, 0, (rand() - 0.5) * 0.05), tip: o.tip,
        flex0: (o.flex0 ?? 0) + t * (o.flexScale ?? 1), flexScale: 0.15 });
    }
  }
}

const C = (hex, rand, j = 1) => new THREE.Color(hex).offsetHSL((rand() - 0.5) * 0.025 * j, (rand() - 0.5) * 0.12 * j, (rand() - 0.5) * 0.07 * j);

const kinds = {
  kentia(b, s, rand) {
    const stems = 3 + Math.floor(rand() * 2);
    for (let k = 0; k < stems; k++) {
      const a = rand() * Math.PI * 2, h = (0.75 + rand() * 0.75) * s, lean = 1.38 + rand() * 0.12;
      const o = new THREE.Vector3(Math.cos(a) * 0.05 * s, 0, Math.sin(a) * 0.05 * s);
      const stem = blade(b, { origin: o, yaw: a, elev: lean, len: h, width: 0.035 * s, segs: 5, fold: 0.4, base: C(0x5d6b33, rand), tip: C(0x48662a, rand), flexScale: 0.35 });
      const top = stem.pts[stem.pts.length - 1];
      const fr = 5 + Math.floor(rand() * 3);
      for (let i = 0; i < fr; i++) {
        frond(b, { origin: top, yaw: a + (i / fr) * Math.PI * 2 + rand() * 0.5, elev: 0.75 + rand() * 0.6, len: (0.75 + rand() * 0.35) * s, droop: 1.7,
          leafLen: 0.3 * s, leafW: 0.034 * s, base: C(0x2f6a26, rand), tip: C(0x5b9a3a, rand), stem: C(0x6f7a3a, rand), flex0: 0.35, flexScale: 1.0, pairs: 20 }, rand);
      }
    }
  },
  fern(b, s, rand) {
    const n = 20 + Math.floor(rand() * 6);
    for (let i = 0; i < n; i++) {
      frond(b, { origin: new THREE.Vector3((rand() - 0.5) * 0.06, 0, (rand() - 0.5) * 0.06), yaw: (i / n) * Math.PI * 2 + rand() * 0.4, elev: 0.35 + rand() * 0.95,
        len: (0.45 + rand() * 0.3) * s, droop: 2.1, leafLen: 0.085 * s, leafW: 0.026 * s, leafDroop: 0.4, base: C(0x3f8a2c, rand), tip: C(0x7cbf4a, rand),
        stem: C(0x55803a, rand), rachisW: 0.008, pairs: 24 }, rand);
    }
  },
  lily(b, s, rand) {
    const n = 12 + Math.floor(rand() * 5);
    for (let i = 0; i < n; i++) {
      blade(b, { origin: new THREE.Vector3(), yaw: (i / n) * Math.PI * 2 + rand() * 0.5, elev: 0.95 + rand() * 0.45, len: (0.42 + rand() * 0.2) * s, width: 0.15 * s,
        widthFn: heart(0.38), droop: 1.5, fold: 0.3, segs: 10, base: C(0x2b5a22, rand), tip: C(0x1f4a1a, rand) });
    }
    const fl = 2 + Math.floor(rand() * 3);
    for (let i = 0; i < fl; i++) {
      const a = rand() * Math.PI * 2;
      const st = blade(b, { origin: new THREE.Vector3(Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04), yaw: a, elev: 1.45, len: (0.5 + rand() * 0.15) * s, width: 0.012, segs: 4, fold: 0, base: C(0x4a6a2a, rand), droop: 0.15 });
      const top = st.pts[st.pts.length - 1];
      blade(b, { origin: top, yaw: a + Math.PI * 0.1, elev: 1.2, len: 0.13 * s, width: 0.075 * s, widthFn: taper, droop: 0.5, fold: 0.6, segs: 5,
        base: new THREE.Color(0xf4f2e6), tip: new THREE.Color(0xfbfbf4), flex0: 1, flexScale: 0.1 });
      blade(b, { origin: top, yaw: a, elev: 1.5, len: 0.06 * s, width: 0.014, segs: 2, base: new THREE.Color(0xe9dc9a), flex0: 1, flexScale: 0 });
    }
  },
  snake(b, s, rand) {
    const n = 8 + Math.floor(rand() * 4);
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      blade(b, { origin: new THREE.Vector3(Math.cos(a) * 0.06 * s, 0, Math.sin(a) * 0.06 * s), yaw: a, elev: 1.33 + rand() * 0.2, len: (0.55 + rand() * 0.45) * s,
        width: 0.085 * s, widthFn: taper, droop: 0.12, fold: 0.18, segs: 12, base: C(0x23431e, rand), edge: new THREE.Color(0xc8b54a),
        rowColor: (t, k, c) => (k % 2 ? c.offsetHSL(0, -0.05, 0.08) : c.offsetHSL(0, 0, -0.03)), flexScale: 0.5 });
    }
  },
  hosta(b, s, rand) {
    const n = 11 + Math.floor(rand() * 4);
    for (let i = 0; i < n; i++) {
      blade(b, { origin: new THREE.Vector3(), yaw: (i / n) * Math.PI * 2 + rand() * 0.5, elev: 0.9 + rand() * 0.4, len: (0.36 + rand() * 0.12) * s, width: 0.24 * s,
        widthFn: heart(0.3), droop: 1.7, fold: 0.22, segs: 10, base: C(0x41663a, rand), tip: C(0x4f7a45, rand), edge: new THREE.Color(0xe7e2b5) });
    }
  },
  bigleaf(b, s, rand) {
    const n = 6 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i++) {
      blade(b, { origin: new THREE.Vector3(), yaw: (i / n) * Math.PI * 2 + rand() * 0.6, elev: 1.25 + rand() * 0.2, len: (0.95 + rand() * 0.4) * s, width: 0.42 * s,
        widthFn: heart(0.55), droop: 2.4, fold: 0.18, segs: 14, base: C(0x3a5a26, rand), tip: C(0x1d4a1f, rand), flexScale: 1.2 });
    }
  },
  orchid(b, s, rand) {
    for (let i = 0; i < 4; i++) blade(b, { origin: new THREE.Vector3(), yaw: i * 1.6 + rand(), elev: 0.5, len: 0.22 * s, width: 0.07 * s, widthFn: taper, droop: 0.9, fold: 0.25, segs: 5, base: C(0x2f5a28, rand) });
    const a = rand() * Math.PI * 2;
    const st = blade(b, { origin: new THREE.Vector3(), yaw: a, elev: 1.45, len: 0.62 * s, width: 0.008, segs: 10, droop: 2.0, fold: 0, base: C(0x5a6a3a, rand), flexScale: 1.1 });
    const petal = rand() > 0.5 ? 0xf2f0f4 : 0xd8508f, lip = 0xe7c04a;
    for (let k = 4; k <= 10; k++) {
      const at = st.pts[k], out = dirFrom(a, 0);
      const side = new THREE.Vector3(-out.z, 0, out.x);
      for (let q = 0; q < 5; q++) {
        const ang = (q / 5) * Math.PI * 2 + 0.3;
        const d = side.clone().multiplyScalar(Math.cos(ang)).addScaledVector(UP, Math.sin(ang)).addScaledVector(out, 0.35);
        blade(b, { origin: at, yaw: yawOf(d), elev: elevOf(d), len: 0.05 * s * (q === 4 ? 0.8 : 1), width: 0.04 * s, widthFn: taper, segs: 2, fold: 0.1,
          base: new THREE.Color(q === 4 ? lip : petal), flex0: 0.2 + k * 0.1, flexScale: 0 });
      }
    }
  },
  trail(b, s, rand) {
    // pothos spilling over a planter edge, hanging along +x
    const vines = 3 + Math.floor(rand() * 3);
    for (let v = 0; v < vines; v++) {
      const z0 = (rand() - 0.5) * 0.5 * s, drop = (0.35 + rand() * 0.5) * s;
      for (let k = 1; k <= 12; k++) {
        const t = k / 12;
        const at = new THREE.Vector3(0.05 + 0.12 * Math.sqrt(t), -drop * Math.pow(t, 1.5), z0 + Math.sin(t * 6 + v) * 0.04);
        blade(b, { origin: at, yaw: (rand() - 0.5) * 1.6, elev: -0.1 + rand() * 0.5, len: 0.08 * s, width: 0.065 * s, widthFn: heart(0.25), droop: 0.8, fold: 0.15, segs: 4,
          base: C(0x3f7a2a, rand), tip: C(0x8fb84a, rand), flex0: t * 1.2, flexScale: 0.15 });
      }
    }
  },
};

export function makePlant(kind, s, rand) {
  const b = new Builder();
  kinds[kind](b, s, rand);
  const m = new THREE.Mesh(b.geometry(), plantMaterial);
  return m;
}
