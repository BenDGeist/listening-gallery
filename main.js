import * as THREE from "three";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Sky } from "three/addons/objects/Sky.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect, VignetteEffect, NoiseEffect, BlendFunction, HueSaturationEffect } from "postprocessing";
import { N8AOPostPass } from "n8ao";
import { albums } from "./albums.js";
import { makePlant, plantTime } from "./plants.js";
import { sunPosition, buffaloDate, buffaloClock, sunTimes } from "./sun.js";
import { world, solid, makePlayer } from "./physics.js";
import { placeModel } from "./models.js";
import { buildFireplace } from "./fireplace.js";
import { RetroEffect, RETRO_LINES } from "./retro.js";

// ---------- Gallery dimensions (metres) ----------
const W = 9;            // hall width
const H = 3.7;          // low Prairie ceiling
const RAIL = 2.55;      // oak picture rail / band height
const BAY = 4.8;        // spacing between brick piers
const PER_SIDE = albums.length / 2;
const ENTRY = 6;        // open space by the fireplace
const HALF = PER_SIDE;       // bays before the statue court (PER_SIDE puts the court at the far end, like the Martin House)
const COURT = 7;             // the glass-roofed conservatory with the Winged Victory
const TAIL = HALF < PER_SIDE ? 1.6 : 0;   // a little hall beyond the last records when the court sits mid-gallery
const L = ENTRY + PER_SIDE * BAY + COURT + TAIL; // total hall length
const EYE = 1.65;
const CONS = -ENTRY - HALF * BAY;    // where the hall opens into the statue court
const CONS_END = CONS - COURT;       // where the second half of the gallery begins

// ---------- Renderer / scene ----------
const Q = new URLSearchParams(location.search);
// The clerestory is textured art glass, which scatters sunlight: no crisp sun patches indoors, just a soft glow from the
// windows (the area lights, brighter and warmer on the sunny side). ?directsun brings back clear-glass sun for comparison.
const DIRECT_THROUGH_GLASS = Q.has("directsun");
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", stencil: false });
const RETRO = !Q.has("hd");    // ?hd turns the retro pixel look off
const PHONE = matchMedia("(pointer: coarse)").matches || Q.has("phone");
// retro look on desktop; on phones the screen is small, so render sharper or covers and plaques turn to mush
const pixelRatio = () => (PHONE ? Math.min(devicePixelRatio, 2) : RETRO ? Math.min(1, RETRO_LINES / innerHeight) : Math.min(devicePixelRatio, 1.5));
renderer.setPixelRatio(pixelRatio());
if (RETRO && !PHONE) renderer.domElement.style.imageRendering = "pixelated";
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;          // tone mapping happens in the post-processing chain
renderer.shadowMap.enabled = !Q.has("noshadow");
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMappingExposure = 1.05;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const animators = [];   // per-frame motion: (time, dt) => void
scene.background = new THREE.Color(0x1b140c);
scene.fog = new THREE.Fog(0x2a1f12, 18, 70);

const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.05, 120);
// tall phone screens: widen the view so a record and its plaque both fit side by side
function fitFov() {
  const a = innerWidth / innerHeight, hHalf = Math.tan(THREE.MathUtils.degToRad(34)) * 1.25;   // ~80° across in portrait
  camera.fov = a >= 1 ? 68 : Math.min(98, THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(Math.tan(THREE.MathUtils.degToRad(34)), hHalf / a))));
  camera.updateProjectionMatrix();
}
fitFov();
camera.position.set(0, EYE, -2.6);
camera.lookAt(0, EYE, -20);

// Soft reflections for brass, water and glossy leaves
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.22; }

// Light rendering: ambient occlusion (n8ao), bloom on the brightest light, filmic tone mapping, vignette, SMAA (pmndrs/postprocessing)
const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
composer.addPass(new RenderPass(scene, camera));
const aoPass = new N8AOPostPass(scene, camera, innerWidth, innerHeight);
Object.assign(aoPass.configuration, { aoRadius: 0.9, distanceFalloff: 0.35, intensity: 1.8, halfRes: true, depthAwareUpsampling: true, gammaCorrection: false });
aoPass.setQualityMode("Medium");
if (!Q.has("noao")) composer.addPass(aoPass);
const bloom = new BloomEffect({ intensity: 0.85, luminanceThreshold: 0.82, luminanceSmoothing: 0.25, mipmapBlur: true, radius: 0.72 });
// A warm grade, then (by default) the retro pixel-and-dither finish
composer.addPass(new EffectPass(camera, bloom, new VignetteEffect({ offset: 0.3, darkness: 0.5 }), new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
  new HueSaturationEffect({ saturation: 0.12, hue: 0.0 }), ...(RETRO && !PHONE ? [new RetroEffect({ levels: 22 })] : [])));
if (!RETRO || PHONE) composer.addPass(new EffectPass(camera, new SMAAEffect()));   // smooth edges wherever the retro pixels are off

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
    // warm oatmeal card stock: an even tone with fine fibres and a faint printed border, like a real museum label
    g.fillStyle = "#dccaa4"; g.fillRect(0, 0, w, h);
    const tone = g.createLinearGradient(0, 0, w, h); tone.addColorStop(0, "rgba(255,246,222,.18)"); tone.addColorStop(1, "rgba(150,120,80,.10)");
    g.fillStyle = tone; g.fillRect(0, 0, w, h);
    const img = g.getImageData(0, 0, w, h), d = img.data;          // fine, even grain
    for (let i = 0; i < d.length; i += 4) { const n = (rand() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.8; }
    g.putImageData(img, 0, 0);
    for (let k = 0; k < 500; k++) {                                 // short fibres, barely there
      g.strokeStyle = rand() > 0.5 ? "rgba(120,92,56,.10)" : "rgba(255,248,230,.16)"; g.lineWidth = 0.7;
      const x = rand() * w, y = rand() * h, an = rand() * 6.28, l = 3 + rand() * 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke();
    }
    g.strokeStyle = "rgba(92,66,36,.55)"; g.lineWidth = 2; g.strokeRect(22, 22, w - 44, h - 44);
    const fit = (text, font, y, color) => {
      let size = font.size; g.fillStyle = color;
      const set = () => (g.font = `${font.style || ""} ${font.weight} ${size}px ${font.family}`);
      set();
      while (g.measureText(text).width > w - 96 && size > 18) { size -= 2; set(); }
      g.fillText(text, 48, y);
    };
    fit(String(n).padStart(2, "0"), { weight: 600, size: 22, family: "'Avenir Next', Avenir, sans-serif" }, 66, "#7a5a34");
    fit(a.artist, { weight: 700, size: 46, family: "'Avenir Next', Avenir, sans-serif" }, 136, "#2b2114");
    fit(a.song, { style: "italic", weight: 400, size: 44, family: "Georgia, serif" }, 202, "#2b2114");
    fit(a.album, { weight: 400, size: 32, family: "Georgia, serif" }, 262, "#5e4a30");
  });
}

// ---------- Materials ----------
const M = {
  plaster: new THREE.MeshStandardMaterial({ map: plasterTex(), roughness: 0.95 }),
  ceiling: new THREE.MeshStandardMaterial({ map: plasterTex("#e9dcbc"), roughness: 1 }),
  brick: (rx, ry) => new THREE.MeshStandardMaterial({ map: brickTex(rx, ry), roughness: 0.9 }),
  oak: new THREE.MeshStandardMaterial({ map: oakTex(2, 1), roughness: 0.6 }),
  oakLight: new THREE.MeshStandardMaterial({ map: oakTex(1, 1, true), roughness: 0.55 }),
  floor: new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.86, metalness: 0, envMapIntensity: 0.25 }),   // waxed but worn oak: soft sheen, no mirror
  glass: new THREE.MeshBasicMaterial({ map: (() => { const t = artGlassTex(); t.wrapS = THREE.RepeatWrapping; t.repeat.set(5, 1); return t; })(), color: 0xf6e6c2 }),
  glassWide: new THREE.MeshBasicMaterial({ map: artGlassTex(true), color: 0xffffff }),
  ceilGlass: new THREE.MeshBasicMaterial({ map: artGlassTex(), color: 0xffe2a8 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xb08a3e, metalness: 0.8, roughness: 0.35 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1a120a, roughness: 1 }),
};

const box = (w, h, d, mat, x, y, z, parent = scene) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); parent.add(m); m.userData.fixed = parent === scene; return m;
};
const plane = (w, h, mat, x, y, z, ry = 0, rx = 0) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0); scene.add(m); m.userData.fixed = true; return m;
};

// ---------- Shell ----------
const zMid = -L / 2;
plane(W, L, M.floor, 0, 0, zMid, 0, -Math.PI / 2);
const rugMat = new THREE.MeshStandardMaterial({ map: rugTex(), roughness: 1 });
plane(2.6, -CONS - 3.5, rugMat, 0, 0.005, (CONS + 0.8 - 2.7) / 2, 0, -Math.PI / 2);
if (TAIL) plane(2.6, CONS_END - (-L) - 3.4, rugMat, 0, 0.005, (CONS_END - 0.8 + (-L + 2.6)) / 2, 0, -Math.PI / 2);
plane(W, -CONS, M.ceiling, 0, H, CONS / 2, 0, Math.PI / 2);
if (TAIL) plane(W, CONS_END + L, M.ceiling, 0, H, (CONS_END - L) / 2, 0, Math.PI / 2);
const walls = [plane(L, H, M.plaster, -W / 2, H / 2, zMid, Math.PI / 2), plane(L, H, M.plaster, W / 2, H / 2, zMid, -Math.PI / 2)];
M.ceiling.shadowSide = THREE.DoubleSide;

// Continuous oak bands — the long horizontals that define Prairie interiors.
for (const s of [-1, 1]) {
  const x = s * (W / 2 - 0.02);
  box(0.05, 0.12, L, M.oak, x, RAIL, zMid);           // picture rail
  box(0.05, 0.18, L, M.oak, x, 0.09, zMid);           // baseboard
  box(0.05, 0.08, L, M.oak, x, H - 0.06, zMid);       // ceiling band
  box(0.04, 0.05, L, M.oak, x, 0.95, zMid);           // chair-height strip
}

// Ceiling beams and recessed art glass lights
for (const [z0, z1] of TAIL ? [[0, CONS], [CONS_END, -L]] : [[0, CONS]]) {
  for (let z = z0 - 1.2; z > z1; z -= 2.4) box(W, 0.12, 0.16, M.oak, 0, H - 0.06, z);
  for (const s of [-1, 1]) box(0.14, 0.1, z0 - z1, M.oak, s * (W / 2 - 0.9), H - 0.05, (z0 + z1) / 2);
  for (let z = z0 - 2.4; z > z1 + 0.6; z -= 4.8) {
    plane(0.9, 0.9, M.ceilGlass, 0, H - 0.005, z, 0, Math.PI / 2);
    box(1.0, 0.04, 0.06, M.oak, 0, H - 0.02, z - 0.48); box(1.0, 0.04, 0.06, M.oak, 0, H - 0.02, z + 0.48);
  }
}
box(W, 0.2, 0.22, M.oak, 0, H - 0.1, CONS); if (TAIL) box(W, 0.2, 0.22, M.oak, 0, H - 0.1, CONS_END);

