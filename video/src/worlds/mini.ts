// Minimal benchmark world: sky + ground + one standard-material cube. Used to measure
// whether slow sandbox renders come from the scene or from the browser pipeline itself.
import * as THREE from "three";
import { World, WAssets, makeSky, lerp } from "../kit/worldsKit";
export const MINI_MODELS: string[] = [];
export const MINI_TEX: string[] = [];
export function makeMini(a: WAssets): World {
  void a;
  const root = new THREE.Group();
  root.add(makeSky({ bot: "#cfe5fb", mid: "#5598eb", top: "#1c58b8", sun: "#fff2d6", sunDir: new THREE.Vector3(-0.3, 0.6, -1), sunSize: 2, sunK: 1 }));
  const hemi = new THREE.HemisphereLight("#d8ecff", "#7a6658", 1.2); root.add(hemi);
  const sun = new THREE.DirectionalLight("#fff2d6", 3); sun.position.set(-6, 12, -8); root.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: "#5d8039", roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; root.add(ground);
  const cube = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), new THREE.MeshStandardMaterial({ color: "#c8402e", roughness: 0.7 }));
  cube.position.y = 0.7; root.add(cube);
  const sph = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 18), new THREE.MeshStandardMaterial({ color: "#e8d9b0", roughness: 0.5 }));
  sph.position.set(1.8, 0.5, -1); root.add(sph);
  return {
    root, fog: new THREE.Fog("#bcd7f2", 20, 120), exposure: 1.05, bloom: { intensity: 0.5, threshold: 0.85 },
    update(t, cam) {
      cube.rotation.y = t * 0.7;
      cam.fov = 45; cam.updateProjectionMatrix();
      cam.position.set(Math.sin(t * 0.3) * 5, 1.8, Math.cos(t * 0.3) * 5);
      cam.lookAt(0, 0.9, 0);
      return { focus: new THREE.Vector3(0, 1, 0), cInf: 8 };
    },
  };
}
void lerp;
