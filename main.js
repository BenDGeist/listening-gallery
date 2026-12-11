import * as THREE from "three";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import { albums } from "./albums.js";

// ---------- Gallery dimensions (metres) ----------
const W = 9;            // hall width
const H = 3.7;          // low Prairie ceiling
const RAIL = 2.55;      // oak picture rail / band height
const BAY = 4.8;        // spacing between brick piers
const PER_SIDE = albums.length / 2;
const ENTRY = 6;        // open space by the fireplace
const L = ENTRY + PER_SIDE * BAY + 7; // total hall length
const EYE = 1.65;
const CONS = -ENTRY - PER_SIDE * BAY; // where the hall opens into the conservatory

// ---------- Renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b140c);
scene.fog = new THREE.Fog(0x2a1f12, 18, 70);

const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.05, 120);
camera.position.set(0, EYE, -2.6);
camera.lookAt(0, EYE, -20);

// ---------- Procedural textures ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

// Roman brick: long, thin, golden bricks with deep raked horizontal joints (Wright's signature).
function brickTex(rx, ry) {
  return canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = "#5c4428"; g.fillRect(0, 0, w, h);
    const bh = 22, bw = 190, joint = 7;
    for (let row = 0, y = 0; y < h; row++, y += bh + joint) {
      const off = (row % 2) * bw * 0.5;
      for (let x = -off; x < w; x += bw + 2) {
        const v = rand();
        const r = 176 + v * 34, gg = 132 + v * 26, b = 78 + v * 20;
        g.fillStyle = `rgb(${r|0},${gg|0},${b|0})`;
        g.fillRect(x, y, bw, bh);
        g.fillStyle = `rgba(255,235,190,${0.08 + rand() * 0.08})`;
        g.fillRect(x, y, bw, 3);
      }
    }
  }, [rx, ry]);
}

function oakTex(rx = 1, ry = 1, light = false) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = light ? "#a47a48" : "#7d5730"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const y = rand() * h, a = 0.04 + rand() * 0.1;
      g.strokeStyle = rand() > 0.5 ? `rgba(60,36,14,${a})` : `rgba(220,170,110,${a})`;
      g.lineWidth = 1 + rand() * 3;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.01 + i) * 4);
      g.stroke();
    }
  }, [rx, ry]);
}

function floorTex() {
  return canvasTex(1024, 1024, (g, w, h) => {
    const plank = 64;
    for (let x = 0; x < w; x += plank) {
      let y = -rand() * 400;
      while (y < h) {
        const len = 300 + rand() * 400, v = rand();
        g.fillStyle = `rgb(${120 + v * 30 | 0},${82 + v * 22 | 0},${46 + v * 14 | 0})`;
        g.fillRect(x, y, plank, len);
        for (let k = 0; k < 14; k++) {
          g.strokeStyle = `rgba(50,30,12,${0.05 + rand() * 0.08})`;
          g.beginPath(); const gx = x + rand() * plank; g.moveTo(gx, y); g.lineTo(gx + rand() * 6 - 3, y + len); g.stroke();
        }
        g.fillStyle = "rgba(30,18,8,.55)"; g.fillRect(x, y, plank, 2);
        y += len;
      }
      g.fillStyle = "rgba(30,18,8,.6)"; g.fillRect(x, 0, 2, h);
    }
  }, [W / 3, L / 3]);
}

