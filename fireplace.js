// The entry fireplace, after the Martin House hearth: a deep Roman-brick firebox with a real opening,
// gold glass mosaic above, a log fire with shader flames, rising embers and a flickering, shadow-casting firelight.
import * as THREE from "three";

const noiseGLSL = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }`;

function flameMaterial(time, seed) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: time, uSeed: { value: seed } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uT, uSeed; varying vec2 vUv;
      ${noiseGLSL}
      void main() {
        vec2 uv = vUv;
        float n = fbm(vec2(uv.x * 3.0 + uSeed, uv.y * 2.2 - uT * 1.9));
        float n2 = fbm(vec2(uv.x * 6.0 - uSeed, uv.y * 4.0 - uT * 3.1));
        float x = (uv.x - 0.5) * 2.0 + (n - 0.5) * 0.7 * uv.y;
        float width = mix(0.95, 0.05, pow(uv.y, 0.8));          // wide at the logs, tapering to a tip
        float body = 1.0 - smoothstep(width * 0.55, width, abs(x));
        float heat = body * (1.0 - uv.y) * (0.65 + 0.7 * n2);
        heat *= smoothstep(0.0, 0.08, uv.y);
        float f = smoothstep(0.18, 0.75, heat);
        vec3 col = mix(vec3(0.6, 0.06, 0.0), vec3(1.0, 0.42, 0.05), smoothstep(0.0, 0.5, f));
        col = mix(col, vec3(1.0, 0.72, 0.32), smoothstep(0.7, 1.0, f));
        gl_FragColor = vec4(col * f * 1.5, f);
      }`,
  });
}

// Tiny glass tesserae: gold ground, wisteria in violet and green, set slightly uneven so they catch the firelight.
function mosaicTextures(rand) {
  const W = 1024, H = 360, S = 8;
  const col = document.createElement("canvas"); col.width = W; col.height = H;
  const rough = document.createElement("canvas"); rough.width = W; rough.height = H;
  const g = col.getContext("2d"), r = rough.getContext("2d");
  g.fillStyle = "#3a2a12"; g.fillRect(0, 0, W, H); r.fillStyle = "#fff"; r.fillRect(0, 0, W, H);
  const clusters = [];
  for (let i = 0; i < 17; i++) clusters.push({ x: 30 + i * 60 + rand() * 18, top: 34 + rand() * 18, len: 130 + rand() * 170 });
  const inCluster = (x, y) => clusters.some((c) => y > c.top && y < c.top + c.len && Math.abs(x - c.x) < 22 * (1 - (y - c.top) / c.len) + 4);
  const vine = (x) => 36 + Math.sin(x * 0.012) * 10;
  for (let y = 0; y < H; y += S) for (let x = 0; x < W; x += S) {
    const v = rand(); let c;
    if (Math.abs(y - vine(x)) < 5) c = `rgb(${70 + v * 20 | 0},${52 + v * 14 | 0},${24 | 0})`;
    else if (inCluster(x, y) && rand() > 0.12) c = v > 0.55 ? "#7d58a8" : v > 0.22 ? "#a68acb" : "#563a7e";
    else if (y < 70 && rand() > 0.8) c = v > 0.5 ? "#6d8a3c" : "#4f6b2a";
    else c = `rgb(${200 + v * 45 | 0},${150 + v * 40 | 0},${52 + v * 30 | 0})`;
    g.fillStyle = c; g.fillRect(x + 0.5, y + 0.5, S - 1.5, S - 1.5);
    const rv = 60 + rand() * 90 | 0; r.fillStyle = `rgb(${rv},${rv},${rv})`; r.fillRect(x + 0.5, y + 0.5, S - 1.5, S - 1.5);
  }
  const map = new THREE.CanvasTexture(col); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const roughnessMap = new THREE.CanvasTexture(rough);
  return { map, roughnessMap };
}