// ---------- Lighting ----------
const hemi = new THREE.HemisphereLight(0xfff0d2, 0x4a3822, 1.0); scene.add(hemi);
// Ceiling fixtures: low by day (daylight does the work), full once the lamps come on after dusk
const ceilLights = [];
for (let z = -6; z > -L; z -= 16) {
  const p = new THREE.PointLight(0xffd8a0, 12, 20, 1.5);
  p.position.set(0, H - 0.4, z); scene.add(p); ceilLights.push(p);
}

// ---------- Bays: brick piers, clerestory glass, and the records ----------
const bayZ = (i) => -ENTRY - i * BAY - BAY / 2 - (i >= HALF ? COURT : 0);
const pierMat = M.brick(1, 6);
const glassWest = M.glass.clone(), glassEast = M.glass.clone();   // each side glows on its own when the sun is on it
for (const s of [-1, 1]) {
  for (let i = 0; i <= PER_SIDE + (TAIL ? 1 : 0); i++) {
    const z = i <= HALF ? -ENTRY - i * BAY : -ENTRY - (i - 1) * BAY - COURT;   // piers at every bay edge, both sides of the court
    box(0.36, H, 0.72, pierMat, s * (W / 2 - 0.18), H / 2, z);
    box(0.4, 0.14, 0.78, M.oak, s * (W / 2 - 0.2), RAIL, z); // oak cap ties pier into the band
  }
  for (let i = 0; i < PER_SIDE; i++) {
    const z = bayZ(i), x = s * (W / 2 - 0.03), gw = BAY - 1.3;
    plane(gw, 0.82, s < 0 ? glassWest : glassEast, x, (RAIL + H) / 2 + 0.02, z, -s * Math.PI / 2);
    box(0.04, 0.05, gw + 0.1, M.oak, x, RAIL + 0.13, z);
    box(0.04, 0.05, gw + 0.1, M.oak, x, H - 0.15, z);
    for (let k = -1; k <= 1; k += 2 / 3) box(0.04, 0.82, 0.04, M.oak, x, (RAIL + H) / 2 + 0.02, z + (k * gw) / 2);
  }
}

// Fireplace wall (entry)
plane(W, H, M.plaster, 0, H / 2, 0, Math.PI);
box(W, 0.12, 0.05, M.oak, 0, RAIL, -0.03);
buildFireplace({ scene, M, box, plane, solid, animators, placeModel, rand, RAIL });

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
for (const i of [1, 4, 7, 10]) {
  const z = bayZ(i) - BAY / 2;
  box(0.6, 0.08, 2.0, M.oakLight, 0, 0.45, z);
  box(0.5, 0.4, 0.12, M.oak, 0, 0.2, z - 0.85); box(0.5, 0.4, 0.12, M.oak, 0, 0.2, z + 0.85);
  box(0.06, 0.06, 1.7, M.oak, 0, 0.12, z);
  solid(0.6, 0.49, 2.0, 0, 0.245, z);            // the seat is solid all the way down, so you can hop up and walk along it
}

// ---------- Plants ----------
const PM = {
  concrete: new THREE.MeshStandardMaterial({ map: plasterTex("#9b978d"), roughness: 1 }),
  soil: new THREE.MeshStandardMaterial({ color: 0x2b1f14, roughness: 1 }),
  moss: new THREE.MeshStandardMaterial({ color: 0x3d4a22, roughness: 1 }),
};
function plant(kind, x, y, z, s = 1, yaw = rand() * Math.PI * 2) {
  const m = makePlant(kind, s, rand);
  m.position.set(x, y, z); m.rotation.y = yaw; scene.add(m); return m;
}
// Trailing vines hang along local +x, so aim them outward from the planter edge.
const trail = (x, y, z, ox, oz, s = 1) => plant("trail", x, y, z, s, Math.atan2(-oz, ox));

// A raised planter planted in layers: tall at the back, low at the front, vines spilling over the front edge.
function planter(x, z, w, d, h, { back = [], mid = [], front = [], face = [0, 1], trails = 2 }, s = 1) {
  box(w, h, d, PM.concrete, x, h / 2, z);
  box(w - 0.08, 0.03, d - 0.08, PM.moss, x, h - 0.01, z);
  const [fx, fz] = face, long = Math.abs(fx) > 0 ? d : w;       // planter runs along the axis perpendicular to `face`
  const along = (u) => (Math.abs(fx) > 0 ? [x, z + u] : [x + u, z]);
  const depth = Math.abs(fx) > 0 ? w : d;
  const rows = [[back, -0.28], [mid, 0.0], [front, 0.3]];
  for (const [list, off] of rows) {
    if (!list.length) continue;
    const n = Math.max(1, Math.round(long / (off < 0 ? 0.9 : 0.6)));
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n - 0.5 + (rand() - 0.5) * 0.12 / n;
      const [px, pz] = along(u * (long - 0.25));
      const o = off * depth;
      plant(list[k % list.length], px + fx * o, h, pz + fz * o, s * (0.85 + rand() * 0.3));
    }
  }
  for (let k = 0; k < trails; k++) {
    const u = (k + 0.5) / trails - 0.5;
    const [px, pz] = along(u * (long - 0.3));
    trail(px + fx * (depth / 2 - 0.05), h, pz + fz * (depth / 2 - 0.05), fx, fz, s);
  }
  solid(w, h, d, x, h / 2, z);
}

// Kentia palms in brick urns down the middle of the hall, between the benches
for (const i of [3, 9]) {
  const z = bayZ(i);
  box(0.75, 0.55, 0.75, M.brick(0.4, 0.4), 0, 0.275, z);
  box(0.85, 0.07, 0.85, M.oak, 0, 0.58, z);
  box(0.66, 0.02, 0.66, PM.moss, 0, 0.62, z);
  plant("kentia", 0, 0.62, z, 1.05);
  plant("fern", 0.12, 0.62, z + 0.1, 0.65);
  for (const [ox, oz] of [[1, 0], [-1, 0]]) trail(ox * 0.36, 0.6, z, ox, oz, 0.8);
  solid(0.85, 0.62, 0.85, 0, 0.31, z);
}
for (const s of [-1, 1]) {
  box(0.55, 0.5, 0.55, M.brick(0.3, 0.3), s * 3.75, 0.25, -4.9); solid(0.55, 0.5, 0.55, s * 3.75, 0.25, -4.9);
  box(0.47, 0.02, 0.47, PM.moss, s * 3.75, 0.51, -4.9);
  plant("snake", s * 3.75, 0.51, -4.9, 1.15);
  trail(s * 3.75 - s * 0.26, 0.5, -4.9, -s, 0, 0.7);
}

// ---------- Conservatory: glass roof, pergola, fountain and the headless Winged Victory ----------
const zA = CONS, zB = CONS_END, zC = (zA + zB) / 2;
// End wall of the gallery in Roman brick with grey concrete piers
{ const m = M.brick(3.2, 4.4); m.color = new THREE.Color(0xa87a58); plane(W, H, m, 0, H / 2, -L, 0); }
for (const x of [-2.9, 2.9]) box(0.55, H, 0.45, PM.concrete, x, H / 2, -L + 0.22);

// Glass hip roof with wooden mullions
const roofMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
const starMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
const roofTex = canvasTex(256, 256, (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, "#f4f1e4"); sky.addColorStop(1, "#dfe7e4");
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.strokeStyle = "#5a3a22"; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
}, [9, 7]);
roofMat.map = roofTex;
// the roof's west slope glows like the west windows and its east slope like the east windows, blending across the ridge
const roofSides = { west: { value: new THREE.Color(1, 1, 1) }, east: { value: new THREE.Color(1, 1, 1) } };
roofMat.onBeforeCompile = (sh) => {
  sh.uniforms.roofWest = roofSides.west; sh.uniforms.roofEast = roofSides.east;
  sh.vertexShader = sh.vertexShader.replace("void main() {", "varying float vRoofX;\nvoid main() {")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRoofX = (modelMatrix * vec4(position, 1.0)).x;");
  sh.fragmentShader = sh.fragmentShader.replace("void main() {", "uniform vec3 roofWest; uniform vec3 roofEast; varying float vRoofX;\nvoid main() {")
    .replace("#include <map_fragment>", `#include <map_fragment>\ndiffuseColor.rgb *= mix(roofWest, roofEast, smoothstep(${(-W / 2 * 0.9).toFixed(2)}, ${(W / 2 * 0.9).toFixed(2)}, vRoofX));`);
};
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
  scene.add(new THREE.Mesh(geo, roofMat));
  // stars show through the glass at night
  const stars = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 700; k++) { const b = rand(); g.fillStyle = `rgba(255,250,235,${0.25 + b * 0.75})`; g.fillRect(rand() * w, rand() * h, b > 0.92 ? 3 : 1.6, b > 0.92 ? 3 : 1.6); }
  });
  const starMesh = new THREE.Mesh(geo, starMat); starMat.map = stars; starMesh.position.y = -0.01; scene.add(starMesh);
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
const skyFill = { intensity: 0 };   // folded into the hemisphere light to keep the light count down

// Pergola: reddish posts and beams with clusters of hanging bulbs
const pergolaWood = new THREE.MeshStandardMaterial({ map: oakTex(1, 2), color: 0xc2725a, roughness: 0.7 });
const postZ = []; for (let z = zA - 0.4; z > zB + 0.8; z -= 1.55) postZ.push(z);
const beamY = 3.25;
for (const x of [-2.25, 2.25]) {
  for (const z of postZ) { box(0.2, beamY, 0.2, pergolaWood, x, beamY / 2, z); solid(0.2, beamY, 0.2, x, beamY / 2, z); }
  box(0.16, 0.26, zA - zB, pergolaWood, x, beamY + 0.13, zC);
}
const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd89a).multiplyScalar(6) });
const bulbGlow = new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd08a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.7 });
const wireMat = new THREE.MeshBasicMaterial({ color: 0x1d1610 });
postZ.forEach((z, k) => {
  box(5.0, 0.14, 0.12, pergolaWood, 0, beamY + 0.33, z);
  if (k % 2) return;
  for (const cx of [-1.2, 1.2]) {
    for (let b = 0; b < 4; b++) {
      const x = cx + (rand() - 0.5) * 0.35, zz = z + (rand() - 0.5) * 0.3, drop = 0.45 + rand() * 0.55;
      const pivot = new THREE.Group(); pivot.position.set(x, beamY + 0.27, zz); scene.add(pivot);
      box(0.006, drop, 0.006, wireMat, 0, -drop / 2, 0, pivot);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), bulbMat); bulb.position.y = -drop - 0.02; pivot.add(bulb);
      const sp = new THREE.Sprite(bulbGlow); sp.scale.set(0.35, 0.35, 1); sp.position.copy(bulb.position); pivot.add(sp);
      const ph = rand() * 6.28, sw = 0.02 + rand() * 0.03;
      animators.push((t) => { pivot.rotation.z = Math.sin(t * (2.2 / Math.sqrt(drop)) + ph) * sw; pivot.rotation.x = Math.cos(t * 1.7 + ph) * sw * 0.6; });
    }
  }
});
for (const z of [zA - 1.2, zB + 2.4]) { const p = new THREE.PointLight(0xffcf8f, 3.5, 7, 1.8); p.position.set(0, 2.6, z); scene.add(p); }

