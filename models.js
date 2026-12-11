// Open-source models (see README "Credits"): loaded once, cloned where needed, scaled to a real-world height.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();

export function loadModel(name) {
  if (!cache.has(name)) cache.set(name, loader.loadAsync(`./assets/${name}.glb`).then((g) => g.scene));
  return cache.get(name);
}

// Clone a model, scale it so it stands `height` metres tall, and sit its base on the origin of the returned group.
export async function placeModel(name, { height = 1, yaw = 0, centre = true } = {}) {
  const src = await loadModel(name);
  const obj = src.clone(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const s = height / size.y;
  obj.scale.setScalar(s);
  const c = box.getCenter(new THREE.Vector3());
  obj.position.set(centre ? -c.x * s : 0, -box.min.y * s, centre ? -c.z * s : 0);
  const g = new THREE.Group();
  g.add(obj); g.rotation.y = yaw;
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    // Kenney's greens lean mint; nudge leaves toward a warmer, sunnier green and give everything a soft satin finish
    if (name.startsWith("kenney/")) {
      const m = (o.material = o.material.clone());
      if (/leaf|grass|plant/i.test(m.name)) m.color.lerp(new THREE.Color(0x7fb043), 0.45);
      m.roughness = 0.75;
    }
  });
  return g;
}