function plasterTex(tint = "#e2d2ad") {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = tint; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${rand() > .5 ? "255,250,235" : "120,95,55"},${rand() * 0.05})`;
      g.fillRect(rand() * w, rand() * h, 2, 2);
    }
  }, [6, 2]);
}

// Art glass in the spirit of the Martin House "Tree of Life" windows: clear field, gold/green chevrons, bronze leading.
function artGlassTex(wide = false) {
  return canvasTex(wide ? 1024 : 384, 512, (g, w, h) => {
    g.fillStyle = "#e9e6d2"; g.fillRect(0, 0, w, h);
    const lead = "#3a2e1c";
    const motif = (cx) => {
      // stem
      g.fillStyle = lead; g.fillRect(cx - 3, 0, 6, h);
      // stacked chevrons (the "tree")
      for (let k = 0; k < 4; k++) {
        const y = 70 + k * 92;
        g.beginPath(); g.moveTo(cx, y); g.lineTo(cx + 70, y + 54); g.lineTo(cx + 70, y + 70); g.lineTo(cx, y + 18);
        g.lineTo(cx - 70, y + 70); g.lineTo(cx - 70, y + 54); g.closePath();
        g.fillStyle = k % 2 ? "#7f9a42" : "#c9a43a"; g.fill(); g.lineWidth = 4; g.strokeStyle = lead; g.stroke();
      }
      // small jewel squares
      [[-46, 34], [34, 34], [-46, 450], [34, 450]].forEach(([dx, y]) => {
        g.fillStyle = "#d98a2b"; g.fillRect(cx + dx, y, 12, 12); g.strokeStyle = lead; g.lineWidth = 3; g.strokeRect(cx + dx, y, 12, 12);
      });
    };
    const n = wide ? 3 : 1;
    for (let i = 0; i < n; i++) motif((w / n) * (i + 0.5));
    g.strokeStyle = lead; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
    g.lineWidth = 3;
    for (let x = 28; x < w; x += 56) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 24); g.moveTo(x, h - 24); g.lineTo(x, h); g.stroke(); }
    g.beginPath(); g.moveTo(0, 24); g.lineTo(w, 24); g.moveTo(0, h - 24); g.lineTo(w, h - 24); g.stroke();
  });
}

// Golden glass mosaic with hanging wisteria, after the Martin House fireplace.
function wisteriaTex() {
  return canvasTex(1024, 384, (g, w, h) => {
    for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) {
      const v = rand();
      g.fillStyle = `rgb(${196 + v * 40 | 0},${150 + v * 36 | 0},${60 + v * 30 | 0})`;
      g.fillRect(x, y, 7, 7);
    }
    g.strokeStyle = "#5a4520"; g.lineWidth = 6;
    g.beginPath(); g.moveTo(0, 40); g.bezierCurveTo(250, 10, 600, 70, w, 30); g.stroke();
    for (let i = 0; i < 16; i++) {
      const x = 40 + i * 62 + rand() * 20, top = 40 + rand() * 20, len = 150 + rand() * 150;
      for (let y = top; y < top + len; y += 9) {
        const spread = 24 * (1 - (y - top) / len) + 4;
        for (let k = 0; k < 3; k++) {
          const v = rand();
          g.fillStyle = v > .5 ? "#7e5aa6" : v > .2 ? "#a487c8" : "#5a3d80";
          g.fillRect(x + (rand() - .5) * spread * 2, y, 7, 7);
        }
      }
      for (let k = 0; k < 10; k++) { g.fillStyle = rand() > .5 ? "#6d8a3c" : "#4f6b2a"; g.fillRect(x + (rand() - .5) * 60, top - 10 + rand() * 30, 8, 8); }
    }
  });
}

function rugTex() {
  return canvasTex(256, 1024, (g, w, h) => {
    g.fillStyle = "#c8b48a"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#6d3f22"; g.fillRect(0, 0, w, 18); g.fillRect(0, h - 18, w, 18); g.fillRect(0, 0, 18, h); g.fillRect(w - 18, 0, 18, h);
    g.fillStyle = "#5f6f3a"; g.fillRect(28, 0, 8, h); g.fillRect(w - 36, 0, 8, h);
    for (let y = 60; y < h; y += 120) {
      g.fillStyle = "#6d3f22"; g.fillRect(w / 2 - 30, y, 60, 12);
      g.fillStyle = "#b5862e"; g.fillRect(w / 2 - 12, y + 20, 24, 24);
      g.fillStyle = "#5f6f3a"; g.fillRect(w / 2 - 4, y + 52, 8, 40);
    }
  }, [1, 6]);
}

function glowTex() {
  return canvasTex(256, 256, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h * 0.36, 4, w / 2, h * 0.5, w * 0.48);
    r.addColorStop(0, "rgba(255,222,165,0.9)");
    r.addColorStop(0.35, "rgba(255,205,140,0.45)");
    r.addColorStop(0.7, "rgba(255,195,125,0.12)");
    r.addColorStop(1, "rgba(255,190,120,0)");
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
}

function plaqueTex(a, n) {
  return canvasTex(768, 330, (g, w, h) => {
    g.fillStyle = "#f4ecd9"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#7a5a34"; g.lineWidth = 5; g.strokeRect(12, 12, w - 24, h - 24);
    const fit = (text, font, y, color) => {
      let size = font.size; g.fillStyle = color;
      const set = () => (g.font = `${font.style || ""} ${font.weight} ${size}px ${font.family}`);
      set();
      while (g.measureText(text).width > w - 96 && size > 18) { size -= 2; set(); }
      g.fillText(text, 48, y);
    };
    fit(String(n).padStart(2, "0"), { weight: 600, size: 22, family: "'Avenir Next', Avenir, sans-serif" }, 66, "#9a7a48");
    fit(a.artist, { weight: 700, size: 46, family: "'Avenir Next', Avenir, sans-serif" }, 136, "#2b2114");
    fit(a.song, { style: "italic", weight: 400, size: 44, family: "Georgia, serif" }, 202, "#2b2114");
    fit(a.album, { weight: 400, size: 32, family: "Georgia, serif" }, 262, "#6b5639");
  });
}

// ---------- Materials ----------
const M = {
  plaster: new THREE.MeshStandardMaterial({ map: plasterTex(), roughness: 0.95 }),
  ceiling: new THREE.MeshStandardMaterial({ map: plasterTex("#e9dcbc"), roughness: 1 }),
  brick: (rx, ry) => new THREE.MeshStandardMaterial({ map: brickTex(rx, ry), roughness: 0.9 }),
  oak: new THREE.MeshStandardMaterial({ map: oakTex(2, 1), roughness: 0.6 }),
  oakLight: new THREE.MeshStandardMaterial({ map: oakTex(1, 1, true), roughness: 0.55 }),
  floor: new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.55, metalness: 0.02 }),
  glass: new THREE.MeshBasicMaterial({ map: (() => { const t = artGlassTex(); t.wrapS = THREE.RepeatWrapping; t.repeat.set(5, 1); return t; })(), color: 0xf6e6c2 }),
  glassWide: new THREE.MeshBasicMaterial({ map: artGlassTex(true), color: 0xffffff }),
  ceilGlass: new THREE.MeshBasicMaterial({ map: artGlassTex(), color: 0xffe2a8 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xb08a3e, metalness: 0.8, roughness: 0.35 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1a120a, roughness: 1 }),
};

const box = (w, h, d, mat, x, y, z, parent = scene) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); parent.add(m); return m;
};
const plane = (w, h, mat, x, y, z, ry = 0, rx = 0) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0); scene.add(m); return m;
};

// ---------- Shell ----------
const zMid = -L / 2;
plane(W, L, M.floor, 0, 0, zMid, 0, -Math.PI / 2);
const rug = plane(2.6, L - 14, new THREE.MeshStandardMaterial({ map: rugTex(), roughness: 1 }), 0, 0.005, zMid - 1, 0, -Math.PI / 2);
plane(W, -CONS, M.ceiling, 0, H, CONS / 2, 0, Math.PI / 2);
plane(L, H, M.plaster, -W / 2, H / 2, zMid, Math.PI / 2);
plane(L, H, M.plaster, W / 2, H / 2, zMid, -Math.PI / 2);

// Continuous oak bands — the long horizontals that define Prairie interiors.
for (const s of [-1, 1]) {
  const x = s * (W / 2 - 0.02);
  box(0.05, 0.12, L, M.oak, x, RAIL, zMid);           // picture rail
  box(0.05, 0.18, L, M.oak, x, 0.09, zMid);           // baseboard
  box(0.05, 0.08, L, M.oak, x, H - 0.06, zMid);       // ceiling band
  box(0.04, 0.05, L, M.oak, x, 0.95, zMid);           // chair-height strip
}

// Ceiling beams and recessed art glass lights
for (let z = -1.2; z > CONS; z -= 2.4) box(W, 0.12, 0.16, M.oak, 0, H - 0.06, z);
box(W, 0.2, 0.22, M.oak, 0, H - 0.1, CONS);
for (const s of [-1, 1]) box(0.14, 0.1, -CONS, M.oak, s * (W / 2 - 0.9), H - 0.05, CONS / 2);
for (let z = -2.4; z > CONS; z -= 4.8) {
  plane(0.9, 0.9, M.ceilGlass, 0, H - 0.005, z, 0, Math.PI / 2);
  box(1.0, 0.04, 0.06, M.oak, 0, H - 0.02, z - 0.48); box(1.0, 0.04, 0.06, M.oak, 0, H - 0.02, z + 0.48);
}

// ---------- Lighting ----------
scene.add(new THREE.HemisphereLight(0xfff0d2, 0x4a3822, 1.0));
for (let z = -4; z > -L; z -= 9) {
  const p = new THREE.PointLight(0xffd8a0, 9, 16, 1.6);
  p.position.set(0, H - 0.4, z); scene.add(p);
}

// ---------- Bays: brick piers, clerestory glass, and the records ----------
const bayZ = (i) => -ENTRY - i * BAY - BAY / 2;
const pierMat = M.brick(1, 6);
for (const s of [-1, 1]) {
  for (let i = 0; i <= PER_SIDE; i++) {
    const z = -ENTRY - i * BAY;
    box(0.36, H, 0.72, pierMat, s * (W / 2 - 0.18), H / 2, z);
    box(0.4, 0.14, 0.78, M.oak, s * (W / 2 - 0.2), RAIL, z); // oak cap ties pier into the band
  }
  for (let i = 0; i < PER_SIDE; i++) {
    const z = bayZ(i), x = s * (W / 2 - 0.03), gw = BAY - 1.3;
    plane(gw, 0.82, M.glass, x, (RAIL + H) / 2 + 0.02, z, -s * Math.PI / 2);
    box(0.04, 0.05, gw + 0.1, M.oak, x, RAIL + 0.13, z);
    box(0.04, 0.05, gw + 0.1, M.oak, x, H - 0.15, z);
    for (let k = -1; k <= 1; k += 2 / 3) box(0.04, 0.82, 0.04, M.oak, x, (RAIL + H) / 2 + 0.02, z + (k * gw) / 2);
  }
}

// Fireplace wall (entry)
plane(W, H, M.plaster, 0, H / 2, 0, Math.PI);
box(W, 0.12, 0.05, M.oak, 0, RAIL, -0.03);
box(4.4, RAIL, 0.7, M.brick(2.2, 3.2), 0, RAIL / 2, -0.35);
box(4.6, 0.14, 0.8, M.oak, 0, RAIL + 0.05, -0.4);
plane(2.8, 0.95, new THREE.MeshBasicMaterial({ map: wisteriaTex(), color: 0xf2e2c0 }), 0, 1.75, -0.705, 0);
box(1.5, 0.9, 0.3, M.dark, 0, 0.45, -0.58);
const ember = new THREE.PointLight(0xff8a3a, 2.2, 5, 2); ember.position.set(0, 0.4, -0.9); scene.add(ember);
plane(1.3, 0.25, new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.55 }), 0, 0.14, -0.43, 0);
box(4.8, 0.12, 1.0, M.oakLight, 0, 0.06, -0.85); // hearth

// Welcome sign beside the fireplace
plane(1.2, 0.62, new THREE.MeshBasicMaterial({ map: canvasTex(768, 400, (g, w, h) => {
  g.fillStyle = "#f4ecd9"; g.fillRect(0, 0, w, h);
  g.strokeStyle = "#7a5a34"; g.lineWidth = 8; g.strokeRect(16, 16, w - 32, h - 32);
  g.fillStyle = "#9a7a48"; g.font = "600 22px 'Avenir Next', sans-serif"; g.fillText("WELCOME TO", 52, 92);
  g.fillStyle = "#2b2114"; g.font = "600 60px Georgia, serif"; g.fillText("The Listening", 52, 170); g.fillText("Gallery", 52, 236);
  g.fillStyle = "#5a4630"; g.font = "28px 'Avenir Next', sans-serif"; g.fillText("24 records · one song each", 52, 300);
  g.font = "italic 24px Georgia, serif"; g.fillText("Look at a record to hear it.", 52, 344);
}), color: 0xf0e4c8 }), -3.3, 1.55, -0.02, Math.PI);

// Low Prairie benches down the middle (also used for collision)
const obstacles = [];
for (let i = 1; i < PER_SIDE; i += 4) {
  const z = bayZ(i) - BAY / 2;
  box(0.6, 0.08, 2.0, M.oakLight, 0, 0.45, z);
  box(0.5, 0.4, 0.12, M.oak, 0, 0.2, z - 0.85); box(0.5, 0.4, 0.12, M.oak, 0, 0.2, z + 0.85);
  box(0.06, 0.06, 1.7, M.oak, 0, 0.12, z);
  obstacles.push({ minX: -0.55, maxX: 0.55, minZ: z - 1.25, maxZ: z + 1.25 });
}

// ---------- Plants ----------
function frondTex() {
  return canvasTex(128, 512, (g, w, h) => {
    g.lineCap = "round";
    for (let y = h - 14; y > 16; y -= 8) {
      const t = 1 - y / h, len = 58 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 6;
      for (const s of [-1, 1]) {
        const v = rand();
        g.strokeStyle = `rgb(${50 + v * 30},${96 + v * 40},${38 + v * 20})`; g.lineWidth = 5;
        g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * len * 0.6, y - len * 0.2, w / 2 + s * len, y - len * 0.55); g.stroke();
      }
    }
    g.strokeStyle = "#6b7a3a"; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 6); g.stroke();
  });
}
function broadTex(spotted = false) {
  return canvasTex(128, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, "#2f5a23"); gr.addColorStop(0.5, "#4f8a35"); gr.addColorStop(1, "#2f5a23");
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(w / 2, h - 2);
    g.bezierCurveTo(-w * 0.15, h * 0.6, w * 0.2, h * 0.08, w / 2, 2);
    g.bezierCurveTo(w * 0.8, h * 0.08, w * 1.15, h * 0.6, w / 2, h - 2); g.fill();
    g.strokeStyle = "rgba(200,220,150,.6)"; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 10); g.stroke();
    if (spotted) { g.strokeStyle = "rgba(210,200,90,.9)"; g.lineWidth = 6; g.stroke(); }
  });
}
function snakeTex() {
  return canvasTex(64, 512, (g, w, h) => {
    g.beginPath(); g.moveTo(4, h); g.lineTo(w / 2, 0); g.lineTo(w - 4, h); g.closePath(); g.clip();
    g.fillStyle = "#c9b24a"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#24461f"; g.fillRect(8, 0, w - 16, h);
    for (let y = 0; y < h; y += 14) { g.fillStyle = `rgba(120,160,90,${0.25 + rand() * 0.3})`; g.fillRect(8, y, w - 16, 5); }
  });
}
const leafMat = (map) => new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 });
const PM = {
  frond: leafMat(frondTex()), broad: leafMat(broadTex()), hosta: leafMat(broadTex(true)), snake: leafMat(snakeTex()),
  trunk: new THREE.MeshStandardMaterial({ color: 0x6b5434, roughness: 1 }),
  flower: new THREE.MeshStandardMaterial({ color: 0xf6f4ea, side: THREE.DoubleSide, roughness: 0.6 }),
  concrete: new THREE.MeshStandardMaterial({ map: plasterTex("#9b978d"), roughness: 1 }),
  soil: new THREE.MeshStandardMaterial({ color: 0x2b1f14, roughness: 1 }),
};
const leafGeos = new Map();
function leafGeo(len, wid, droop) {
  const key = `${len.toFixed(2)}|${wid.toFixed(2)}|${droop}`;
  if (leafGeos.has(key)) return leafGeos.get(key);
  const geo = new THREE.PlaneGeometry(wid, len, 1, 10); geo.translate(0, len / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / len;
    pos.setZ(i, droop * len * t * t); pos.setY(i, pos.getY(i) * (1 - 0.35 * droop * t * t));
  }
  geo.computeVertexNormals(); leafGeos.set(key, geo); return geo;
}
function addLeaves(g, n, mat, { len, wid, droop, tilt: [t0, t1], y = 0, jitter = 0.25 }) {
  for (let k = 0; k < n; k++) {
    const l = len * (0.75 + rand() * 0.5);
    const m = new THREE.Mesh(leafGeo(l, wid, droop), mat);
    m.position.y = y;
    m.rotation.set(t0 + rand() * (t1 - t0), (k / n) * Math.PI * 2 + (rand() - 0.5) * jitter * 2, (rand() - 0.5) * 0.3, "YXZ");
    g.add(m);
  }
}
function plant(kind, x, y, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rand() * Math.PI * 2; scene.add(g);
  if (kind === "palm") {
    const h = 1.6 * s;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.07 * s, h, 8), PM.trunk); trunk.position.y = h / 2; g.add(trunk);
    addLeaves(g, 12, PM.frond, { len: 1.25 * s, wid: 0.6 * s, droop: 0.6, tilt: [0.45, 1.25], y: h });
    addLeaves(g, 5, PM.frond, { len: 0.9 * s, wid: 0.45 * s, droop: 0.3, tilt: [0.05, 0.35], y: h });
  } else if (kind === "fern") {
    addLeaves(g, 18, PM.frond, { len: 0.65 * s, wid: 0.32 * s, droop: 0.9, tilt: [0.4, 1.25] });
  } else if (kind === "lily") {
    addLeaves(g, 14, PM.broad, { len: 0.5 * s, wid: 0.2 * s, droop: 0.4, tilt: [0.15, 0.9] });
    for (let k = 0; k < 4; k++) {
      const a = rand() * Math.PI * 2, r = 0.08 * s;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.55 * s, 4), PM.trunk);
      stalk.position.set(Math.cos(a) * r, 0.275 * s, Math.sin(a) * r); g.add(stalk);
      const spathe = new THREE.Mesh(leafGeo(0.12 * s, 0.07 * s, 0.4), PM.flower);
      spathe.position.set(Math.cos(a) * r, 0.5 * s, Math.sin(a) * r); spathe.rotation.set(0.2, a, 0, "YXZ"); g.add(spathe);
    }
  } else if (kind === "hosta") {
    addLeaves(g, 12, PM.hosta, { len: 0.38 * s, wid: 0.28 * s, droop: 0.35, tilt: [0.8, 1.3] });
  } else if (kind === "snake") {
    addLeaves(g, 10, PM.snake, { len: 0.85 * s, wid: 0.09 * s, droop: 0.04, tilt: [0.02, 0.28], jitter: 0.6 });
  }
  return g;
}
function planter(x, z, w, d, h, kinds, s = 1) {
  box(w, h, d, PM.concrete, x, h / 2, z);
  const soil = box(w - 0.1, 0.02, d - 0.1, PM.soil, x, h - 0.02, z);
  const n = Math.max(1, Math.round((w * d) / 0.35));
  for (let k = 0; k < n; k++) {
    const kind = kinds[k % kinds.length];
    plant(kind, x + (rand() - 0.5) * (w - 0.3), h - 0.02, z + (rand() - 0.5) * (d - 0.3), s * (0.8 + rand() * 0.4));
  }
  obstacles.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  return soil;
}

// Palms in brick urns down the middle of the hall, between the benches
for (let i = 3; i < PER_SIDE; i += 4) {
  const z = bayZ(i);
  box(0.75, 0.55, 0.75, M.brick(0.4, 0.4), 0, 0.275, z);
  box(0.85, 0.07, 0.85, M.oak, 0, 0.58, z);
  plant("palm", 0, 0.6, z, 0.95);
  for (let k = 0; k < 3; k++) plant("fern", (rand() - 0.5) * 0.3, 0.6, z + (rand() - 0.5) * 0.3, 0.7);
  obstacles.push({ minX: -0.45, maxX: 0.45, minZ: z - 0.45, maxZ: z + 0.45 });
}
for (const s of [-1, 1]) { box(0.55, 0.5, 0.55, M.brick(0.3, 0.3), s * 3.75, 0.25, -4.9); plant("snake", s * 3.75, 0.5, -4.9, 1.1); plant("fern", s * 3.75, 0.5, -4.9, 0.6); }

// ---------- Conservatory: glass roof, pergola, fountain and the headless Winged Victory ----------
const zA = CONS, zB = -L, zC = (zA + zB) / 2;
// End wall in Roman brick with grey concrete piers
{ const m = M.brick(3.2, 4.4); m.color = new THREE.Color(0xa87a58); plane(W, H, m, 0, H / 2, zB, 0); }
for (const x of [-2.9, 2.9]) box(0.55, H, 0.45, PM.concrete, x, H / 2, zB + 0.22);

// Glass hip roof with wooden mullions
const roofTex = canvasTex(256, 256, (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, "#f4f1e4"); sky.addColorStop(1, "#dfe7e4");
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.strokeStyle = "#5a3a22"; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
}, [9, 7]);
{
  const apex = [0, H + 1.9, zC];
  const c = [[-W / 2, H, zA], [W / 2, H, zA], [W / 2, H, zB], [-W / 2, H, zB]];
  const pos = [], uv = [];
  for (let k = 0; k < 4; k++) {
    for (const v of [c[k], c[(k + 1) % 4], apex]) { pos.push(...v); uv.push((v[0] + W / 2) / W, (v[2] - zB) / (zA - zB)); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: roofTex, side: THREE.DoubleSide })));
  // hip rafters
  for (const v of c) {
    const a = new THREE.Vector3(...v), b = new THREE.Vector3(...apex);
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, a.distanceTo(b)), M.oak);
    r.position.copy(a).add(b).multiplyScalar(0.5); r.lookAt(b); scene.add(r);
  }
  for (const s of [-1, 1]) box(0.16, 0.18, zA - zB, M.oak, s * (W / 2 - 0.08), H - 0.05, zC);
  box(W, 0.18, 0.16, M.oak, 0, H - 0.05, zB + 0.08);
}
const daylight = new THREE.PointLight(0xfff4dc, 16, 16, 1.3); daylight.position.set(0, H + 0.6, zC); scene.add(daylight);
const skyFill = new THREE.PointLight(0xe8f0ff, 5, 10, 1.5); skyFill.position.set(0, 2.2, zB + 1.5); scene.add(skyFill);

// Pergola: reddish posts and beams with clusters of hanging bulbs
const pergolaWood = new THREE.MeshStandardMaterial({ map: oakTex(1, 2), color: 0xc2725a, roughness: 0.7 });
const postZ = []; for (let z = zA - 0.4; z > zB + 0.8; z -= 1.55) postZ.push(z);
const beamY = 3.25;
for (const x of [-2.25, 2.25]) {
  for (const z of postZ) box(0.2, beamY, 0.2, pergolaWood, x, beamY / 2, z);
  box(0.16, 0.26, zA - zB, pergolaWood, x, beamY + 0.13, zC);
}
const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2a6 });
const bulbGlow = new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd08a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.7 });
const wireMat = new THREE.MeshBasicMaterial({ color: 0x1d1610 });
postZ.forEach((z, k) => {
  box(5.0, 0.14, 0.12, pergolaWood, 0, beamY + 0.33, z);
  if (k % 2) return;
  for (const cx of [-1.2, 1.2]) {
    for (let b = 0; b < 4; b++) {
      const x = cx + (rand() - 0.5) * 0.35, zz = z + (rand() - 0.5) * 0.3, drop = 0.45 + rand() * 0.55;
      box(0.006, drop, 0.006, wireMat, x, beamY + 0.33 - drop / 2, zz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), bulbMat); bulb.position.set(x, beamY + 0.31 - drop, zz); scene.add(bulb);
      const sp = new THREE.Sprite(bulbGlow); sp.scale.set(0.35, 0.35, 1); sp.position.copy(bulb.position); scene.add(sp);
    }
  }
});
for (const z of [zA - 1.2, zB + 2.4]) { const p = new THREE.PointLight(0xffcf8f, 3.5, 7, 1.8); p.position.set(0, 2.6, z); scene.add(p); }

// Fountain niche, plinth and statue
const zS = zB + 1.25;
const stone = new THREE.MeshStandardMaterial({ map: plasterTex("#e9e3d6"), roughness: 0.9 });
const water = new THREE.MeshStandardMaterial({ color: 0x3f6670, roughness: 0.08, metalness: 0.5, transparent: true, opacity: 0.85 });
box(1.15, 1.3, 0.9, stone, 0, 0.65, zS);
box(1.3, 0.1, 1.05, stone, 0, 1.33, zS);
plane(0.42, 0.55, new THREE.MeshStandardMaterial({ color: 0x3a3127, roughness: 1 }), 0, 0.55, zS + 0.452);
plane(0.05, 0.36, new THREE.MeshBasicMaterial({ color: 0xcfe6ea, transparent: true, opacity: 0.55 }), 0, 0.42, zS + 0.47);
box(2.3, 0.4, 0.12, stone, 0, 0.2, zS + 1.3);
for (const s of [-1, 1]) box(0.12, 0.4, 0.95, stone, s * 1.09, 0.2, zS + 0.88);
plane(2.06, 0.86, water, 0, 0.33, zS + 0.86, 0, -Math.PI / 2);
obstacles.push({ minX: -1.25, maxX: 1.25, minZ: zS - 0.6, maxZ: zS + 1.45 });

const marble = new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.82 });
const nike = new THREE.Group(); nike.position.set(0, 1.38, zS); nike.scale.setScalar(1.12); scene.add(nike);
{
  // Torso and drapery as one turned form, with folds pushed into the surface
  const prof = [[0, 0], [0.36, 0], [0.38, 0.08], [0.35, 0.3], [0.29, 0.56], [0.24, 0.8], [0.2, 0.98], [0.22, 1.1], [0.26, 1.24], [0.27, 1.34], [0.22, 1.44], [0.11, 1.5], [0.07, 1.53], [0, 1.54]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.LatheGeometry(prof, 64);
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const folds = 1 + (0.07 * Math.max(0, 1.1 - y)) * Math.sin(a * 13 + y * 5) + 0.03 * Math.sin(a * 29 + y * 9);
    const lean = y * 0.12;                       // she leans into the wind
    p.setXYZ(i, x * folds, y, z * folds * 0.78 + lean);
  }
  body.computeVertexNormals();
  nike.add(new THREE.Mesh(body, marble));
  // striding left leg pressing through the cloth
  const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.62, 6, 16), marble);
  leg.position.set(-0.11, 0.42, 0.17); leg.rotation.x = -0.32; nike.add(leg);
  // drapery streaming back between the legs
  const train = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.95, 32, 1, true), marble);
  train.position.set(0.05, 0.38, -0.2); train.rotation.x = 0.55; train.scale.set(1, 1, 0.6); nike.add(train);
  // shoulder stumps (no arms) and neck (no head)
  for (const s of [-1, 1]) {
    const st = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), marble); st.position.set(s * 0.25, 1.4, 0.16); st.scale.set(1, 0.8, 1); nike.add(st);
  }
  // Wings: feathered silhouettes swept up and back from the shoulder blades
  const wing = new THREE.Shape();
  wing.moveTo(0, 0);
  wing.bezierCurveTo(0.15, 0.45, 0.45, 0.95, 1.0, 1.18);
  wing.lineTo(1.12, 1.02);
  const tips = [[1.08, 0.84], [1.02, 0.64], [0.94, 0.45], [0.82, 0.27], [0.66, 0.12], [0.48, 0.0], [0.28, -0.08], [0.1, -0.1]];
  let prev = [1.12, 1.02];
  for (const t of tips) { wing.quadraticCurveTo((prev[0] + t[0]) / 2 + 0.07, (prev[1] + t[1]) / 2 - 0.05, t[0], t[1]); prev = t; }
  wing.lineTo(0, 0);
  const wingGeo = new THREE.ExtrudeGeometry(wing, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2, curveSegments: 8 });
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(wingGeo, marble);
    w.position.set(s * 0.12, 1.22, -0.1);
    w.rotation.set(0, s > 0 ? 0.62 : Math.PI - 0.62, 0);
    w.rotateZ(-0.2);
    w.scale.setScalar(1.15);
    nike.add(w);
    // a second layer of shorter feathers
    const cov = new THREE.Mesh(wingGeo, marble);
    cov.position.copy(w.position).add(new THREE.Vector3(s * 0.03, 0.05, 0.02));
    cov.rotation.copy(w.rotation); cov.scale.set(0.7, 0.75, 1.4); nike.add(cov);
  }
}
const statueLight = new THREE.SpotLight(0xfff1d8, 14, 8, 0.5, 0.6, 1.2);
statueLight.position.set(0, 3.3, zS + 3); statueLight.target = nike; scene.add(statueLight);

// Raised concrete planters packed with tropical plants
for (const s of [-1, 1]) {
  planter(s * (W / 2 - 0.65), zC + 0.2, 1.1, 5.4, 0.6, ["palm", "snake", "lily", "fern", "hosta", "fern"], 1);
  planter(s * 1.85, zS + 0.75, 0.9, 1.1, 0.45, ["lily", "fern", "hosta"], 0.9);
}
for (const s of [-1, 1]) for (const z of [zA - 0.3, zA - 1.6]) plant("fern", s * 3.9, 0, z, 0.8);

// ---------- Records on the wall ----------
const glow = glowTex();
const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe7b8, side: THREE.DoubleSide });
const frameGeo = new THREE.BoxGeometry(1.36, 1.36, 0.07);
const coverGeo = new THREE.PlaneGeometry(1.08, 1.08);
const paintings = [];
const coverMeshes = [];

albums.forEach((a, idx) => {
  const side = idx < PER_SIDE ? -1 : 1;              // first half on the left, second half on the right
  const bay = idx < PER_SIDE ? idx : idx - PER_SIDE;
  const z = bayZ(bay);
  const wallX = side * (W / 2);
  const g = new THREE.Group();
  g.position.set(wallX - side * 0.04, 1.55, z);
  g.rotation.y = -side * Math.PI / 2;               // face into the hall
  scene.add(g);

  const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.6),
    new THREE.MeshBasicMaterial({ map: glow, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.position.set(0, 0.25, -0.01); g.add(pool);

  const frame = new THREE.Mesh(frameGeo, M.oak); frame.position.z = 0.035; g.add(frame);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 1.22), new THREE.MeshStandardMaterial({ color: 0xf1e7cf, roughness: 1 }));
  mat.position.z = 0.072; g.add(mat);
  const coverMat = new THREE.MeshBasicMaterial({ color: 0x3a2c1c });
  const cover = new THREE.Mesh(coverGeo, coverMat); cover.position.z = 0.074; cover.userData.index = idx; g.add(cover);
  coverMeshes.push(cover);

  // brass picture light
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 12), M.brass);
  lamp.rotation.z = Math.PI / 2; lamp.position.set(0, 0.86, 0.22); g.add(lamp);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8), M.brass);
  arm.rotation.x = Math.PI / 2; arm.position.set(0, 0.86, 0.11); g.add(arm);
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.02), M.brass); mount.position.set(0, 0.86, 0.01); g.add(mount);
  const bulb = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.03), lampGlowMat);
  bulb.rotation.x = Math.PI / 2; bulb.position.set(0, 0.823, 0.22); g.add(bulb);

  // plaque
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.275), new THREE.MeshBasicMaterial({ map: plaqueTex(a, idx + 1), color: 0xf2eadb }));
  plaque.position.set(1.22, -0.36, 0.026); g.add(plaque);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.69, 0.32, 0.03), M.oak); back.position.set(1.22, -0.36, 0.008); g.add(back);

  const center = new THREE.Vector3(); cover.getWorldPosition(center);
  const normal = new THREE.Vector3(-side, 0, 0);
  paintings.push({ a, idx, center, normal, coverMat, pool });
});

// Album art: 640px covers listed in albums.js.
const loader = new THREE.TextureLoader();
loader.setCrossOrigin("anonymous");
let loaded = 0;
const loadingEl = document.getElementById("loading");
await Promise.all(paintings.map(async (p) => {
  try {
    const tex = await loader.loadAsync(p.a.cover);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    p.coverMat.map = tex; p.coverMat.color.set(0xf2f2f2); p.coverMat.needsUpdate = true;
  } catch (e) { console.warn("Cover failed", p.a.album, e); }
  loadingEl.textContent = `Hanging the records… ${++loaded}/${paintings.length}`;
}));
loadingEl.textContent = "";
document.getElementById("enter").disabled = false;

// ---------- Preview player: Spotify's public 30-second clips in a plain <audio> element ----------
const nowEl = document.getElementById("now");
const nowLabel = document.getElementById("nowLabel");
const npSong = document.getElementById("npSong");
const npMeta = document.getElementById("npMeta");
const npToggle = document.getElementById("npToggle");
const npProg = document.getElementById("npProg");
const audio = new Audio();
audio.preload = "auto";
let current = -1, shown = -1, targetVol = 1;

function showNow(i, label) {
  const a = albums[i];
  nowEl.style.display = "block";
  nowLabel.textContent = label;
  npSong.textContent = a.song;
  npMeta.textContent = `${a.artist} · ${a.album}`;
}
function playIndex(i) {
  if (i === current) return;
  current = i;
  if (shown !== i) { audio.src = albums[i].preview; shown = i; audio.volume = 0; }
  targetVol = 1;
  showNow(i, `No. ${String(i + 1).padStart(2, "0")} · Now playing`);
  audio.play().catch((e) => console.warn("Preview blocked", e));
}
function pauseAll() {
  if (current === -1) return;
  current = -1;
  targetVol = 0;                       // fade out in the loop, then pause
  nowLabel.textContent = "Paused · look at a record to listen";
}
audio.addEventListener("play", () => { npToggle.textContent = "❚❚"; });
audio.addEventListener("pause", () => { npToggle.textContent = "▶"; });
audio.addEventListener("ended", () => { current = -1; nowLabel.textContent = "Preview ended · look away and back to replay"; });
audio.addEventListener("timeupdate", () => { npProg.style.width = `${(audio.currentTime / (audio.duration || 30)) * 100}%`; });
npToggle.addEventListener("click", () => {
  if (shown === -1) return;
  if (audio.paused) { current = shown; targetVol = 1; audio.play(); showNow(shown, `No. ${String(shown + 1).padStart(2, "0")} · Now playing`); }
  else { audio.pause(); current = -1; nowLabel.textContent = "Paused"; }
});

// ---------- Controls ----------
const controls = new PointerLockControls(camera, document.body);
const intro = document.getElementById("intro");
const crosshair = document.getElementById("crosshair");
const hint = document.getElementById("hint");
const guideBtn = document.getElementById("guideBtn");
const dir = document.getElementById("directory");
const isTouch = matchMedia("(pointer: coarse)").matches;
let started = false;

function showHud(on) { crosshair.style.display = hint.style.display = guideBtn.style.display = on ? "block" : "none"; }
document.getElementById("enter").addEventListener("click", () => {
  started = true; intro.style.display = "none"; showHud(true);
  if (isTouch) { document.getElementById("touch").style.display = "flex"; hint.textContent = "Drag to look · hold Walk to move"; }
  else controls.lock();
});
controls.addEventListener("lock", () => { dir.style.display = "none"; });
controls.addEventListener("unlock", () => { if (started && dir.style.display !== "grid") { hint.innerHTML = "Paused — click the gallery to keep walking · <kbd>G</kbd> guide"; } });
renderer.domElement.addEventListener("click", () => {
  if (!started || isTouch) return;
  if (!controls.isLocked) { controls.lock(); hint.innerHTML = "Look at a record to play it · <kbd>G</kbd> guide · <kbd>Esc</kbd> pause"; return; }
  // clicking a record plays it straight away
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  const hit = ray.intersectObjects(coverMeshes)[0];
  if (hit) playIndex(hit.object.userData.index);
});

const keys = {};
addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (e.code === "KeyG" && started) toggleGuide();
});
addEventListener("keyup", (e) => { keys[e.code] = false; });

// Touch: drag to look, hold the Walk button to move forward
let walkHeld = false, lastTouch = null;
const walkBtn = document.getElementById("walkBtn");
walkBtn.addEventListener("touchstart", (e) => { e.preventDefault(); walkHeld = true; });
walkBtn.addEventListener("touchend", () => { walkHeld = false; });
const euler = new THREE.Euler(0, 0, 0, "YXZ");
renderer.domElement.addEventListener("touchstart", (e) => { lastTouch = e.touches[0]; });
renderer.domElement.addEventListener("touchmove", (e) => {
  const t = e.touches[0]; if (!lastTouch) return;
  euler.setFromQuaternion(camera.quaternion);
  euler.y -= (t.clientX - lastTouch.clientX) * 0.005;
  euler.x = Math.max(-1.2, Math.min(1.2, euler.x - (t.clientY - lastTouch.clientY) * 0.005));
  camera.quaternion.setFromEuler(euler); lastTouch = t;
});

// Gallery guide: teleport to stand in front of any record
const dirList = document.getElementById("dirList");
albums.forEach((a, i) => {
  const li = document.createElement("li");
  const b = document.createElement("button");
  b.innerHTML = `<b>${String(i + 1).padStart(2, "0")} · ${a.song}</b><span>${a.artist} — <i>${a.album}</i></span>`;
  b.addEventListener("click", () => goTo(i));
  li.appendChild(b); dirList.appendChild(li);
});
function toggleGuide() {
  const open = dir.style.display === "grid";
  dir.style.display = open ? "none" : "grid";
  if (!open) controls.unlock(); else if (!isTouch) controls.lock();
}
guideBtn.addEventListener("click", toggleGuide);
dir.addEventListener("click", (e) => { if (e.target === dir) toggleGuide(); });
function goTo(i) {
  const p = paintings[i];
  camera.position.copy(p.center).addScaledVector(p.normal, 2.3).setY(EYE);
  camera.lookAt(p.center.x, EYE - 0.05, p.center.z);
  dir.style.display = "none";
  if (!isTouch) controls.lock();
  playIndex(i);
}

// ---------- Loop: movement + "look to listen" ----------
const ray = new THREE.Raycaster();
const clock = new THREE.Clock();
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), tmp = new THREE.Vector3();
let focus = -1, focusSince = 0, lostSince = 0;

function collide(pos) {
  const m = 0.35;
  pos.x = Math.max(-W / 2 + 0.45 + m, Math.min(W / 2 - 0.45 - m, pos.x));
  pos.z = Math.max(-L + 1.0, Math.min(-1.3, pos.z));
  for (const o of obstacles) {
    if (pos.x > o.minX - m && pos.x < o.maxX + m && pos.z > o.minZ - m && pos.z < o.maxZ + m) {
      const dx = pos.x < 0 ? (o.minX - m) - pos.x : (o.maxX + m) - pos.x;
      const dz = Math.min(Math.abs(o.minZ - m - pos.z), Math.abs(o.maxZ + m - pos.z));
      if (Math.abs(dx) < dz) pos.x += dx; else pos.z = pos.z < (o.minZ + o.maxZ) / 2 ? o.minZ - m : o.maxZ + m;
    }
  }
}

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  const active = controls.isLocked || (isTouch && started);
  if (active) {
    const speed = (keys.ShiftLeft || keys.ShiftRight ? 4.2 : 2.2) * dt;
    camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    right.crossVectors(fwd, camera.up).normalize();
    const mv = tmp.set(0, 0, 0);
    if (keys.KeyW || keys.ArrowUp || walkHeld) mv.add(fwd);
    if (keys.KeyS || keys.ArrowDown) mv.sub(fwd);
    if (keys.KeyD || keys.ArrowRight) mv.add(right);
    if (keys.KeyA || keys.ArrowLeft) mv.sub(right);
    if (mv.lengthSq()) camera.position.addScaledVector(mv.normalize(), speed);
    collide(camera.position);
    camera.position.y = EYE + (mv.lengthSq() ? Math.sin(t * 9) * 0.012 : 0);

    // Which record are you looking at? Close enough and roughly centred in view.
    camera.getWorldDirection(fwd);
    let best = -1, bestScore = 0;
    for (const p of paintings) {
      tmp.subVectors(p.center, camera.position);
      const d = tmp.length();
      if (d > 4.2) continue;
      const facing = tmp.normalize().dot(fwd);
      const inFront = -tmp.dot(p.normal) > 0.2;     // standing in front of the wall it hangs on
      if (facing > 0.86 && inFront) {
        const score = facing - d * 0.05;
        if (score > bestScore) { bestScore = score; best = p.idx; }
      }
    }
    if (best !== focus) { focus = best; focusSince = t; if (best === -1) lostSince = t; }
    if (focus !== -1 && t - focusSince > 0.45) playIndex(focus);
    if (focus === -1 && current !== -1 && t - lostSince > 2.5) pauseAll();
  }
  for (const p of paintings) {
    const target = p.idx === current ? 0.75 : 0.35;
    p.pool.material.opacity += (target - p.pool.material.opacity) * 0.08;
  }
  audio.volume = Math.min(1, Math.max(0, audio.volume + (targetVol - audio.volume) * 0.12));
  if (targetVol === 0 && audio.volume < 0.02 && !audio.paused) audio.pause();
  ember.intensity = 2 + Math.sin(t * 7) * 0.25 + Math.sin(t * 13) * 0.15;
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();
// Handy for checking the far end: open the page with #conservatory to start there.
if (location.hash === "#conservatory") { camera.position.set(0, EYE, CONS + 0.4); camera.lookAt(0, 2.0, -L); }
if (location.hash === "#statue") { camera.position.set(-1.4, EYE, -L + 4.4); camera.lookAt(0, 2.2, -L + 1.25); }

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