// Pool, plinth and statue in the middle of the conservatory
const zS = zC;
const stone = new THREE.MeshStandardMaterial({ map: plasterTex("#e9e3d6"), roughness: 0.9 });
const POOL = 2.7, RIM = 0.42;
box(POOL - 0.2, 0.06, POOL - 0.2, new THREE.MeshStandardMaterial({ color: 0x23302c, roughness: 1 }), 0, 0.03, zS);   // pool floor
for (const sd of [-1, 1]) {
  box(POOL, RIM, 0.14, stone, 0, RIM / 2, zS + sd * (POOL / 2 - 0.07));
  box(0.14, RIM, POOL - 0.28, stone, sd * (POOL / 2 - 0.07), RIM / 2, zS);
}
box(1.15, 1.3, 0.9, stone, 0, 0.65, zS);
box(1.3, 0.1, 1.05, stone, 0, 1.33, zS);
// rippling water surface: two scrolling layers of soft caustics
const rippleTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = "#2f5d66"; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 160; k++) {
    const x = rand() * w, y = rand() * h, r = 6 + rand() * 22;
    g.strokeStyle = `rgba(190,235,240,${0.06 + rand() * 0.12})`; g.lineWidth = 1 + rand() * 2;
    g.beginPath(); g.ellipse(x, y, r, r * 0.6, rand() * 3, 0, Math.PI * 2); g.stroke();
  }
}, [2, 2]);
const water = new THREE.MeshStandardMaterial({ map: rippleTex, roughness: 0.05, metalness: 0.35, transparent: true, opacity: 0.62 });
plane(POOL - 0.28, POOL - 0.28, water, 0, 0.33, zS, 0, -Math.PI / 2);
const water2 = new THREE.MeshBasicMaterial({ map: rippleTex.clone(), transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false });
water2.map.wrapS = water2.map.wrapT = THREE.RepeatWrapping; water2.map.repeat.set(3, 3);
plane(POOL - 0.28, POOL - 0.28, water2, 0, 0.332, zS, 0, -Math.PI / 2);
animators.push((t) => { rippleTex.offset.set(t * 0.012, t * 0.007); water2.map.offset.set(-t * 0.018, t * 0.011); });
for (const sd of [-1, 1]) { solid(POOL, RIM, 0.14, 0, RIM / 2, zS + sd * (POOL / 2 - 0.07)); solid(0.14, RIM, POOL - 0.28, sd * (POOL / 2 - 0.07), RIM / 2, zS); }
solid(POOL, 0.06, POOL, 0, 0.03, zS);
solid(1.3, 1.38, 1.05, 0, 0.69, zS);

// lily pads drifting slowly on the water (Kenney, CC0)
for (let k = 0; k < 7; k++) {
  const pad = new THREE.Group(); scene.add(pad);
  placeModel(`kenney/${k % 3 ? "lily_small" : "lily_large"}`, { height: 0.02 }).then((m) => { m.scale.multiplyScalar(k % 3 ? 0.9 : 0.75); pad.add(m); });
  const a0 = rand() * 6.28, r = 0.78 + rand() * 0.38, sp = (rand() - 0.5) * 0.05;
  animators.push((t) => { const a = a0 + t * sp; pad.position.set(Math.cos(a) * r, 0.325 + Math.sin(t * 1.1 + k) * 0.004, zS + Math.sin(a) * r * 0.95); pad.rotation.y = a * 2 + k; });
}

// four jets arcing from the pool corners toward the plinth
{
  const N = 90, jets = [];
  const geo = new THREE.BufferGeometry(); const pos = new Float32Array(N * 4 * 3);
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const dropTex = canvasTex(32, 32, (g, w) => { const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, "rgba(235,250,255,1)"); r.addColorStop(1, "rgba(235,250,255,0)"); g.fillStyle = r; g.fillRect(0, 0, w, w); });
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ map: dropTex, size: 0.05, transparent: true, depthWrite: false, opacity: 0.85, color: 0xdff3f6 })));
  for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) jets.push(new THREE.Vector3(cx * (POOL / 2 - 0.12), RIM, zS + cz * (POOL / 2 - 0.12)));
  const ripples = [];
  for (let k = 0; k < 8; k++) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.1, 32), new THREE.MeshBasicMaterial({ color: 0xcfeef2, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; scene.add(m); ripples.push(m);
  }
  animators.push((t) => {
    jets.forEach((j, ji) => {
      const to = new THREE.Vector3(0, 0, zS).sub(j).setY(0).multiplyScalar(0.55);
      for (let i = 0; i < N; i++) {
        const u = ((i / N) + t * 0.55) % 1;
        const o = (ji * N + i) * 3;
        pos[o] = j.x + to.x * u + Math.sin(i * 12.9) * 0.008;
        pos[o + 1] = j.y + 0.05 + 0.75 * u * (1 - u) * 1.6 - 0.12 * u;
        pos[o + 2] = j.z + to.z * u + Math.cos(i * 7.3) * 0.008;
      }
      for (let r = 0; r < 2; r++) {
        const m = ripples[ji * 2 + r], age = (t * 0.6 + r * 0.5 + ji * 0.13) % 1;
        m.position.set(j.x + to.x, 0.335, j.z + to.z); m.scale.setScalar(0.5 + age * 3.2); m.material.opacity = 0.45 * (1 - age);
      }
    });
    geo.attributes.position.needsUpdate = true;
  });
}

// koi circling the plinth
{
  const koiMat = [0xe8742c, 0xf2efe6, 0xd9452b].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 }));
  const spot = new THREE.MeshStandardMaterial({ color: 0xf6f1e8, roughness: 0.45 });
  for (let k = 0; k < 4; k++) {
    const fish = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), koiMat[k % 3]); body.scale.set(0.13, 0.035, 0.05); fish.add(body);
    const patch = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), spot); patch.scale.set(0.05, 0.03, 0.04); patch.position.set(0.04, 0.012, 0); fish.add(patch);
    const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.07), new THREE.MeshStandardMaterial({ color: 0xf0a060, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
    tail.position.x = -0.16; tail.rotation.x = Math.PI / 2; fish.add(tail);
    scene.add(fish);
    const speed = 0.28 + k * 0.05, phase = k * 1.7, rx = 0.86 + (k % 2) * 0.12, rz = 0.82 - (k % 2) * 0.1, dirn = k % 3 === 0 ? -1 : 1;
    animators.push((t) => {
      const a = dirn * t * speed + phase + Math.sin(t * 0.3 + k) * 0.3;
      fish.position.set(Math.cos(a) * rx, 0.2 + Math.sin(t + k) * 0.02, zS + Math.sin(a) * rz);
      fish.rotation.y = -Math.atan2(Math.cos(a) * rz * dirn, -Math.sin(a) * rx * dirn);
      tail.rotation.y = Math.sin(t * 9 + k) * 0.5;
    });
  }
}

const marble = new THREE.MeshStandardMaterial({ color: 0xd9d3c6, roughness: 0.88 });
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
const statueLight = new THREE.SpotLight(0xfff1d8, 5, 9, 0.45, 0.7, 1.2);
statueLight.position.set(0, 3.4, zS + 3.2); statueLight.target = nike; scene.add(statueLight);

// Raised concrete planters packed with tropical plants
for (const sd of [-1, 1]) {
  planter(sd * (W / 2 - 0.65), zC + 0.45, 1.1, 4.9, 0.6, {
    back: ["bigleaf", "kentia", "bigleaf", "snake"], mid: ["lily", "snake", "hosta"], front: ["fern", "hosta", "fern", "lily"], face: [-sd, 0], trails: 3 });
  planter(sd * (W / 2 - 0.65), zB + 0.55, 1.1, 0.95, 0.5, { back: ["orchid"], mid: ["orchid", "lily"], front: ["fern"], face: [0, 1], trails: 1 }, 0.9);
  for (const z of [zA - 0.35]) { plant("fern", sd * 3.95, 0, z, 0.85); plant("lily", sd * 3.7, 0, z - 0.55, 0.9); }
}
planter(0, zB + 0.5, 5.0, 0.85, 0.6, { back: ["bigleaf", "kentia", "bigleaf"], mid: ["snake", "lily", "snake"], front: ["fern", "hosta", "fern"], face: [0, 1], trails: 4 }, 1.05);

const lampGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe7b8).multiplyScalar(1.6), side: THREE.DoubleSide });
// ---------- Sunlight: follows the real sun over Buffalo, NY ----------
// The hall runs north (toward the conservatory, -z) with east at +x. Add ?hour=7.5 to the URL to preview another time of day.
const hourParam = new URLSearchParams(location.search).get("hour");
// Direct sun: a real directional light along the true sun direction. Its shadow box follows the visitor, and the side walls
// cast shadows everywhere except through the clerestory openings, so sunlight only enters where the windows are.
const sunLight = new THREE.DirectionalLight(0xfff0d6, 0);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(DIRECT_THROUGH_GLASS ? 4096 : 2048, DIRECT_THROUGH_GLASS ? 4096 : 2048);
sunLight.shadow.bias = -0.0004; sunLight.shadow.normalBias = 0.03;
// direct sun only lands under the conservatory's clear roof, so its shadow map only needs to cover that room
const SHADOW_R = DIRECT_THROUGH_GLASS ? L / 2 + 4 : Math.max(W, COURT) / 2 + 3;
Object.assign(sunLight.shadow.camera, { left: -SHADOW_R, right: SHADOW_R, top: SHADOW_R, bottom: -SHADOW_R, near: 1, far: 2 * SHADOW_R + 80 });
sunLight.shadow.camera.updateProjectionMatrix();
scene.add(sunLight); scene.add(sunLight.target);
// Bounce light: sun landing on the floor or a wall lights up what's around it, warm and soft
const bounces = [];   // (bounce lights removed: they were always off but still cost every pixel)
let bounceK = 0;
const SUN_K = Q.has("sun") ? parseFloat(Q.get("sun")) : 3.2;
function followSun() {
  const fz = DIRECT_THROUGH_GLASS ? zMid : zC;
  sunLight.target.position.set(0, 1, fz); sunLight.target.updateMatrixWorld();
  sunLight.position.copy(sunLight.target.position).addScaledVector(sunDir, SHADOW_R + 40);
}
// Sunlight colour and strength from the atmosphere: light that crosses more air (low sun) loses more blue.
// Air mass by Kasten & Young (1989); optical depths are sea-level Rayleigh scattering plus a light aerosol haze.
function sunThroughAir(altDeg) {
  if (altDeg <= -1) return { color: new THREE.Color(0xff8a40), power: 0 };
  const am = 1 / (Math.sin(Math.max(altDeg, 0) * Math.PI / 180) + 0.50572 * Math.pow(Math.max(altDeg, 0) + 6.07995, -1.6364));
  const tau = [0.044 + 0.09, 0.097 + 0.1, 0.24 + 0.11];   // red, green, blue
  const t = tau.map((k) => Math.exp(-am * k)), mx = Math.max(...t);
  return { color: new THREE.Color(t[0] / mx, t[1] / mx, t[2] / mx), power: t[1] / Math.exp(-0.197) };   // 1 = sun overhead
}
// Sky colour from the Preetham daylight model (three.js Sky): we render a tiny view of the sky toward each window row
// and toward the zenith, read the average colour back, and use it to tint each side's daylight.
const skySky = new Sky(); skySky.scale.setScalar(1000);
Object.assign(skySky.material.uniforms, {});
skySky.material.uniforms.turbidity.value = 4; skySky.material.uniforms.rayleigh.value = 1.6;
skySky.material.uniforms.mieCoefficient.value = 0.005; skySky.material.uniforms.mieDirectionalG.value = 0.8;
const skyScene = new THREE.Scene(); skyScene.add(skySky);
const skyCam = new THREE.PerspectiveCamera(80, 1, 1, 2000);
const skyRT = new THREE.WebGLRenderTarget(8, 8, { type: THREE.FloatType });
const skyBuf = new Float32Array(8 * 8 * 4);
function sampleSky(dir) {
  skyCam.position.set(0, 0, 0); skyCam.up.set(0, dir.y > 0.9 ? 0 : 1, dir.y > 0.9 ? 1 : 0); skyCam.lookAt(dir);
  const prevTM = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(skyRT); renderer.render(skyScene, skyCam); renderer.setRenderTarget(null);
  renderer.toneMapping = prevTM;
  renderer.readRenderTargetPixels(skyRT, 0, 0, 8, 8, skyBuf);
  const c = [0, 0, 0]; for (let i = 0; i < 64; i++) for (let k = 0; k < 3; k++) c[k] += skyBuf[i * 4 + k] / 64;
  const lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], mx = Math.max(...c, 1e-6);
  return { color: new THREE.Color(c[0] / mx, c[1] / mx, c[2] / mx), lum };
}
let skyRef = 0;   // brightness of a clear midday sky toward the horizon, so other times read as a fraction of it
function skyAt(sun) {
  skySky.material.uniforms.sunPosition.value.copy(sun);
  return { east: sampleSky(new THREE.Vector3(1, 0.35, 0)), west: sampleSky(new THREE.Vector3(-1, 0.35, 0)), up: sampleSky(new THREE.Vector3(0, 1, 0)) };
}
{ const s = skyAt(new THREE.Vector3(0, 0.85, 0.5).normalize()); skyRef = (s.east.lum + s.west.lum) / 2 || 1; }
const sunDir = new THREE.Vector3();
let sunUp = 0, dayAmt = 0, lampsOn = 1;