export function buildFireplace({ scene, M, box, plane, solid, animators, placeModel, rand, RAIL }) {
  const brick = M.brick(2.2, 3.2);
  const soot = new THREE.MeshStandardMaterial({ color: 0x2a1b12, roughness: 1, map: brick.map });
  const OW = 1.5, OH = 0.95, FRONT = -0.7, BACK = -0.2, HY = 0.12;   // opening width/height, firebox depth, hearth top

  // Brick mass built around a real opening
  box((4.4 - OW) / 2, RAIL, 0.7, brick, -(OW / 2 + (4.4 - OW) / 4), RAIL / 2, -0.35);
  box((4.4 - OW) / 2, RAIL, 0.7, brick, (OW / 2 + (4.4 - OW) / 4), RAIL / 2, -0.35);
  box(OW, RAIL - OH, 0.7, brick, 0, OH + (RAIL - OH) / 2, -0.35);
  // Firebox: sooty back and splayed sides, smoke shelf
  plane(OW, OH, soot, 0, OH / 2, BACK, Math.PI);
  for (const s of [-1, 1]) { const p = plane(0.56, OH, soot, s * (OW / 2 - 0.12), OH / 2, (FRONT + BACK) / 2, s * (Math.PI / 2 + 0.25)); p.material = soot; }
  plane(OW, 0.5, soot, 0, OH - 0.001, (FRONT + BACK) / 2, 0, Math.PI / 2);
  // Long low stone lintel and a deep oak mantel shelf
  box(OW + 0.3, 0.16, 0.74, new THREE.MeshStandardMaterial({ color: 0xc9b48e, roughness: 0.85 }), 0, OH + 0.08, -0.36);
  box(4.6, 0.14, 0.8, M.oak, 0, RAIL + 0.05, -0.4);
  // Hearth: raised stone slab in front of the opening, oak border
  box(4.8, HY, 1.1, new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.8, map: brick.map }), 0, HY / 2, -0.9);
  box(4.9, 0.03, 1.16, M.oak, 0, HY + 0.015, -0.9);
  solid(4.9, HY + 0.03, 1.16, 0, (HY + 0.03) / 2, -0.9);

  // Gold glass mosaic panel with wisteria (the Martin House's fireplace is famous for it)
  const { map, roughnessMap } = mosaicTextures(rand);
  const mosaic = new THREE.MeshStandardMaterial({ map, roughnessMap, metalness: 0.75, roughness: 0.55, envMapIntensity: 1.4 });
  box(3.0, 1.12, 0.02, M.oak, 0, 1.78, FRONT - 0.005);
  plane(2.86, 1.0, mosaic, 0, 1.78, FRONT - 0.017, Math.PI);

  // Iron fire dogs and a log fire (CC0 fire pit scan's logs from Poly Haven, scaled to the firebox)
  const iron = new THREE.MeshStandardMaterial({ color: 0x1b1714, metalness: 0.7, roughness: 0.5 });
  for (const s of [-1, 1]) {
    box(0.05, 0.05, 0.42, iron, s * 0.42, HY + 0.08, -0.45);
    box(0.05, 0.26, 0.05, iron, s * 0.42, HY + 0.13, -0.68);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), M.brass); knob.position.set(s * 0.42, HY + 0.29, -0.68); scene.add(knob);
  }
  const logs = new THREE.Group(); logs.position.set(0, HY + 0.02, -0.44); scene.add(logs);
  const bark = new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.95 });
  const charred = new THREE.MeshStandardMaterial({ color: 0x1c130d, roughness: 1, emissive: 0xff5a10, emissiveIntensity: 0.35 });
  [[0, 0.06, 0.06, 0.95, 0.08, 0.12], [0.02, 0.07, -0.1, 0.9, -0.1, 0.07], [-0.05, 0.17, -0.02, 0.8, 0.25, -0.15], [0.1, 0.16, 0.0, 0.7, -0.35, 0.2]].forEach(([x, y, z, len, yaw, roll]) => {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, len, 10), [bark, charred, charred]);
    log.rotation.set(0, yaw, Math.PI / 2 + roll); log.position.set(x, y, z); logs.add(log);
  });

  // A tall vase and brass candlesticks on the hearth (Poly Haven, CC0)
  placeModel("ceramic_vase_03", { height: 0.62 }).then((m) => { m.position.set(-1.7, HY + 0.03, -0.75); scene.add(m); });
  placeModel("brass_candleholders", { height: 0.34, yaw: 0.4 }).then((m) => { m.position.set(1.65, HY + 0.03, -0.72); scene.add(m); });

  // Glowing coal bed
  const coalTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 260; i++) { const v = rand(); g.fillStyle = `rgba(255,${80 + v * 120 | 0},${v * 30 | 0},${0.25 + v * 0.6})`; g.beginPath(); g.arc(rand() * 128, rand() * 128, 1 + rand() * 4, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const coals = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.4), new THREE.MeshBasicMaterial({ map: coalTex, color: new THREE.Color(1.6, 1.2, 1.0), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  coals.rotation.x = -Math.PI / 2; coals.position.set(0, HY + 0.012, -0.44); scene.add(coals);

  // Shader flames: three tongues, each made of crossed planes so they read from any angle
  const time = { value: 0 };
  const flames = [];
  [[-0.24, 0.5, 0.0], [0.02, 0.68, 1.7], [0.27, 0.46, 3.3], [-0.05, 0.38, 5.1]].forEach(([x, h, seed]) => {
    const g = new THREE.Group(); g.position.set(x, HY + 0.06 + h / 2, -0.44);
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, h), flameMaterial(time, seed + k * 0.37));
      m.rotation.y = (k * Math.PI) / 3; g.add(m);
    }
    scene.add(g); flames.push(g);
  });

  // Embers drifting up out of the fire
  const N = 70, pos = new Float32Array(N * 3), life = new Float32Array(N);
  const emberGeo = new THREE.BufferGeometry(); emberGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const dot = (() => { const c = document.createElement("canvas"); c.width = c.height = 32; const g = c.getContext("2d"); const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, "rgba(255,210,140,1)"); r.addColorStop(0.4, "rgba(255,120,30,.8)"); r.addColorStop(1, "rgba(255,80,0,0)"); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
  const emberMat = new THREE.PointsMaterial({ map: dot, size: 0.022, color: new THREE.Color(2, 1.3, 0.8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  scene.add(new THREE.Points(emberGeo, emberMat));
  const reset = (i) => { pos[i * 3] = (rand() - 0.5) * 0.7; pos[i * 3 + 1] = HY + 0.1; pos[i * 3 + 2] = -0.44 + (rand() - 0.5) * 0.25; life[i] = rand(); };
  for (let i = 0; i < N; i++) { reset(i); pos[i * 3 + 1] += rand() * 0.8; }

  // Firelight: warm and flickering
  const fireLight = new THREE.PointLight(0xff8a3a, 3, 9, 1.6);
  fireLight.position.set(0, HY + 0.35, -0.75);
  scene.add(fireLight);

  animators.push((t, dt) => {
    time.value = t;
    const flick = 0.75 + 0.18 * Math.sin(t * 7.3) + 0.12 * Math.sin(t * 13.1 + 1.3) + 0.08 * Math.sin(t * 23.7);
    fireLight.intensity = 4.2 * flick;
    fireLight.position.x = Math.sin(t * 3.1) * 0.05;
    coals.material.opacity = 0.75 + 0.25 * Math.sin(t * 1.7);
    for (let i = 0; i < N; i++) {
      life[i] += dt * 0.45;
      pos[i * 3] += Math.sin(t * 2 + i) * dt * 0.06; pos[i * 3 + 1] += dt * (0.25 + (i % 5) * 0.06);
      if (life[i] > 1 || pos[i * 3 + 1] > OH - 0.05) reset(i);
    }
    emberGeo.attributes.position.needsUpdate = true;
  });
  return { fireLight };
}
