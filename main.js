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
    const r = g.createRadialGradient(w / 2, h * 0.28, 10, w / 2, h * 0.45, w * 0.55);
    r.addColorStop(0, "rgba(255,220,160,0.95)");
    r.addColorStop(0.5, "rgba(255,200,130,0.35)");
    r.addColorStop(1, "rgba(255,190,120,0)");
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
}

function plaqueTex(a, n) {
  return canvasTex(768, 400, (g, w, h) => {
    g.fillStyle = "#f4ecd9"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#7a5a34"; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = "#9a7a48"; g.font = "600 22px 'Avenir Next', Avenir, Futura, sans-serif";
    g.fillText(`NO. ${String(n).padStart(2, "0")}`, 44, 64);
    g.fillStyle = "#2b2114";
    const fit = (text, font, max, y) => {
      let size = font.size; g.font = `${font.weight} ${size}px ${font.family}`;
      while (g.measureText(text).width > max && size > 18) { size -= 2; g.font = `${font.weight} ${size}px ${font.family}`; }
      g.fillText(text, 44, y);
    };
    fit(a.song, { weight: 600, size: 50, family: "Georgia, serif" }, w - 88, 138);
    g.fillStyle = "#4a3a24";
    fit(a.artist, { weight: 500, size: 40, family: "'Avenir Next', Avenir, sans-serif" }, w - 88, 200);
    g.fillStyle = "#6b5639";
    fit(`from the album ${a.album}`, { weight: "italic 400", size: 34, family: "Georgia, serif" }, w - 88, 252);
    g.fillStyle = "#9a7a48"; g.fillRect(44, 300, 70, 3);
    g.font = "500 21px 'Avenir Next', Avenir, sans-serif";
    g.fillText("Look at the record to listen", 44, 340);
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
plane(W, L, M.ceiling, 0, H, zMid, 0, Math.PI / 2);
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
for (let z = -1.2; z > -L; z -= 2.4) box(W, 0.12, 0.16, M.oak, 0, H - 0.06, z);
for (const s of [-1, 1]) box(0.14, 0.1, L, M.oak, s * (W / 2 - 0.9), H - 0.05, zMid);
for (let z = -2.4; z > -L + 1; z -= 4.8) {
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

// Conservatory end: a great art glass window and two planters
plane(W, H, M.plaster, 0, H / 2, -L, 0);
plane(6.4, 2.6, M.glassWide, 0, 1.75, -L + 0.02, 0);
box(6.7, 0.14, 0.12, M.oak, 0, 3.1, -L + 0.06); box(6.7, 0.14, 0.12, M.oak, 0, 0.4, -L + 0.06);
for (const x of [-3.28, -1.07, 1.07, 3.28]) box(0.12, 2.7, 0.12, M.oak, x, 1.75, -L + 0.06);
const daylight = new THREE.PointLight(0xfff4dc, 14, 18, 1.4); daylight.position.set(0, 2.2, -L + 2); scene.add(daylight);
for (const x of [-3.4, 3.4]) {
  box(0.9, 0.7, 0.9, M.brick(0.5, 0.6), x, 0.35, -L + 1.4);
  box(1.0, 0.08, 1.0, M.oak, x, 0.74, -L + 1.4);
  const leaf = new THREE.MeshStandardMaterial({ color: 0x4f6b2a, roughness: 0.9 });
  for (let k = 0; k < 7; k++) {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28 + rand() * 0.18, 0), leaf);
    s.position.set(x + (rand() - .5) * 0.6, 1.0 + rand() * 0.6, -L + 1.4 + (rand() - .5) * 0.6); scene.add(s);
  }
}

// Low Prairie benches down the middle (also used for collision)
const obstacles = [];
for (let i = 1; i < PER_SIDE; i += 4) {
  const z = bayZ(i) - BAY / 2;
  box(0.6, 0.08, 2.0, M.oakLight, 0, 0.45, z);
  box(0.5, 0.4, 0.12, M.oak, 0, 0.2, z - 0.85); box(0.5, 0.4, 0.12, M.oak, 0, 0.2, z + 0.85);
  box(0.06, 0.06, 1.7, M.oak, 0, 0.12, z);
  obstacles.push({ minX: -0.55, maxX: 0.55, minZ: z - 1.25, maxZ: z + 1.25 });
}

// ---------- Records on the wall ----------
const glow = glowTex();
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
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 8), M.brass);
  arm.rotation.x = Math.PI / 2.6; arm.position.set(0, 0.8, 0.11); g.add(arm);

  // plaque
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.333), new THREE.MeshBasicMaterial({ map: plaqueTex(a, idx + 1), color: 0xf2eadb }));
  plaque.position.set(1.22, -0.36, 0.026); g.add(plaque);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.69, 0.38, 0.03), M.oak); back.position.set(1.22, -0.36, 0.008); g.add(back);

  const center = new THREE.Vector3(); cover.getWorldPosition(center);
  const normal = new THREE.Vector3(-side, 0, 0);
  paintings.push({ a, idx, center, normal, coverMat, pool });
});

// Album art comes from Spotify's public oEmbed endpoint (CORS-enabled); upgrade the 300px thumb to 640px.
const loader = new THREE.TextureLoader();
loader.setCrossOrigin("anonymous");
let loaded = 0;
const loadingEl = document.getElementById("loading");
await Promise.all(paintings.map(async (p) => {
  try {
    const r = await fetch(`https://open.spotify.com/oembed?url=https://open.spotify.com/track/${p.a.track}`);
    const j = await r.json();
    const url = (j.thumbnail_url || "").replace("ab67616d00001e02", "ab67616d0000b273");
    const tex = await loader.loadAsync(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    p.coverMat.map = tex; p.coverMat.color.set(0xf2f2f2); p.coverMat.needsUpdate = true;
  } catch (e) { console.warn("Cover failed", p.a.album, e); }
  loadingEl.textContent = `Hanging the records… ${++loaded}/${paintings.length}`;
}));
loadingEl.textContent = "";
document.getElementById("enter").disabled = false;

// ---------- Spotify player ----------
const nowEl = document.getElementById("now");
const nowLabel = document.getElementById("nowLabel");
let controller = null, current = -1, pendingPlay = false;
const controllerReady = window.spotifyReady.then((IFrameAPI) => new Promise((resolve) => {
  IFrameAPI.createController(document.getElementById("player"),
    { uri: `spotify:track:${albums[0].track}`, width: "100%", height: 80 },
    (c) => {
      controller = c;
      c.addListener("ready", () => { if (pendingPlay) { pendingPlay = false; c.play(); } });
      resolve(c);
    });
}));

async function playIndex(i) {
  if (i === current) return;
  current = i;
  const c = await controllerReady;
  const a = albums[i];
  nowEl.style.display = "block";
  nowLabel.textContent = `No. ${String(i + 1).padStart(2, "0")} · ${a.album}`;
  pendingPlay = true;
  c.loadUri(`spotify:track:${a.track}`);
  setTimeout(() => { if (pendingPlay) { pendingPlay = false; c.play(); } }, 1200);
}
function pauseAll() {
  if (current === -1) return;
  current = -1;
  controller?.pause();
  nowLabel.textContent = "Paused · look at a record to listen";
}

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
  controllerReady.then(() => {}); // warm up the player under the user's click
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
  ember.intensity = 2 + Math.sin(t * 7) * 0.25 + Math.sin(t * 13) * 0.15;
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