const skyStops = [[-18, 0x0b1328], [-8, 0x232c4f], [-3, 0x6a5a7a], [0, 0xe5976a], [5, 0xf3c793], [15, 0xeee6d2], [30, 0xe4ecef]];
function skyColor(altDeg) {
  if (altDeg <= skyStops[0][0]) return new THREE.Color(skyStops[0][1]);
  for (let i = 1; i < skyStops.length; i++) {
    if (altDeg <= skyStops[i][0]) {
      const [a0, c0] = skyStops[i - 1], [a1, c1] = skyStops[i];
      return new THREE.Color(c0).lerp(new THREE.Color(c1), (altDeg - a0) / (a1 - a0));
    }
  }
  return new THREE.Color(skyStops[skyStops.length - 1][1]);
}
const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Sun through each clerestory window: the window's four corners are traced along the sunlight onto the floor or the
// opposite wall, giving a coloured art-glass patch, and a faint beam of dusty light joins the window to its patch.
// Each window's glow lands on the wall or floor where the sun angle points it, as a big soft blur (the art glass scatters it),
// as bright as that window is glowing.
// The patch is the window itself, projected: the art glass motifs tint the light, the lead and oak mullions leave soft
// shadow bars, and the whole image is blurred a little because textured glass scatters.
const windowLightTex = canvasTex(960, 256, (g, w, h) => {
  const tile = artGlassTex().image, sharp = document.createElement("canvas"); sharp.width = w; sharp.height = h;
  const s = sharp.getContext("2d");
  for (let i = 0; i < 5; i++) s.drawImage(tile, (w / 5) * i, 0, w / 5, h);
  s.globalCompositeOperation = "screen"; s.fillStyle = "rgba(255,250,235,0.35)"; s.fillRect(0, 0, w, h);   // light passes the pale glass
  s.globalCompositeOperation = "source-over"; s.fillStyle = "#1a1208";
  for (const k of [0, 1 / 3, 2 / 3, 1]) s.fillRect(k * w - 7, 0, 14, h);                                   // oak mullions
  s.fillRect(0, 0, w, 8); s.fillRect(0, h - 8, w, 8);
  g.filter = "blur(5px)"; g.drawImage(sharp, 0, 0); g.filter = "none";
});
const patchMat = new THREE.MeshBasicMaterial({ map: windowLightTex,
  alphaMap: canvasTex(128, 128, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const e = (v) => { const d = Math.max(0, Math.abs(v - 0.5) - 0.36) / 0.14; return Math.exp(-3 * d * d); };   // soft rim around the window shape
      const v = Math.round(255 * e(x / (w - 1)) * e(y / (h - 1))); img.data.set([v, v, v, 255], (y * w + x) * 4);
    }
    g.putImageData(img, 0, 0);
  }),
  color: 0xffe2b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const beamMat = new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color(0xfff0d6) }, opacity: { value: 0 } },
  vertexShader: `attribute vec4 color; varying float vA; varying vec3 vN; varying vec3 vV;
    void main() { vA = color.a; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 color; uniform float opacity; varying float vA; varying vec3 vN; varying vec3 vV;
    void main() {
      float face = abs(dot(normalize(vN), normalize(-vV)));          // edge-on sides fade out, so the shaft has soft edges
      float a = opacity * vA * vA * pow(face, 1.6) * smoothstep(0.6, 3.5, -vV.z);
      gl_FragColor = vec4(color * a, 1.0);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
});
const winY = (RAIL + H) / 2 + 0.02, winW = BAY - 1.3, winH = 0.82;
const moteMat = new THREE.PointsMaterial({ size: 0.018, color: 0xfff1d0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
const patches = [];
// Soft daylight from each clerestory row: one long area light per side, so both walls and the floor get a gentle,
// evenly fading wash of sky light (three.js RectAreaLight, LTC-shaded). The sunny side gets extra warm sun on top.
RectAreaLightUniformsLib.init();
const galZ0 = -ENTRY, galZ1 = -ENTRY - PER_SIDE * BAY - COURT, galLen = galZ0 - galZ1;
const windowLights = {};
for (const sd of [-1, 1]) {
  const a = new THREE.RectAreaLight(0xfff0d8, 0, galLen, winH * 1.6);
  a.position.set(sd * (W / 2 - 0.06), winY, (galZ0 + galZ1) / 2);
  a.lookAt(0, winY - 1.2, (galZ0 + galZ1) / 2);   // tipped slightly down, like light falling through a high window
  scene.add(a); windowLights[sd] = a;
}
for (const sd of [-1, 1]) for (let i = 0; i < PER_SIDE; i++) {
  const pg = new THREE.BufferGeometry();
  pg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12), 3));
  pg.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  pg.setIndex([0, 1, 2, 0, 2, 3]);
  const patch = new THREE.Mesh(pg, patchMat); patch.frustumCulled = false; scene.add(patch);
  // beam: 4 side quads from the window rectangle (alpha 1) to the patch (alpha 0)
  const bg = new THREE.BufferGeometry();
  bg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(8 * 3), 3));
  const col = new Float32Array(8 * 4); for (let k = 0; k < 8; k++) col.set(k < 4 ? [1, 0.92, 0.78, 1] : [1, 0.92, 0.78, 0.15], k * 4);
  bg.setAttribute("color", new THREE.BufferAttribute(col, 4));
  bg.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
  const beam = new THREE.Mesh(bg, beamMat); beam.frustumCulled = false; scene.add(beam);
  // dust drifting in the beam
  const MOTES = 40, mg = new THREE.BufferGeometry();
  mg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
  const motes = new THREE.Points(mg, moteMat); motes.frustumCulled = false; scene.add(motes);
  const seeds = Array.from({ length: MOTES }, () => [rand(), rand(), rand(), rand() * 6.28]);
  patches.push({ sd, z: bayZ(i), patch, beam, motes, seeds, corners: [], hits: [] });
}
const corner = new THREE.Vector3(), hit = new THREE.Vector3(), pc0 = new THREE.Vector3();
function traceWindow(p) {
  const pos = p.patch.geometry.attributes.position, bpos = p.beam.geometry.attributes.position;
  const wx = p.sd * (W / 2 - 0.03), far = -p.sd * (W / 2 - 0.035);
  // which surface does the window's centre light up?
  const tFloorC = (winY - 0.012) / sunDir.y, tWallC = (wx - far) / sunDir.x;
  const onFloor = tFloorC < tWallC;
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  cs.forEach(([u, v], k) => {
    corner.set(wx, winY + v * winH / 2, p.z + u * winW / 2);
    const t = onFloor ? (corner.y - 0.012) / sunDir.y : (wx - far) / sunDir.x;
    hit.copy(corner).addScaledVector(sunDir, -t);
    if (!onFloor) hit.y = Math.max(0.02, hit.y);
    p.corners[k] = corner.clone(); p.hits[k] = hit.clone();
    bpos.setXYZ(k, corner.x, corner.y, corner.z);
  });
  // the far end of the shaft spreads a little wider than the patch, as scattered light does
  pc0.set(0, 0, 0); p.hits.forEach((h) => pc0.add(h)); pc0.multiplyScalar(0.25);
  p.hits.forEach((h, k) => { const w = h.clone().sub(pc0).multiplyScalar(1.25).add(pc0); bpos.setXYZ(k + 4, w.x, w.y, w.z); });
  p.hits.forEach((h, k) => { const w = h.clone().sub(pc0).multiplyScalar(1.1).add(pc0); if (w.y < 0.012) w.y = 0.012; pos.setXYZ(k, w.x, w.y, w.z); });
  pos.needsUpdate = bpos.needsUpdate = true; p.beam.geometry.computeVertexNormals();
}
// Soft shafts of light under the glass roof
const shaftTex = canvasTex(64, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "rgba(255,236,200,0.9)"); gr.addColorStop(1, "rgba(255,236,200,0)");
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const sideFade = g.createLinearGradient(0, 0, w, 0); sideFade.addColorStop(0, "rgba(0,0,0,1)"); sideFade.addColorStop(0.5, "rgba(0,0,0,0)"); sideFade.addColorStop(1, "rgba(0,0,0,1)");
  g.globalCompositeOperation = "destination-out"; g.fillStyle = sideFade; g.fillRect(0, 0, w, h);
});
const shaftMat = new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const shafts = [];
for (const [x, z] of [[-2.6, zA - 1.4], [1.4, zA - 2.2], [-0.6, zC + 0.4], [2.7, zC - 1.2], [-2.0, zB + 1.8], [0.9, zB + 1.3]]) {
  const sh = new THREE.Group();
  for (const r of [0, Math.PI / 2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1), shaftMat); m.rotation.y = r; m.position.y = -0.5; sh.add(m); }
  sh.userData.top = new THREE.Vector3(x, H + 0.5, z); scene.add(sh); shafts.push(sh);
}

const WL_SKY = 1.3, WL_SUN = 3.2, PATCH_K = Q.has("pk") ? parseFloat(Q.get("pk")) : 0.55;   // the sun itself now comes in as real light; WL_SUN is just its glow off the glass
const glassDay = new THREE.Color(0xf6e6c2), glassNight = new THREE.Color(0x2c2d3c);
function applySun() {
  const date = buffaloDate(hourParam == null ? null : parseFloat(hourParam));
  const { altitude, azimuth } = sunPosition(date);
  const altDeg = altitude * 180 / Math.PI;
  sunDir.set(-Math.sin(azimuth) * Math.cos(altitude), Math.sin(altitude), Math.cos(azimuth) * Math.cos(altitude)).normalize();
  dayAmt = smooth(-8, 10, altDeg);                     // overall daylight, including twilight
  sunUp = smooth(0, 6, altDeg);                        // direct sun
  const sky = skyColor(altDeg);
  const air = sunThroughAir(altDeg), sunColor = air.color;
  // picture lamps: on from 30 minutes after sunset until 30 minutes before sunrise (10-minute fade either side)
  const { sunrise, sunset } = sunTimes(date), now = date.valueOf(), min = 60000;
  lampsOn = sunrise == null || sunset == null ? (altDeg < -4 ? 1 : 0)
    : Math.max(smooth(sunset + 25 * min, sunset + 35 * min, now), 1 - smooth(sunrise - 35 * min, sunrise - 25 * min, now));
  const ps = skyAt(sunDir);   // Preetham sky toward each side and overhead
  const skyLevel = (s) => THREE.MathUtils.clamp(s.lum / skyRef, 0, 1.6);
  // golden hour (sun below ~15°) and civil twilight after it sets: the light inside takes on the sky's sunset colours
  const golden = smooth(15, 2, altDeg) * smooth(-2, 0.5, altDeg);
  const dusk = smooth(1, -2, altDeg) * smooth(-10, -4, altDeg);   // pink → purple glow after sunset
  const duskCol = skyColor(Math.min(altDeg, 0)).clone().lerp(new THREE.Color(0xff8fa0), 0.35 * smooth(-5, 0, altDeg));

  // the conservatory's glass roof shows the real sky: Preetham daylight overhead, golden near sunset, pink and purple after
  roofMat.color.copy(sky).lerp(ps.up.color.clone().multiplyScalar(0.92 + 0.25 * Math.min(1, skyLevel(ps.up))), dayAmt * (1 - golden) * (1 - dusk))
    .lerp(sunColor.clone().lerp(new THREE.Color(0xffd6a0), 0.35).multiplyScalar(1.15), 0.75 * golden)
    .lerp(duskCol.clone().multiplyScalar(1.1), 0.85 * dusk);
  starMat.opacity = 1 - smooth(-14, -4, altDeg);
  hemi.intensity = 0.45 + 0.5 * dayAmt + 0.2 * lampsOn;
  hemi.color.set(0xfff0d2).lerp(ps.up.color, 0.3 * dayAmt).lerp(sunColor, 0.45 * golden).lerp(duskCol, 0.5 * dusk);
  daylight.color.copy(sky).lerp(sunColor, sunUp); daylight.intensity = 2.5 + 13.5 * dayAmt;
  skyFill.intensity = 1 + 4 * dayAmt;
  sunLight.color.copy(sunColor); sunLight.intensity = SUN_K * air.power * sunUp;
  sunLight.visible = sunUp > 0; followSun(); renderer.shadowMap.needsUpdate = true;
  bounceK = SUN_K * air.power * sunUp; for (const b of bounces) b.color.copy(sunColor).lerp(new THREE.Color(0xffd8a8), 0.4);
  scene.background.copy(sky).multiplyScalar(0.25);

  // windows: the sunny side's art glass glows; each window throws a patch and a beam
  const east = THREE.MathUtils.clamp(sunDir.x * 3, -1, 1) * sunUp;
  const baseGlass = glassNight.clone().lerp(glassDay.clone().multiply(new THREE.Color(1, 1, 1).lerp(sky, 0.35)), dayAmt);
  const skyGlow = 1 + 0.9 * dayAmt;   // open sky lights the shady side's glass too
  // backlit by the sun, bright enough to bloom, and tinted by it (gold at noon, orange near sunset)
  const sunWest = sunDir.x < 0 ? 1 : 0;
  glassEast.color.copy(baseGlass).lerp(sunColor, Math.min(1, 1.6 * Math.max(0, east) + golden * (1 - sunWest))).lerp(duskCol, 0.8 * dusk).multiplyScalar(skyGlow + 2.2 * Math.max(0, east) + 1.2 * dusk);
  glassWest.color.copy(baseGlass).lerp(sunColor, Math.min(1, 1.6 * Math.max(0, -east) + golden * sunWest)).lerp(duskCol, 0.8 * dusk).multiplyScalar(skyGlow + 2.2 * Math.max(0, -east) + 1.2 * dusk);
  // roof slopes: the sky colour, pulled toward the colour of the windows on that side (and fully the sky at night)
  const glassBright = (c) => c.clone().multiplyScalar(1.1 / Math.max(1.1, c.r, c.g, c.b));
  const roofBase = roofMat.color.clone(); roofMat.color.set(1, 1, 1);
  roofSides.west.value.copy(roofBase).lerp(glassBright(glassWest.color), 0.75 * dayAmt);
  roofSides.east.value.copy(roofBase).lerp(glassBright(glassEast.color), 0.75 * dayAmt);
  // electric light: fixtures sit low while there's daylight, so the room dims at dusk until the lights come up
  for (const c of ceilLights) c.intensity = 4 + 8 * lampsOn;
  M.ceilGlass.color.set(0xffe2a8).multiplyScalar(0.8 + 0.7 * lampsOn);
  for (const sd of [-1, 1]) {
    const s = sd > 0 ? ps.east : ps.west, sunny = Math.max(0, sd * east), wl = windowLights[sd];
    wl.color.copy(s.color).lerp(new THREE.Color(0xffffff), 0.35);   // skylight seen through that row of windows
    wl.color.lerp(sunColor, Math.min(1, 0.6 * sunny + golden * (sd * sunDir.x > 0 ? 1 : 0.45)));   // sun scattered by the glass tints that row warm
    wl.color.lerp(duskCol, 0.85 * dusk);
    wl.intensity = (WL_SKY * Math.max(skyLevel(s), 0.15 * dayAmt) + WL_SUN * Math.max(sunny, 0.6 * golden * (sd * sunDir.x > 0 ? 1 : 0)) * Math.max(air.power, 0.25) + 1.6 * dusk) * (Q.has("wl") ? parseFloat(Q.get("wl")) : 1);
  }
  patchMat.color.copy(sunColor).lerp(new THREE.Color(0xfff2dc), 0.3); patchMat.opacity = PATCH_K * air.power * Math.min(1, Math.abs(east) * 1.5);   // as bright as the sunny windows
  // a beam's light spreads over its whole length, so long, low-sun beams are much fainter than short, steep ones
  const beamLen = Math.min((winY - 0.3) / Math.max(sunDir.y, 0.01), W / Math.max(Math.abs(sunDir.x), 0.01));
  beamMat.uniforms.color.value.copy(sunColor); beamMat.uniforms.opacity.value = 0.32 * sunUp * THREE.MathUtils.clamp(2.5 / beamLen, 0.15, 1);
  moteMat.opacity = 0.8 * sunUp * THREE.MathUtils.clamp(4 / beamLen, 0.25, 1);
  for (const p of patches) {
    const lit = sunUp > 0 && sunDir.x * p.sd > 0.05 && sunDir.y > 0.02;
    p.patch.visible = lit; p.beam.visible = p.motes.visible = lit && DIRECT_THROUGH_GLASS;
    if (lit) traceWindow(p);
  }
  shaftMat.color.copy(sunColor);
  const len = (H + 0.5) / Math.max(sunDir.y, 0.2);
  for (const sh of shafts) {
    sh.position.copy(sh.userData.top);
    sh.lookAt(sh.position.clone().add(sunDir));        // local -z now points down the beam
    sh.rotateX(Math.PI / 2);                           // turn the planes' height axis onto the beam
    sh.scale.set(1, Math.min(len, 9), 1);
  }
  lampGlowMat.color.set(0x8a7a5e).lerp(new THREE.Color(0xffe7b8).multiplyScalar(1.6), lampsOn);   // unlit bulb by day
  if (Q.has("debugsun")) document.body.dataset.sun = JSON.stringify({ sunDir: sunDir.toArray().map((v) => +v.toFixed(2)), sunUp, lit: patches.filter((p) => p.patch.visible).length,
    first: patches.find((p) => p.patch.visible)?.patch.geometry.attributes.position.array.slice(0, 6) });
  const intro = document.getElementById("buffaloTime");
  if (intro) intro.textContent = `Lit by the sky over Buffalo, where it's ${buffaloClock(date)}.`;
}
applySun();
setInterval(applySun, 60000);
// put the two bounce lights at the sunlit patches nearest the visitor, nudged off the surface into the room
const pc = new THREE.Vector3();
animators.push(() => {
  const lit = patches.filter((p) => p.patch.visible && p.hits.length === 4).map((p) => {
    pc.set(0, 0, 0); p.hits.forEach((h) => pc.add(h)); pc.multiplyScalar(0.25);
    return { c: pc.clone(), d: pc.distanceToSquared(camera.position) };
  }).sort((a, b) => a.d - b.d);
  bounces.forEach((b, k) => {
    const s = lit[k];
    if (!s) { b.intensity = 0; return; }
    b.position.copy(s.c); if (s.c.y < 0.2) b.position.y = 0.45; else b.position.x *= 0.8;
    b.intensity = 0;   // (point bounces made hot spots on the floor; the window glow fills the room instead)
  });
});
// float the dust motes slowly through each lit beam
const mA = new THREE.Vector3(), mB = new THREE.Vector3();
animators.push((t) => {
  for (const p of patches) {
    if (!p.motes.visible || p.corners.length < 4) continue;
    const arr = p.motes.geometry.attributes.position.array;
    p.seeds.forEach(([u, v, w, ph], k) => {
      const tt = (w + t * 0.012 * (0.6 + u)) % 1;                       // drift down the beam
      mA.copy(p.corners[0]).lerp(p.corners[1], u).lerp(mB.copy(p.corners[3]).lerp(p.corners[2], u), v);
      mB.copy(p.hits[0]).lerp(p.hits[1], u).lerp(new THREE.Vector3().copy(p.hits[3]).lerp(p.hits[2], u), v);
      mA.lerp(mB, tt * 0.85);
      arr[k * 3] = mA.x + Math.sin(t * 0.5 + ph) * 0.04; arr[k * 3 + 1] = mA.y + Math.sin(t * 0.7 + ph * 2) * 0.03; arr[k * 3 + 2] = mA.z;
    });
    p.motes.geometry.attributes.position.needsUpdate = true;
  }
});
animators.push((t) => { shaftMat.opacity = sunUp * (0.07 + 0.025 * Math.sin(t * 0.4) + 0.015 * Math.sin(t * 1.3)); });

// ---------- Records on the wall ----------
const glow = glowTex();
// Black vinyl with fine grooves and a soft sheen
const vinylTex = canvasTex(512, 512, (g, w) => {
  const c = w / 2;
  g.fillStyle = "#111012"; g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.fill();
  // grooves whose sheen varies around the disc (two soft bright sweeps plus a few uneven streaks), so the spin reads at a glance
  const streaks = Array.from({ length: 5 }, () => [rand() * Math.PI * 2, 0.08 + rand() * 0.15, 0.3 + rand() * 0.5]);
  for (let r = 70; r < c - 4; r += 2) {
    const base = 0.02 + rand() * 0.03;
    for (let k = 0; k < 96; k++) {
      const a0 = (k / 96) * Math.PI * 2, a1 = ((k + 1.05) / 96) * Math.PI * 2;
      let sheen = Math.pow(Math.max(0, Math.cos(2 * a0 + 0.4)), 6) * 0.22;
      for (const [sa, w, amt] of streaks) { const d = Math.atan2(Math.sin(a0 - sa), Math.cos(a0 - sa)); sheen += Math.exp(-(d * d) / (w * w * 0.02)) * 0.12 * amt; }
      g.strokeStyle = `rgba(255,255,255,${base + sheen})`; g.lineWidth = 1; g.beginPath(); g.arc(c, c, r, a0, a1); g.stroke();
    }
  }
  for (const r of [125, 175, 210]) { g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 2; g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = "#c9b48e"; g.beginPath(); g.arc(c, c, 66, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#111012"; g.beginPath(); g.arc(c, c, 6, 0, Math.PI * 2); g.fill();
});
const labelGeo = new THREE.CircleGeometry(0.15, 48);
const discGeo = new THREE.CircleGeometry(0.6, 64);
const discMat = new THREE.MeshPhysicalMaterial({ map: vinylTex, roughness: 0.4, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12, envMap: scene.environment, envMapIntensity: 1.2, transparent: true, alphaTest: 0.5 });   // glossy black vinyl that catches the lamp
const frameGeo = new THREE.BoxGeometry(1.36, 1.36, 0.07);
const coverGeo = new THREE.PlaneGeometry(1.08, 1.08);
const paintings = [];
const collection = albums;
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

  const pool = { intensity: 0 };   // how brightly this record's lamp is burning (driven by the shared picture lights)

  const frame = new THREE.Mesh(frameGeo, M.oak); frame.position.z = 0.035; g.add(frame);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 1.22), new THREE.MeshStandardMaterial({ color: 0xf1e7cf, roughness: 1 }));
  mat.position.z = 0.072; g.add(mat);
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x3a2c1c, roughness: 0.62, metalness: 0 });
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

  // vinyl that slides out and spins while the song plays
  const disc = new THREE.Mesh(discGeo, discMat); disc.position.set(0, 0, 0.015); g.add(disc);
  // the centre label carries the album art, so you can see the record turning
  const label = new THREE.Mesh(labelGeo, new THREE.MeshStandardMaterial({ color: 0xc9b48e, roughness: 0.7 })); label.position.z = 0.001; disc.add(label);
  // plaque
  const plaqueMat = new THREE.MeshStandardMaterial({ map: plaqueTex(a, idx + 1), color: 0xeee2c8, roughness: 0.92, metalness: 0, emissive: 0x1e170c });
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.275), plaqueMat);
  plaque.position.set(1.22, -0.36, 0.026); g.add(plaque);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.69, 0.32, 0.03), M.oak); back.position.set(1.22, -0.36, 0.008); g.add(back);

  const center = new THREE.Vector3(); cover.getWorldPosition(center);
  const normal = new THREE.Vector3(-side, 0, 0);
  paintings.push({ a, idx, center, normal, coverMat, plaqueMat, pool, disc, label, slide: 0 });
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
    p.coverMat.map = tex; p.coverMat.color.set(0xffffff); p.coverMat.needsUpdate = true;
    p.label.material.map = tex; p.label.material.color.set(0xffffff); p.label.material.needsUpdate = true;
  } catch (e) { console.warn("Cover failed", p.a.album, e); }
  loadingEl.textContent = `Hanging the records… ${++loaded}/${paintings.length}`;
}));
loadingEl.textContent = "";
scene.traverse((o) => {
  if (!o.isMesh) return;
  const m = o.material, glowy = m.transparent || m.blending === THREE.AdditiveBlending || m.isMeshBasicMaterial;
  o.castShadow = !glowy; o.receiveShadow = !m.isMeshBasicMaterial;
});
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
  const a = collection[i];
  nowEl.style.display = "block";
  nowLabel.textContent = label;
  npSong.textContent = a.song;
  npMeta.textContent = `${a.artist} · ${a.album}`;
}
// Preview cache: each 30-second clip (~300 KB) is downloaded ahead of time and kept in memory, nearest records first,
// so a song starts the moment you reach its record instead of waiting on the network.
const previewReady = new Map(), previewLoading = new Set();
function prefetchPreview(url) {
  if (!url || previewReady.has(url) || previewLoading.has(url)) return Promise.resolve();
  previewLoading.add(url);
  return fetch(url).then((r) => (r.ok ? r.blob() : null)).then((b) => { if (b) previewReady.set(url, URL.createObjectURL(b)); })
    .catch(() => {}).finally(() => previewLoading.delete(url));
}
let prefetchStarted = false;
function startPrefetch() {
  if (prefetchStarted) return; prefetchStarted = true;
  const next = () => {   // always fetch whichever unloaded record is nearest to where you are now
    const left = paintings.filter((p) => p.a.preview && !previewReady.has(p.a.preview) && !previewLoading.has(p.a.preview));
    if (!left.length) return;
    left.sort((a, b) => a.center.distanceToSquared(camera.position) - b.center.distanceToSquared(camera.position));
    prefetchPreview(left[0].a.preview).then(next);
  };
  next(); next();   // two downloads at a time
}
function playIndex(i) {
  if (i === current) return;
  current = i;
  if (shown !== i) { audio.muted = false; audio.src = previewReady.get(collection[i].preview) || collection[i].preview || ""; if (!collection[i].preview) { showNow(i, "No preview for this one"); shown = i; current = i; return; } shown = i; audio.volume = 0; }
  targetVol = 1;
  showNow(i, `No. ${String(i + 1).padStart(2, "0")} · Now playing`);
  audio.play().catch((e) => console.warn("Preview blocked", e));
}
// iPhones ignore audio.volume (it always reads 1), so the fade can't run there; pause straight away instead
let pauseAsked = 0;
const canFade = (() => { const a = new Audio(); a.volume = 0.5; return a.volume === 0.5; })();
function pauseAll() {
  if (current === -1) return;
  current = -1;
  targetVol = 0; pauseAsked = performance.now();   // fade out in the loop, then pause
  if (!canFade || PHONE) audio.pause();           // phones: stop straight away (their browsers often ignore volume)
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
const isTouch = PHONE;
let started = false;

function showHud(on) { crosshair.style.display = hint.style.display = guideBtn.style.display = on ? "block" : "none"; }
// Phones only let a page play sound after a tap. Playing a moment of silence on the Enter tap "unlocks" the player,
// so later, looking at a record can start its song by itself.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
function unlockAudio() {
  if (audio.src) return;
  audio.src = SILENCE; audio.muted = true;
  audio.play().then(() => { audio.pause(); audio.muted = false; }).catch(() => { audio.muted = false; });
}
setTimeout(startPrefetch, 1500);
document.getElementById("enter").addEventListener("click", () => {
  unlockAudio(); startPrefetch();
  if (!location.hash) { camera.position.set(0, EYE, -2.6); camera.rotation.set(0, 0, 0, "YXZ"); }
  else applyStartView();
  placePlayer();
  started = true; intro.style.display = "none"; showHud(true);
  if (isTouch) { document.getElementById("touch").style.display = "block"; hint.textContent = "Thumb stick to walk · drag to look"; setTimeout(() => { hint.style.display = "none"; }, 5000); }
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
  if (e.code === "Space" && started) { e.preventDefault(); jumpQueued = true; }
});
addEventListener("keyup", (e) => { keys[e.code] = false; });

// Touch: a thumb stick (bottom left) walks in any direction; any other finger drags to look around
const stick = document.getElementById("stick"), knob = document.getElementById("knob");
const stickVec = { x: 0, y: 0 }, STICK_R = 46;
let stickId = null, lookId = null, lookLast = null;
const euler = new THREE.Euler(0, 0, 0, "YXZ");
function stickMove(t) {
  const r = stick.getBoundingClientRect();
  let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
  const d = Math.hypot(dx, dy); if (d > STICK_R) { dx *= STICK_R / d; dy *= STICK_R / d; }
  knob.style.transform = `translate(${dx}px, ${dy}px)`; stickVec.x = dx / STICK_R; stickVec.y = dy / STICK_R;
}
function stickReset() { stickId = null; stickVec.x = stickVec.y = 0; knob.style.transform = ""; }
stick.addEventListener("touchstart", (e) => { e.preventDefault(); const t = e.changedTouches[0]; stickId = t.identifier; stickMove(t); }, { passive: false });
renderer.domElement.addEventListener("touchstart", (e) => {
  for (const t of e.changedTouches) if (lookId == null && t.identifier !== stickId) { lookId = t.identifier; lookLast = t; }
});
addEventListener("touchmove", (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === stickId) stickMove(t);
    else if (t.identifier === lookId) {
      euler.setFromQuaternion(camera.quaternion);
      euler.y -= (t.clientX - lookLast.clientX) * 0.0042;
      euler.x = Math.max(-1.2, Math.min(1.2, euler.x - (t.clientY - lookLast.clientY) * 0.0042));
      camera.quaternion.setFromEuler(euler); lookLast = t;
    }
  }
  if (started && !e.target.closest?.("#directory, #dir")) e.preventDefault();   // the guide list still scrolls
}, { passive: false });
const touchEnd = (e) => { for (const t of e.changedTouches) { if (t.identifier === stickId) stickReset(); if (t.identifier === lookId) lookId = null; } };
addEventListener("touchend", touchEnd); addEventListener("touchcancel", touchEnd);
document.getElementById("jumpBtn").addEventListener("touchstart", (e) => { e.preventDefault(); jumpQueued = true; }, { passive: false });

// Gallery guide: teleport to stand in front of any record
const dirList = document.getElementById("dirList");
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function renderGuide() {
  dirList.replaceChildren();
  collection.forEach((a, i) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.innerHTML = `<b>${String(i + 1).padStart(2, "0")} · ${esc(a.song)}</b><span>${esc(a.artist)} — <i>${esc(a.album)}</i></span>`;
    b.addEventListener("click", () => goTo(i));
    li.appendChild(b); dirList.appendChild(li);
  });
}
renderGuide();

localStorage.removeItem("lg_own");   // clear any visitor records saved by the old sign-in feature
function toggleGuide() {
  const open = dir.style.display === "grid";
  dir.style.display = open ? "none" : "grid";
  if (!open) controls.unlock(); else if (!isTouch) controls.lock();
}
guideBtn.addEventListener("click", toggleGuide);
dir.addEventListener("click", (e) => { if (e.target === dir) toggleGuide(); });
const PLAQUE_SIDE = Q.has("ps") ? parseFloat(Q.get("ps")) : -1;
function goTo(i) {
  const p = paintings[i];
  // on a tall phone screen, stand a little further back and aim slightly toward the plaque so both are in frame
  const tall = innerWidth < innerHeight, side = new THREE.Vector3().crossVectors(p.normal, new THREE.Vector3(0, 1, 0)).multiplyScalar(PLAQUE_SIDE * (tall ? 0.34 : 0));
  camera.position.copy(p.center).add(side).addScaledVector(p.normal, tall ? 2.7 : 2.3).setY(EYE);
  camera.lookAt(p.center.x + side.x, EYE - 0.05, p.center.z + side.z);
  placePlayer(); vel.set(0, 0, 0);
  dir.style.display = "none";
  if (!isTouch) controls.lock();
  playIndex(i);
}

// ---------- Loop: movement + "look to listen" ----------
const ray = new THREE.Raycaster();
const clock = new THREE.Clock();
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), tmp = new THREE.Vector3();
let focus = -1, focusSince = 0, lostSince = 0;
const vel = new THREE.Vector3();
let stride = 0, jumpQueued = false, bob = 0;
// Picture lights: four real spotlights are handed to the four nearest records each frame (a fixed light count keeps shaders from recompiling).
const pictureLights = Array.from({ length: 4 }, () => {
  const l = new THREE.SpotLight(0xffd9a8, 0, 3.4, 0.62, 0.85, 1.6); scene.add(l, l.target); return l;
});
const lampPos = paintings.map((p) => {
  const pos = p.center.clone().addScaledVector(p.normal, 0.26).setY(p.center.y + 0.8);
  return { pos, target: p.center.clone().setY(p.center.y - 0.35) };
});
const lightOwner = new Array(pictureLights.length).fill(-1);
animators.push(() => {
  const order = paintings.map((p, i) => [p.center.distanceToSquared(camera.position), i]).sort((a, b) => a[0] - b[0]).slice(0, pictureLights.length).map((e) => e[1]);
  pictureLights.forEach((l, k) => {
    // keep a light on the record it already serves if that record is still among the nearest
    if (!order.includes(lightOwner[k])) lightOwner[k] = order.find((i) => !lightOwner.includes(i));
    const i = lightOwner[k], p = paintings[i];
    l.position.copy(lampPos[i].pos); l.target.position.copy(lampPos[i].target); l.target.updateMatrixWorld();
    const d = Math.sqrt(p.center.distanceToSquared(camera.position));
    l.intensity = 3.4 * lampsOn * p.pool.intensity * (1 - THREE.MathUtils.smoothstep(d, 4.5, 8));
  });
});
// Room shell: floor, side walls, end walls and ceiling as colliders
solid(W + 2, 0.2, L + 4, 0, -0.1, -L / 2);
for (const s of [-1, 1]) solid(0.4, H + 2, L + 4, s * (W / 2 - 0.45 + 0.2), H / 2, -L / 2);
solid(W, H + 2, 0.4, 0, H / 2, -0.95 + 0.2);
solid(W, H + 2, 0.4, 0, H / 2, -L + 0.65 - 0.2);
solid(W, 0.2, L + 4, 0, H + 0.1, -L / 2);
const player = makePlayer(0, -2.6, EYE);
const placePlayer = () => player.teleport(camera.position.x, camera.position.z, 0);

// ---------- ?record: an autopilot walks the real gallery while the picture, the now-playing card and the sound are recorded ----------
const REC = Q.has("record");
const walker = { target: null, speed: 1.5, pass: false, look: null, turn: 2, keepPlaying: false };
let recYaw = 0, recPitch = 0;
const rec = REC ? (() => {
  const cv = document.createElement("canvas"); cv.width = innerWidth; cv.height = innerHeight;
  const g = cv.getContext("2d");
  audio.crossOrigin = "anonymous";
  const actx = new AudioContext(), gain = actx.createGain(), dest = actx.createMediaStreamDestination();
  actx.createMediaElementSource(audio).connect(gain); gain.connect(dest); gain.connect(actx.destination);
  const vt = cv.captureStream(0).getVideoTracks()[0];
  const stream = new MediaStream([vt, ...dest.stream.getAudioTracks()]);
  let mr = null, chain = Promise.resolve(), title = null, fade = 0, fadeFrom = 0, fadeMs = 0;
  const S = cv.height / 720;   // HUD scale: the card reads at the same size it does on a laptop screen in a 720p frame
  const ellipsis = (s, w) => { if (g.measureText(s).width <= w) return s; while (s && g.measureText(s + "…").width > w) s = s.slice(0, -1); return s + "…"; };
  function card() {
    if (nowEl.style.display !== "block") return;
    const w = 360 * S, h = 92 * S, x = cv.width - w - 18 * S, y = 18 * S, px = 14 * S;
    g.fillStyle = "rgba(28,20,11,.88)"; g.fillRect(x, y, w, h);
    g.strokeStyle = "rgba(201,164,58,.45)"; g.lineWidth = Math.max(1, S); g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.textBaseline = "alphabetic"; g.fillStyle = "#c9a43a"; g.font = `${10 * S}px "Avenir Next", Avenir, sans-serif`; g.letterSpacing = `${2.6 * S}px`;
    g.fillText(nowLabel.textContent.toUpperCase(), x + px + 2 * S, y + 22 * S); g.letterSpacing = "0px";
    const cx = x + px + 19 * S, cy = y + 50 * S;
    g.beginPath(); g.arc(cx, cy, 19 * S, 0, Math.PI * 2); g.strokeStyle = "rgba(201,164,58,.7)"; g.stroke();
    g.fillStyle = "#f3ead6"; g.font = `${13 * S}px "Avenir Next", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(npToggle.textContent, cx, cy + S); g.textAlign = "left"; g.textBaseline = "alphabetic";
    const tx = cx + 31 * S, tw = x + w - px - tx;
    g.font = `italic ${17 * S}px Georgia, serif`; g.fillText(ellipsis(npSong.textContent, tw), tx, cy - 2 * S);
    g.fillStyle = "rgba(243,234,214,.7)"; g.font = `${12 * S}px "Avenir Next", sans-serif`; g.fillText(ellipsis(npMeta.textContent, tw), tx, cy + 15 * S);
    const by = y + h - 12 * S, bw = w - 2 * px;
    g.fillStyle = "rgba(243,234,214,.15)"; g.fillRect(x + px, by, bw, 2 * S);
    g.fillStyle = "#c9a43a"; g.fillRect(x + px, by, bw * (parseFloat(npProg.style.width) || 0) / 100, 2 * S);
  }
  function titleCard() {
    if (!title) return;
    const e = performance.now() - title.t0, a = Math.min(1, e / 700, Math.max(0, (title.ms - e) / 900));
    if (e > title.ms) { title = null; return; }
    const band = g.createLinearGradient(0, cv.height * 0.3, 0, cv.height * 0.7);
    band.addColorStop(0, "rgba(16,11,6,0)"); band.addColorStop(0.5, `rgba(16,11,6,${0.55 * a})`); band.addColorStop(1, "rgba(16,11,6,0)");
    g.fillStyle = band; g.fillRect(0, cv.height * 0.3, cv.width, cv.height * 0.4);
    g.textAlign = "center"; g.fillStyle = `rgba(243,234,214,${a})`; g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = 12 * S;
    g.font = `${54 * S}px "IM Fell English", Georgia, serif`; g.fillText(title.main, cv.width / 2, cv.height / 2);
    g.fillStyle = `rgba(232,206,140,${a})`; g.font = `italic ${20 * S}px "IM Fell English", Georgia, serif`; g.fillText(title.sub, cv.width / 2, cv.height / 2 + 40 * S);
    g.shadowBlur = 0; g.textAlign = "left";
  }
  return {
    start() {
      actx.resume();
      const type = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
      mr = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 20e6, audioBitsPerSecond: 192e3 });
      mr.ondataavailable = (e) => { chain = chain.then(async () => {
        if (!e.data.size) return;
        const b = new Uint8Array(await e.data.arrayBuffer()); let s = "";
        for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
        await window.__saveChunk?.(btoa(s));
      }); };
      mr.onstop = () => { chain.then(() => window.__recDone?.()); };
      mr.start(1000);
    },
    stop() { mr.stop(); },
    title(main, sub, ms) { title = { main, sub, ms, t0: performance.now() }; },
    fadeOut(ms) { fadeFrom = performance.now(); fadeMs = ms; },
    frame() {
      if (fadeMs) fade = Math.min(1, (performance.now() - fadeFrom) / fadeMs);
      g.imageSmoothingEnabled = false;
      g.drawImage(renderer.domElement, 0, 0, cv.width, cv.height);
      card(); titleCard();
      if (fade > 0) { g.fillStyle = `rgba(0,0,0,${fade})`; g.fillRect(0, 0, cv.width, cv.height); }
      gain.gain.value = 1 - fade;
      vt.requestFrame();
    },
  };
})() : null;
if (REC) {
  showHud(false); hint.style.display = "none";
  window.__walker = {
    begin(x, z, lx, ly, lz) {
      intro.style.display = "none"; started = true;
      camera.position.set(x, EYE, z); walker.look = new THREE.Vector3(lx, ly, lz);
      const d = walker.look.clone().sub(camera.position); recYaw = Math.atan2(-d.x, -d.z); recPitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      camera.rotation.set(recPitch, recYaw, 0, "YXZ"); placePlayer();
    },
    go(x, z, speed = 1.5, pass = false) { walker.target = { x, z }; walker.speed = speed; walker.pass = pass; },
    face(x, y, z, turn = 2) { walker.look = new THREE.Vector3(x, y, z); walker.turn = turn; },
    keep(on) { walker.keepPlaying = on; if (!on) lostSince = clock.elapsedTime; },   // fresh grace period, so the held song doesn't cut out early
    moving: () => !!walker.target,
  };
  window.__rec = rec;
}

// ?fps=1 shows a frame counter (handy when tuning the lighting)
// Shadow shell for the side walls: solid except for real openings at each clerestory window, so the sun only gets in there.
{
  const casterMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  for (const sd of [-1, 1]) {
    const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(L, 0), new THREE.Vector2(L, H + 0.3), new THREE.Vector2(0, H + 0.3)]);
    for (let i = 0; DIRECT_THROUGH_GLASS && i < PER_SIDE; i++) {
      const c = -bayZ(i), y0 = winY - winH / 2, y1 = winY + winH / 2;
      s.holes.push(new THREE.Path([new THREE.Vector2(c - winW / 2, y0), new THREE.Vector2(c + winW / 2, y0), new THREE.Vector2(c + winW / 2, y1), new THREE.Vector2(c - winW / 2, y1)]));
    }
    const caster = new THREE.Mesh(new THREE.ShapeGeometry(s), casterMat);
    caster.position.set(sd * (W / 2 + 0.03), 0, 0); caster.rotation.y = Math.PI / 2;   // shape x runs down the hall (-z)
    caster.castShadow = !Q.has("nocaster"); caster.renderOrder = -1; scene.add(caster);
  }
}
// Everything solid catches the sun and casts shadows
scene.traverse((o) => {
  if (!o.isMesh || !o.material?.isMeshStandardMaterial || o.material.transparent) return;
  o.receiveShadow = true;
  if (!walls.includes(o) && o.material !== M.floor && o.material !== rugMat) o.castShadow = true;
});

// Batch the fixed architecture (walls, beams, piers, mullions, frames, benches…): every box and plane that never moves is
// merged into one mesh per material, so the GPU gets a few dozen draw calls instead of hundreds. Looks identical.
{
  const buckets = new Map();
  for (const o of scene.children) {
    if (!o.isMesh || !o.userData.fixed || o.material.transparent || !o.frustumCulled) continue;
    const k = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}|${o.renderOrder}`;
    if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(o);
  }
  let merged = 0;
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const geos = list.map((o) => { o.updateMatrixWorld(); const g = o.geometry.index ? o.geometry.clone() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld); for (const n of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(n)) g.deleteAttribute(n); return g; });
    const g = mergeGeometries(geos);
    if (!g) continue;
    const one = new THREE.Mesh(g, list[0].material);
    one.castShadow = list[0].castShadow; one.receiveShadow = list[0].receiveShadow; one.renderOrder = list[0].renderOrder;
    scene.add(one);
    for (const o of list) { scene.remove(o); o.geometry.dispose(); }
    merged += list.length;
  }
  if (Q.has("fps")) console.log("merged", merged, "fixed meshes into", buckets.size, "batches");
}
// Sun shadows only change when the sun moves or something sways in the conservatory, so redraw them only then
if (!DIRECT_THROUGH_GLASS) {
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  animators.push(() => { if (Math.abs(camera.position.z - zC) < 24 && sunLight.visible) renderer.shadowMap.needsUpdate = true; });
}
if (Q.has("fps")) renderer.info.autoReset = false;
if (Q.has("meshstats")) setTimeout(() => {
  let direct = 0; const groups = {};
  for (const c of scene.children) {
    if (c.isMesh) { direct++; groups.__directTris = (groups.__directTris || 0) + Math.round((c.geometry.index ? c.geometry.index.count : c.geometry.attributes.position.count) / 3); continue; }
    let n = 0, tris = 0; c.traverse((o) => { if (o.isMesh) { n++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
    if (n) { const k = (c.name || c.type) + ":" + (c.userData.kind || ""); groups[k] = groups[k] || [0, 0, 0]; groups[k][0]++; groups[k][1] += n; groups[k][2] += Math.round(tris); }
  }
  const heavy = []; scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isInstancedMesh) { const t = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.count || 1); if (t > 3000) heavy.push([o.name || o.geometry.type, Math.round(t), o.material?.type, o.castShadow]); } });
  document.body.dataset.ms = JSON.stringify({ direct, groups, heavy: heavy.sort((a, b) => b[1] - a[1]).slice(0, 15) });
}, 4000);
const fpsEl = new URLSearchParams(location.search).has("fps") ? Object.assign(document.body.appendChild(document.createElement("div")), { id: "fps", style: "position:fixed;left:8px;top:8px;z-index:20;font:12px monospace;color:#fff;background:#0008;padding:2px 6px" }) : null;
let fpsN = 0, fpsT = 0;
function tick() {
  if (document.hidden) { clock.getDelta(); requestAnimationFrame(tick); return; }
  followSun();   // don't burn the GPU in a background tab
  if (fpsEl) {
    fpsN++; const now = performance.now();
    if (now - fpsT > 1000) {
      const inf = renderer.info; let lights = 0, meshes = 0, casters = 0; scene.traverse((o) => { if (o.isLight && o.visible) lights++; if (o.isMesh) { meshes++; if (o.castShadow) casters++; } });
      fpsEl.textContent = `${Math.round(fpsN * 1000 / (now - fpsT))} fps · ${Math.round(inf.render.calls / fpsN)} calls · ${Math.round(inf.render.triangles / fpsN / 1000)}k tris · ${lights} lights · ${meshes} meshes · ${casters} casters · ${inf.programs.length} shaders`;
      fpsN = 0; fpsT = now; inf.reset();
    }
  }
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  const active = controls.isLocked || (isTouch && started) || (REC && started);
  if (!started) {                                   // slow drift down the hall behind the start screen
    const u = (Math.sin(t * 0.045 - Math.PI / 2) + 1) / 2;
    camera.position.set(Math.sin(t * 0.07) * 0.6, EYE + Math.sin(t * 0.3) * 0.03, -2.6 - u * (L - 14));
    camera.rotation.set(0, Math.sin(t * 0.06) * 0.35, 0, "YXZ");
  }
  if (active) {
    const speed = keys.ShiftLeft || keys.ShiftRight ? 4.2 : 2.2;
    camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    right.crossVectors(fwd, camera.up).normalize();
    const mv = tmp.set(0, 0, 0);
    if (keys.KeyW || keys.ArrowUp) mv.add(fwd);
    if (keys.KeyS || keys.ArrowDown) mv.sub(fwd);
    if (keys.KeyD || keys.ArrowRight) mv.add(right);
    if (keys.KeyA || keys.ArrowLeft) mv.sub(right);
    if (mv.lengthSq()) mv.normalize().multiplyScalar(speed);
    // thumb stick: any direction, and the further you push the faster you go (a stroll near the middle, a brisk walk at the rim)
    const sm = Math.hypot(stickVec.x, stickVec.y);
    if (sm > 0.12) {
      const k = (sm - 0.12) / 0.88, s = 0.35 + 1.75 * k * k;   // gentle: a slow amble near the middle, normal walking pace at the rim
      mv.addScaledVector(fwd, -stickVec.y / sm * s).addScaledVector(right, stickVec.x / sm * s);
    }
    if (REC) {   // autopilot: walk toward the waypoint (easing to a stop unless it's a pass-through), turning smoothly to the look point
      mv.set(0, 0, 0);
      if (walker.target) {
        const dx = walker.target.x - camera.position.x, dz = walker.target.z - camera.position.z, d = Math.hypot(dx, dz);
        if (d < (walker.pass ? 0.7 : 0.05)) walker.target = null;
        else { const s = walker.pass ? walker.speed : Math.min(walker.speed, d * 1.2 + 0.04); mv.set(dx / d * s, 0, dz / d * s); }
      }
      if (walker.look) {
        const lx = walker.look.x - camera.position.x, ly = walker.look.y - camera.position.y, lz = walker.look.z - camera.position.z;
        const k = 1 - Math.exp(-dt * walker.turn);
        recYaw += Math.atan2(Math.sin(Math.atan2(-lx, -lz) - recYaw), Math.cos(Math.atan2(-lx, -lz) - recYaw)) * k;
        recPitch += (Math.atan2(ly, Math.hypot(lx, lz)) - recPitch) * k;
        camera.rotation.set(recPitch, recYaw, 0, "YXZ");
      }
    }
    vel.lerp(mv, 1 - Math.exp(-dt * (player.grounded ? (REC ? 3.5 : 9) : 2)));   // ease in and out; less steering mid-air
    const r = player.step(vel.x, vel.z, dt, jumpQueued); jumpQueued = false;
    const pace = vel.length() / 2.2;
    stride += dt * 9 * pace;
    bob += ((player.grounded ? Math.sin(stride) * 0.014 * Math.min(1, pace) : 0) - bob) * 0.3;
    camera.position.set(r.x, r.y + bob, r.z);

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
    if (focus !== -1 && t - focusSince > (isTouch ? 0.2 : 0.4) && !walker.keepPlaying) playIndex(focus);   // (the recording autopilot can hold the current song while it walks)
    if (focus === -1 && current !== -1 && t - lostSince > 2.5 && !walker.keepPlaying) pauseAll();
  }
  for (const p of paintings) {
    const on = p.idx === current && !audio.paused;
    p.pool.intensity += ((on ? 1.8 : 1) - p.pool.intensity) * 0.06;
    p.slide += ((on ? 0.58 : 0) - p.slide) * (1 - Math.exp(-dt * 3));
    p.disc.position.x = p.slide;
    if (p.slide > 0.01) p.disc.rotation.z -= dt * 3.5 * Math.min(1, p.slide * 3);   // 33⅓ rpm
  }
  audio.volume = Math.min(1, Math.max(0, audio.volume + (targetVol - audio.volume) * 0.12));
  // pause once faded, or after 0.8 s regardless (some browsers never actually change the volume)
  if (targetVol === 0 && !audio.paused && (audio.volume < 0.02 || performance.now() - pauseAsked > 800)) audio.pause();
  plantTime.value = t;
  for (const f of animators) f(t, dt);
  if (Q.has("nopost")) renderer.render(scene, camera); else composer.render(dt);
  if (rec) rec.frame();
  requestAnimationFrame(tick);
}
tick();
// Handy for checking the far end: open the page with #conservatory to start there.
function applyStartView() {
if (location.hash === "#conservatory") { camera.position.set(-1.3, EYE, CONS + 2.6); camera.lookAt(0, 1.9, zC); }
if (location.hash === "#fireplace") { camera.position.set(0.4, EYE, -3.4); camera.lookAt(0, 1.0, -0.5); }
if (location.hash === "#windows") { camera.position.set(-2.6, EYE, -14); camera.lookAt(3.5, 2.2, -19); }
if (location.hash === "#floor") { camera.position.set(-3.5, 3.2, -10); camera.lookAt(0, 0, -22); }
if (location.hash === "#pool") { camera.position.set(1.0, 1.25, zS + 1.9); camera.lookAt(0.3, 0.2, zS + 0.6); }
if (location.hash === "#statue") { camera.position.set(-1.6, EYE, zC + 3.3); camera.lookAt(0, 1.9, zC); }
}

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight; fitFov();
  renderer.setPixelRatio(pixelRatio()); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
});
