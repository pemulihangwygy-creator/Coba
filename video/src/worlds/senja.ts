// Short 1: "Kenapa langit sore berubah jingga?" — a hilltop clearing at the edge of tea country in West Java,
// late afternoon sliding into dusk. Fully procedural world (no downloaded models: this location is built from
// kit parts the way references/kit-api.md describes for things CC0 libraries do not have — stylised trees,
// tea rows, layered ridges, foreground leaf cards, a lantern crate cluster). The hero is the jungle outfit.
// One world file, three shots: makeSenja(a, shot); global time gt = SHOT_STARTS[shot-1] + t drives the sky,
// the sun, the lantern and the fireflies, so dusk falls continuously across the cuts.
import * as THREE from "three";
import {
  World, WAssets, HeroRig, makeSky, makeBeam, Particles, makeFogCard, makeHalo, RIM, blinkAt,
  smooth, smoother, lerp, clamp01, hash,
} from "../kit/worldsKit";
import { drawWorldHero } from "../kit/heroWorlds";
import { CHAR } from "../kit/shade";
import { NOINK } from "../kit/ink";
import { visemeAt } from "../kit/voice";
import { getInputProps } from "remotion";

export const SENJA_MODELS: string[] = [];
export const SENJA_TEX: string[] = [];

// Timeline (seconds of the voice). Shot boundaries are set from the word timings of the recorded voice;
// keep in sync with words.json / visemes.json (both start at the first spoken word).
export const SENJA_DURATION = 38.56;
export const SENJA_SHOTS = [
  { start: 0.0, frames: 277 },    // hook + modus (sentences 1-2)
  { start: 11.08, frames: 326 },  // pencurian data + malware (sentences 3-5)
  { start: 24.12, frames: 361 },  // solusi (sentences 6-8)
];

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const C = (h: string) => new THREE.Color(h);

// ---------- ground shape (shared by placement) ----------
const sstep = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
function groundH(x: number, z: number) {
  const d = Math.sqrt(x * x + z * z);
  return (
    0.35 * Math.exp(-(x * x + z * z) / 25) -
    1.7 * sstep(-z - 4 > 0 ? (-z - 4) / 17 : 0) -
    0.8 * sstep((Math.abs(x) - 5) / 18) +
    0.07 * Math.sin(x * 0.7 + 1.3) * Math.cos(z * 0.6) * sstep(d / 6)
  );
}

// ---------- canvas textures (painted here: no downloads needed) ----------
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = 1) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 4;
  return t;
}
const grassTex = () => canvasTex(512, 512, (g) => {
  g.fillStyle = "#57783a"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const x = hash(i, 1) * 512, y = hash(i, 2) * 512, l = 3 + hash(i, 3) * 7;
    g.strokeStyle = ["#6d9148", "#47652e", "#7fa353", "#3d5c28"][i % 4];
    g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (hash(i, 4) - 0.5) * 4, y - l); g.stroke();
  }
  for (let i = 0; i < 260; i++) { // dry patches + tiny stones
    g.fillStyle = i % 3 ? "#6a7a3f" : "#8a8d7a";
    g.beginPath(); g.ellipse(hash(i, 5) * 512, hash(i, 6) * 512, 2 + hash(i, 7) * 5, 1.5 + hash(i, 8) * 3, hash(i, 9) * 3, 0, 6.3); g.fill();
  }
}, 20);
const leafSpeckTex = () => canvasTex(256, 256, (g) => {
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = ["#d9e6c8", "#b9d19e", "#eef3df", "#c4dcbc"][i % 4];
    g.beginPath(); g.ellipse(hash(i, 21) * 256, hash(i, 22) * 256, 3 + hash(i, 23) * 7, 2 + hash(i, 24) * 4, hash(i, 25) * 3.2, 0, 6.3); g.fill();
  }
}, 2);
const barkTex = () => canvasTex(256, 256, (g) => {
  g.fillStyle = "#6b4c33"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const x = hash(i, 31) * 256;
    g.strokeStyle = i % 2 ? "#59402a" : "#7d5c3e"; g.lineWidth = 2 + hash(i, 32) * 4;
    g.beginPath(); g.moveTo(x, 0);
    g.bezierCurveTo(x + 8, 80, x - 8, 170, x + 4, 256); g.stroke();
  }
}, 2);
const woodTex = () => canvasTex(256, 256, (g) => {
  g.fillStyle = "#9a7148"; g.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 4; r++) {
    g.fillStyle = r % 2 ? "#8d6640" : "#a37a4f"; g.fillRect(0, r * 64, 256, 62);
    g.fillStyle = "#5f452a"; g.fillRect(0, r * 64 + 60, 256, 4);
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = "rgba(90,62,34,0.35)"; g.lineWidth = 1.2;
      const y = r * 64 + hash(i + r * 40, 41) * 58;
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + 3, 170, y - 3, 256, y + 1); g.stroke();
    }
  }
});
const matTex = () => canvasTex(256, 256, (g) => {
  const cols = ["#b54434", "#e8d9b0", "#c96f3a", "#e8d9b0", "#7a4a2c", "#e8d9b0"];
  cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * 43, 256, 43); });
  g.fillStyle = "rgba(60,35,20,0.25)";
  for (let x = 0; x < 256; x += 8) g.fillRect(x, 0, 2, 256);
});
const leafCardTex = () => canvasTex(256, 384, (g) => {
  g.clearRect(0, 0, 256, 384);
  const grad = g.createLinearGradient(40, 380, 220, 20);
  grad.addColorStop(0, "#2e5c26"); grad.addColorStop(0.55, "#4c7d34"); grad.addColorStop(1, "#6da344");
  g.fillStyle = grad; g.strokeStyle = "#1d3a18"; g.lineWidth = 7;
  g.beginPath();
  g.moveTo(128, 378);
  g.bezierCurveTo(30, 320, 12, 180, 52, 96);
  g.bezierCurveTo(84, 30, 124, 8, 140, 6);
  g.bezierCurveTo(178, 26, 226, 110, 222, 210);
  g.bezierCurveTo(218, 310, 176, 360, 128, 378);
  g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = "rgba(230,245,205,0.8)"; g.lineWidth = 5;
  g.beginPath(); g.moveTo(128, 372); g.quadraticCurveTo(120, 200, 138, 20); g.stroke();
  g.lineWidth = 3; g.strokeStyle = "rgba(210,235,185,0.55)";
  for (let i = 0; i < 7; i++) {
    const y = 70 + i * 42;
    g.beginPath(); g.moveTo(128, y); g.quadraticCurveTo(84, y + 18, 46, y + 46); g.stroke();
    g.beginPath(); g.moveTo(132, y); g.quadraticCurveTo(176, y + 18, 208, y + 44); g.stroke();
  }
});

// ---------- sky / light keyframes by fraction of the whole short ----------
type SchemeKey = {
  f: number; top: THREE.Color; mid: THREE.Color; bot: THREE.Color; sun: THREE.Color;
  fog: THREE.Color; hemiSky: THREE.Color; hemiGround: THREE.Color; key: THREE.Color; keyI: number; hemiI: number;
  sunElev: number; ridgeFar: THREE.Color; ridgeMid: THREE.Color; ridgeNear: THREE.Color;
};
const KEYS: SchemeKey[] = [
  { f: 0.0, top: C("#2e6cd4"), mid: C("#6db0ef"), bot: C("#cfe4f8"), sun: C("#fff3cf"), fog: C("#bcd5ee"), hemiSky: C("#d8ecff"), hemiGround: C("#7a7a58"), key: C("#fff2d6"), keyI: 3.4, hemiI: 1.2, sunElev: 0.62, ridgeFar: C("#8aa7c4"), ridgeMid: C("#5d8268"), ridgeNear: C("#3c5c40") },
  { f: 0.45, top: C("#3d5da6"), mid: C("#e08a52"), bot: C("#ffbe6e"), sun: C("#ffd98a"), fog: C("#e8b98a"), hemiSky: C("#f0c9a0"), hemiGround: C("#6d5c40"), key: C("#ffb264"), keyI: 4.0, hemiI: 1.0, sunElev: 0.30, ridgeFar: C("#7d7fae"), ridgeMid: C("#4d6b58"), ridgeNear: C("#2f4a34") },
  { f: 0.75, top: C("#2b295e"), mid: C("#d95b59"), bot: C("#ff9b45"), sun: C("#ff9a40"), fog: C("#e08a63"), hemiSky: C("#b08ac0"), hemiGround: C("#4a3a30"), key: C("#ff8a3d"), keyI: 3.2, hemiI: 0.8, sunElev: 0.10, ridgeFar: C("#5a5a94"), ridgeMid: C("#3d5460"), ridgeNear: C("#22382e") },
  { f: 1.0, top: C("#131331"), mid: C("#4c3264"), bot: C("#b65448"), sun: C("#ff7a3c"), fog: C("#5c4058"), hemiSky: C("#5a5aa8"), hemiGround: C("#26302a"), key: C("#8a7ac8"), keyI: 0.7, hemiI: 0.55, sunElev: -0.05, ridgeFar: C("#35355c"), ridgeMid: C("#24383e"), ridgeNear: C("#14261e") },
];
const _c1 = new THREE.Color(), _c2 = new THREE.Color();
function sampleScheme(fr: number, out: SchemeKey) {
  let a = KEYS[0], b = KEYS[KEYS.length - 1];
  for (let i = 0; i < KEYS.length - 1; i++) if (fr >= KEYS[i].f && fr <= KEYS[i + 1].f) { a = KEYS[i]; b = KEYS[i + 1]; break; }
  const k = clamp01((fr - a.f) / Math.max(0.0001, b.f - a.f));
  const mix = (tgt: THREE.Color, ca: THREE.Color, cb: THREE.Color) => { tgt.copy(ca).lerp(cb, k); };
  mix(out.top, a.top, b.top); mix(out.mid, a.mid, b.mid); mix(out.bot, a.bot, b.bot); mix(out.sun, a.sun, b.sun);
  mix(out.fog, a.fog, b.fog); mix(out.hemiSky, a.hemiSky, b.hemiSky); mix(out.hemiGround, a.hemiGround, b.hemiGround); mix(out.key, a.key, b.key);
  mix(out.ridgeFar, a.ridgeFar, b.ridgeFar); mix(out.ridgeMid, a.ridgeMid, b.ridgeMid); mix(out.ridgeNear, a.ridgeNear, b.ridgeNear);
  out.keyI = lerp(a.keyI, b.keyI, k); out.hemiI = lerp(a.hemiI, b.hemiI, k); out.sunElev = lerp(a.sunElev, b.sunElev, k);
  return out;
}
const blankScheme = (): SchemeKey => ({
  f: 0, top: new THREE.Color(), mid: new THREE.Color(), bot: new THREE.Color(), sun: new THREE.Color(), fog: new THREE.Color(),
  hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), key: new THREE.Color(), keyI: 0, hemiI: 0, sunElev: 0,
  ridgeFar: new THREE.Color(), ridgeMid: new THREE.Color(), ridgeNear: new THREE.Color(),
});

// ---------- ridge silhouettes ----------
function ridgeMesh(width: number, baseY: number, topY: number, seed: number, mat: THREE.Material) {
  const shape = new THREE.Shape();
  const n = 90;
  shape.moveTo(-width / 2, -4);
  for (let i = 0; i <= n; i++) {
    const x = -width / 2 + (width * i) / n;
    const y = baseY + (topY - baseY) * (0.45 + 0.3 * Math.sin(i * 0.55 + seed * 3.1) + 0.25 * Math.sin(i * 1.7 + seed * 7.7) + 0.18 * Math.sin(i * 4.3 + seed * 13.7)) + (hash(i, seed) - 0.5) * (topY - baseY) * 0.12;
    shape.lineTo(x, y);
  }
  shape.lineTo(width / 2, -4); shape.closePath();
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape, 4), mat);
  m.castShadow = false; m.receiveShadow = false;
  return m;
}

export function makeSenja(a: WAssets, shot = 1): World {
  void a;
  // render-cost toggles for software-GL sandbox renders (inputProps.post): {sceneLite:true, shadows:false}
  const litePost = (getInputProps() as { post?: { sceneLite?: boolean; shadows?: boolean } }).post;
  const sceneLite = litePost?.sceneLite === true;
  const root = new THREE.Group();
  const start = SENJA_SHOTS[shot - 1].start;
  const shotDur = SENJA_SHOTS[shot - 1].frames / 25;

  // ---------- sky + lights ----------
  const sky = makeSky({ bot: "#cfe4f8", mid: "#6db0ef", top: "#2e6cd4", sun: "#fff3cf", sunDir: V(-0.2, 0.62, -1), sunSize: 0.85, sunK: 1.0 });
  root.add(sky);
  const skyU = (sky.material as THREE.ShaderMaterial).uniforms;
  const fog = new THREE.Fog("#bcd5ee", 18, 140);
  const hemi = new THREE.HemisphereLight("#d8ecff", "#7a7a58", 1.2); root.add(hemi);
  const sun = new THREE.DirectionalLight("#fff2d6", 3.4);
  sun.castShadow = litePost?.shadows !== false; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 120 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  root.add(sun, sun.target);
  const fill = new THREE.DirectionalLight("#cfe0ff", 1.15); fill.position.set(3, 5, 10); root.add(fill);
  const lanternLight = new THREE.PointLight("#ffb45e", 0, 7, 1.6); root.add(lanternLight);

  // stars (fade in with dusk)
  const starGeo = new THREE.BufferGeometry();
  {
    const pts: number[] = [];
    for (let i = 0; i < 420; i++) {
      const th = hash(i, 71) * Math.PI * 2, ph = 0.12 + hash(i, 72) * 1.15, r = 430;
      pts.push(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th));
    }
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  }
  const starMat = new THREE.PointsMaterial({ color: "#eaf0ff", size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  const stars = new THREE.Points(starGeo, starMat); stars.layers.set(NOINK); stars.renderOrder = -0.5; root.add(stars);

  // ---------- ground (grass knoll) ----------
  const gTex = grassTex();
  const groundGeo = new THREE.PlaneGeometry(180, 180, 72, 72);
  {
    const p = groundGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i); // plane XY before rotation: y -> -z after rotateX(-PI/2)? plane local y maps to world -z... we rotate mesh, so world z = -localY? Use mesh.rotation.x=-PI/2: local (x,y,0) -> world (x, 0, ... ) rotation about X by -90deg: y' = z? point (x,y,0) -> (x, 0*?, ) compute: rotX(-90): (x, y cos+0, y sin?) => world (x, 0, -y)? sin(-90)=-1 => z = -y*? let's just set vertex z (height) from groundH(x, -y) and keep consistent: after rotX(-PI/2), local +y becomes world -z, local +z becomes world +y. So worldZ = -localY => localY = -worldZ. We iterate world coords (x, wz) by mapping localY -> wz=-localY.
      p.setZ(i, groundH(x, -y));
    }
    groundGeo.computeVertexNormals();
  }
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.95, color: "#cfe0b8" }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; root.add(ground);

  const put = (g: THREE.Object3D, x: number, z: number, ry = 0, y?: number) => {
    g.position.set(x, y ?? groundH(x, z), z); g.rotation.y = ry; root.add(g); return g;
  };

  // ---------- ridges (L1 silhouettes) ----------
  const ridgeFarMat = new THREE.MeshBasicMaterial({ color: "#8aa7c4", fog: true });
  const ridgeMidMat = new THREE.MeshBasicMaterial({ color: "#5d8268", fog: true });
  const ridgeNearMat = new THREE.MeshBasicMaterial({ color: "#3c5c40", fog: true });
  const rf = ridgeMesh(340, 16, 34, 3, ridgeFarMat); rf.position.set(-20, 0, -95); root.add(rf);
  const rm = ridgeMesh(260, 9, 22, 7, ridgeMidMat); rm.position.set(14, -1, -62); root.add(rm);
  const rn = ridgeMesh(200, 5, 13, 11, ridgeNearMat); rn.position.set(-6, -2, -38); root.add(rn);

  // ---------- trees (L2, stylised: tapered trunk + branches + foliage blobs) ----------
  const speck = leafSpeckTex();
  const bark = barkTex();
  const leafMats = ["#5d843f", "#6f9a48", "#4d7038", "#7fae52", "#648c42"].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, map: speck, roughness: 0.92, flatShading: true })
  );
  const barkMat = new THREE.MeshStandardMaterial({ color: "#b08a64", map: bark, roughness: 0.95 });
  const blobGeo = new THREE.IcosahedronGeometry(1, 1);
  const trunkGeo = new THREE.CylinderGeometry(0.13, 0.34, 1, 7);
  function makeTree(h: number, seed: number) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.scale.set(h * 0.3, h * 0.62, h * 0.3); trunk.position.y = h * 0.31;
    trunk.rotation.z = (hash(seed, 1) - 0.5) * 0.12; trunk.castShadow = true; trunk.receiveShadow = true; g.add(trunk);
    const topY = h * 0.62;
    for (let i = 0; i < 3; i++) {
      const br = new THREE.Mesh(trunkGeo, barkMat);
      br.scale.set(h * 0.13, h * 0.3, h * 0.13);
      const ang = hash(seed, 2 + i) * Math.PI * 2;
      br.position.set(Math.cos(ang) * h * 0.1, topY + h * 0.08, Math.sin(ang) * h * 0.1);
      br.rotation.set(Math.sin(ang) * 0.7, 0, Math.cos(ang) * 0.7);
      br.castShadow = true; g.add(br);
    }
    const blobs = 5;
    for (let i = 0; i < blobs; i++) {
      const b = new THREE.Mesh(blobGeo, leafMats[(seed + i) % leafMats.length]);
      const r = h * (0.13 + hash(seed * 3 + i, 5) * 0.08);
      const ang = (i / blobs) * Math.PI * 2 + hash(seed, 9 + i) * 0.9;
      const rad = i === 0 ? 0 : h * (0.1 + hash(seed, 13 + i) * 0.16);
      b.position.set(Math.cos(ang) * rad, topY + h * (0.06 + hash(seed, 17 + i) * 0.24) + (i === 0 ? h * 0.16 : 0), Math.sin(ang) * rad);
      b.scale.set(r, r * (0.78 + hash(seed, 21 + i) * 0.3), r);
      b.rotation.y = hash(seed, 23 + i) * 3;
      b.castShadow = true; b.receiveShadow = true; g.add(b);
    }
    return g;
  }
  // hero trees frame the vertical shot left/right behind the hero; more layers walk off-frame (they dress the edges)
  const trees: [number, number, number, number][] = [
    [-4.4, -10.5, 10, 1], [4.6, -11.5, 11, 2], [-6.0, -15, 11.5, 3], [6.4, -16, 10.5, 4],
    [-3.2, -20, 12.5, 5], [3.6, -22, 12, 6], [-9.5, -9.5, 9.5, 7], [10, -10.5, 10, 8],
    [-8, -27, 13, 9], [9, -30, 13, 10], [-13, -18, 12, 11], [13.5, -20, 12.5, 12],
  ];
  for (const [x, z, h, s] of trees) put(makeTree(h, s * 7), x, z, hash(s, 3) * 6);

  // ---------- tea rows on the falling slope (L2/L3) ----------
  const teaMats = [new THREE.MeshStandardMaterial({ color: "#41662f", map: speck, roughness: 0.95, flatShading: true }),
                   new THREE.MeshStandardMaterial({ color: "#4d7537", map: speck, roughness: 0.95, flatShading: true })];
  for (let row = 0; row < 4; row++) {
    const z = -9.5 - row * 4.2;
    for (let i = 0; i < 15; i++) {
      const x = -16 + i * 2.25 + (row % 2) * 1.1 + (hash(row * 31 + i, 33) - 0.5) * 0.7;
      if (Math.abs(x) < 2.4 && row === 0) continue; // keep the sun gap behind the hero clear
      const b = new THREE.Mesh(blobGeo, teaMats[(i + row) % 2]);
      b.scale.set(1.5 + hash(i, 35) * 0.5, 0.55 + hash(i, 36) * 0.25, 1.1);
      b.position.set(x, groundH(x, z) + 0.32, z + (hash(i, 37) - 0.5) * 0.8);
      b.rotation.y = hash(i, 38) * 3; b.castShadow = true; b.receiveShadow = true; root.add(b);
    }
  }

  // ---------- rocks, grass, flowers (L6 scatter) ----------
  const rockMat = new THREE.MeshStandardMaterial({ color: "#9a9584", roughness: 0.95, flatShading: true });
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockSpots: [number, number, number][] = [[1.35, -1.3, 0.55], [-1.9, -2.2, 0.8], [2.6, -3.4, 1.0], [-3.1, 0.8, 0.45], [1.9, 1.8, 0.4], [-2.4, -5, 1.2]];
  rockSpots.forEach(([x, z, s], i) => {
    const r = new THREE.Mesh(rockGeo, rockMat);
    r.scale.set(s, s * 0.62, s * 0.85); r.position.set(x, groundH(x, z) + s * 0.28, z);
    r.rotation.set(hash(i, 41) * 0.6, hash(i, 42) * 3, hash(i, 43) * 0.4);
    r.castShadow = true; r.receiveShadow = true; root.add(r);
  });
  // grass tufts + tiny flowers as instanced scatter (NOINK)
  {
    const blade = new THREE.ConeGeometry(0.02, 0.16, 4); blade.translate(0, 0.08, 0);
    const grassMat = new THREE.MeshStandardMaterial({ color: "#5d8039", roughness: 1 });
    const N = 420;
    const im = new THREE.InstancedMesh(blade, grassMat, N);
    const o = new THREE.Object3D(); const col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const ang = hash(i, 51) * Math.PI * 2, rad = 1.2 + Math.pow(hash(i, 52), 1.6) * 13;
      const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad * 0.8 - 1.5;
      o.position.set(x, groundH(x, z), z);
      o.rotation.set((hash(i, 53) - 0.5) * 0.35, hash(i, 54) * 3, (hash(i, 55) - 0.5) * 0.35);
      const s = 0.5 + hash(i, 56) * 0.55; o.scale.set(s, s * (0.7 + hash(i, 57) * 0.6), s);
      o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      im.setColorAt(i, col.set(["#5d8039", "#6d9148", "#4c6c30", "#7fa353"][i % 4]));
    }
    im.receiveShadow = true; im.layers.set(NOINK); root.add(im);
    const fGeo = new THREE.SphereGeometry(0.026, 6, 5); fGeo.translate(0, 0.08, 0);
    const fMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.7 });
    const fm = new THREE.InstancedMesh(fGeo, fMat, 70);
    for (let i = 0; i < 70; i++) {
      const ang = hash(i, 61) * Math.PI * 2, rad = 1.0 + hash(i, 62) * 6;
      const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad * 0.7;
      o.position.set(x, groundH(x, z), z); o.rotation.set(0, 0, 0);
      const s = 0.6 + hash(i, 63) * 0.6; o.scale.setScalar(s); o.updateMatrix(); fm.setMatrixAt(i, o.matrix);
      fm.setColorAt(i, col.set(["#ffd94d", "#ffffff", "#ff9ec4"][i % 3]));
    }
    fm.layers.set(NOINK); root.add(fm);
  }

  // ---------- hero zone props (L4): crate + lantern, mug rock, picnic mat ----------
  const wood = woodTex();
  const crateMat = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.9 });
  const crate = new THREE.Group();
  const crateBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.62), crateMat);
  crateBox.position.y = 0.25; crateBox.castShadow = true; crateBox.receiveShadow = true; crate.add(crateBox);
  const crate2 = crate.clone(); crate2.position.y = 0.5; crate2.rotation.y = 0.4; crate.add(crate2);
  const cx = -1.12, cz = -0.75;
  put(crate, cx, cz, 0.35);
  const crateTopY = groundH(cx, cz) + 1.0;

  // lantern on the crate
  const lantern = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({ color: "#33383e", roughness: 0.55, metalness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: "#ffca7a", emissive: "#ff9a3c", emissiveIntensity: 0.25, roughness: 0.4, transparent: true, opacity: 0.92 });
  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 12), darkMetal); lBase.position.y = 0.025; lantern.add(lBase);
  const lGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.2, 12), glassMat); lGlass.position.y = 0.15; lantern.add(lGlass);
  const lTop = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.07, 12), darkMetal); lTop.position.y = 0.285; lantern.add(lTop);
  const lHandle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 6, 16, Math.PI), darkMetal); lHandle.position.y = 0.32; lantern.add(lHandle);
  lantern.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = true; });
  lantern.position.set(cx - 0.05, crateTopY, cz); root.add(lantern);
  lanternLight.position.set(cx - 0.05, crateTopY + 0.16, cz);
  const lanternHalo = makeHalo("#ffb45e", 1.15, 0.0); lanternHalo.position.copy(lanternLight.position); root.add(lanternHalo);

  // enamel mug on a flat rock, right-front of the hero
  const mugRock = new THREE.Mesh(rockGeo, rockMat);
  mugRock.scale.set(0.5, 0.3, 0.42); mugRock.position.set(0.98, groundH(0.98, 0.55) + 0.12, 0.55);
  mugRock.rotation.y = 0.7; mugRock.castShadow = true; mugRock.receiveShadow = true; root.add(mugRock);
  const mug = new THREE.Group();
  const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.09, 14), new THREE.MeshStandardMaterial({ color: "#c8402e", roughness: 0.35, metalness: 0.25 }));
  mugBody.position.y = 0.045; mug.add(mugBody);
  const mugTea = new THREE.Mesh(new THREE.CircleGeometry(0.048, 14), new THREE.MeshStandardMaterial({ color: "#5a3418", roughness: 0.25 }));
  mugTea.rotation.x = -Math.PI / 2; mugTea.position.y = 0.088; mug.add(mugTea);
  const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 14, Math.PI), mugBody.material as THREE.Material);
  mugHandle.position.set(0.058, 0.045, 0); mugHandle.rotation.z = -Math.PI / 2; mug.add(mugHandle);
  mug.position.set(0.92, groundH(0.98, 0.55) + 0.27, 0.5); root.add(mug);

  // woven mat under / beside the hero
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.15), new THREE.MeshStandardMaterial({ map: matTex(), roughness: 0.95 }));
  mat.rotation.x = -Math.PI / 2; mat.rotation.z = 0.22;
  mat.position.set(0.18, groundH(0.18, 0.85) + 0.02, 0.85); mat.receiveShadow = true; root.add(mat);

  // ---------- foreground framing (L5): big leaves near the opening camera + a hanging vine ----------
  const leafTex = leafCardTex();
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 });
  const fgLeafGeo = new THREE.PlaneGeometry(1.5, 2.25);
  const fgLeaves: THREE.Mesh[] = [];
  const addLeaf = (x: number, y: number, z: number, ry: number, rz: number, s = 1) => {
    const m = new THREE.Mesh(fgLeafGeo, leafMat);
    m.position.set(x, y, z); m.rotation.set(0.12, ry, rz); m.scale.setScalar(s);
    m.castShadow = true; root.add(m); fgLeaves.push(m); return m;
  };
  addLeaf(-2.15, 2.8, 7.2, 0.35, 0.5, 1.1);
  addLeaf(2.25, 3.0, 7.8, -0.3, -0.55, 1.2);
  addLeaf(-2.5, 1.5, 6.2, 0.5, 0.9, 0.85);
  addLeaf(2.55, 1.35, 6.5, -0.45, -0.95, 0.8);
  // vine hanging from the top-left tree into frame
  {
    const pts = [V(-2.4, 8.5, -6.2), V(-1.9, 6.0, -5.4), V(-1.55, 4.2, -4.6), V(-1.35, 3.1, -4.0)];
    const curve = new THREE.CatmullRomCurve3(pts);
    const vine = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.035, 6), barkMat);
    vine.castShadow = true; root.add(vine);
    for (let i = 0; i < 4; i++) {
      const p = curve.getPointAt(0.45 + i * 0.16);
      const lf = new THREE.Mesh(fgLeafGeo, leafMat);
      lf.scale.setScalar(0.32); lf.position.copy(p).add(V(0.1, -0.25, 0.05));
      lf.rotation.set(0.3, hash(i, 81) * 2, hash(i, 82) * 1.2 - 0.6); root.add(lf);
    }
  }

  // ---------- atmosphere: fog cards, sun beam, dust, fireflies, steam ----------
  const fogCards = [
    makeFogCard(70, 13, "#cfe0ee", 0.20, 1.3), makeFogCard(90, 18, "#cfe0ee", 0.26, 4.1), makeFogCard(45, 8, "#e8f0e2", 0.16, 7.7),
  ];
  fogCards[0].position.set(0, 4.5, -26); fogCards[1].position.set(-6, 7, -44); fogCards[2].position.set(3, 2.2, -12);
  if (!sceneLite) fogCards.forEach((f) => root.add(f));

  const beam = makeBeam(V(-4.5, 8.5, -13), V(1.2, 0.2, -1.5), 0.3, 0.95, "#ffc978", 0.0, { soft: 1.6, floor: 0.85, noise: 0.7, endFade: 0.45 });
  if (!sceneLite) root.add(beam);
  const beam2 = makeBeam(V(3.8, 7.5, -12), V(-0.8, 0.4, -2.5), 0.22, 0.75, "#ffc978", 0.0, { soft: 1.6, floor: 0.85, noise: 0.7, endFade: 0.45 });
  if (!sceneLite) root.add(beam2);

  const dust = new Particles({ count: 420, box: [V(-4, 0.3, -6), V(4, 4.2, 4)], vel: [0.05, 0.02, 0.01], jit: [0.03, 0.02, 0.03], size: 0.021, sizeJit: 0.5, color: "#ffdf9e", opacity: 0.5, mode: "dot", wobble: 0.22, additive: true, seed: 5, near: 1.2 });
  if (!sceneLite) root.add(dust.mesh);
  const fireflies = new Particles({ count: 140, box: [V(-5, 0.4, -7), V(5, 3.4, 3)], vel: [0, 0, 0], jit: [0.05, 0.03, 0.05], size: 0.035, sizeJit: 0.4, color: "#d8ff7a", opacity: 0, mode: "dot", wobble: 0.85, additive: true, seed: 12, flicker: 0.85, near: 1.0 });
  if (!sceneLite) root.add(fireflies.mesh);
  const steam = new Particles({ count: 24, box: [V(0.84, groundH(0.98, 0.55) + 0.38, 0.42), V(1.0, groundH(0.98, 0.55) + 0.85, 0.58)], vel: [0.01, 0.22, 0], jit: [0.02, 0, 0.02], size: 0.024, sizeJit: 0.4, color: "#ffffff", opacity: 0.18, mode: "dot", wobble: 0.3, additive: false, seed: 21, grow: 1.6, near: 0.4 });
  if (!sceneLite) root.add(steam.mesh);

  // ---------- distant birds (shot 1 story detail) ----------
  const birdMat = new THREE.MeshBasicMaterial({ color: "#22303e", side: THREE.DoubleSide });
  const birds: { g: THREE.Group; wl: THREE.Mesh; wr: THREE.Mesh; ph: number }[] = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const wgeo = new THREE.PlaneGeometry(0.7, 0.16); wgeo.translate(0.35, 0, 0);
    const wl = new THREE.Mesh(wgeo, birdMat); wl.layers.set(NOINK);
    const wr = new THREE.Mesh(wgeo, birdMat); wr.scale.x = -1; wr.layers.set(NOINK);
    g.add(wl, wr); root.add(g);
    birds.push({ g, wl, wr, ph: i * 1.7 });
  }

  // ---------- butterfly (daytime, shot 1-2) ----------
  const bGroup = new THREE.Group(); root.add(bGroup);
  const wingGeo = new THREE.CircleGeometry(0.09, 10); wingGeo.translate(0.09, 0, 0); wingGeo.scale(1, 0.72, 1);
  const wingMat2 = new THREE.MeshBasicMaterial({ color: "#2aa8e8", side: THREE.DoubleSide });
  const bwl = new THREE.Mesh(wingGeo, wingMat2); bwl.layers.set(NOINK);
  const bwr = new THREE.Mesh(wingGeo, wingMat2); bwr.scale.x = -1; bwr.layers.set(NOINK);
  const bpl = new THREE.Group(), bpr = new THREE.Group(); bpl.add(bwl); bpr.add(bwr); bGroup.add(bpl, bpr);

  const hero = new HeroRig(root, 1.5, 0.5);
  const heroPos = V(0, groundH(0, 0), 0);
  const scheme = blankScheme();
  const tmp = new THREE.Vector3();

  return {
    root, fog, bloom: { intensity: 0.55, threshold: 0.8, radius: 0.62 }, exposure: 1.06,
    update(t, cam, renderer) {
      const gt = start + t;
      const fr = clamp01(gt / SENJA_DURATION);
      sampleScheme(fr, scheme);
      const darkness = smoother((fr - 0.55) / 0.45);          // 0 day -> 1 dusk
      const golden = Math.sin(Math.min(1, fr / 0.85) * Math.PI); // peaks near sunset

      // sky + fog + lights follow the scheme
      (skyU.cTop.value as THREE.Color).copy(scheme.top);
      (skyU.cMid.value as THREE.Color).copy(scheme.mid);
      (skyU.cBot.value as THREE.Color).copy(scheme.bot);
      (skyU.cSun.value as THREE.Color).copy(scheme.sun);
      const sunDir = tmp.set(-0.2, scheme.sunElev, -1).normalize();
      (skyU.uSun.value as THREE.Vector3).copy(sunDir);
      skyU.uSunK.value = lerp(1.1, 2.2, golden) * (1 - darkness * 0.55);
      fog.color.copy(scheme.fog);
      fog.near = lerp(20, 11, darkness); fog.far = lerp(150, 85, darkness);
      hemi.color.copy(scheme.hemiSky); hemi.groundColor.copy(scheme.hemiGround); hemi.intensity = scheme.hemiI;
      sun.color.copy(scheme.key); sun.intensity = scheme.keyI;
      sun.position.copy(sunDir).multiplyScalar(55); sun.target.position.set(0, 0, -3);
      fill.intensity = lerp(1.15, 0.45, darkness);
      renderer.toneMappingExposure = lerp(1.08, 0.98, darkness);
      ridgeFarMat.color.copy(scheme.ridgeFar); ridgeMidMat.color.copy(scheme.ridgeMid); ridgeNearMat.color.copy(scheme.ridgeNear);
      starMat.opacity = smoother((fr - 0.78) / 0.22) * 0.9;

      // lantern wakes up as dusk falls
      const flick = 0.92 + 0.08 * Math.sin(gt * 13.7) * Math.sin(gt * 7.1 + 1.2);
      lanternLight.intensity = 16 * darkness * flick;
      glassMat.emissiveIntensity = 0.25 + 3.2 * darkness * flick;
      (lanternHalo.material as THREE.MeshBasicMaterial).opacity = 0.75 * darkness;
      lanternHalo.scale.setScalar(0.7 + 0.5 * darkness);

      // hero card grade: warm day -> amber dusk with a stronger rim
      CHAR.uCharTint.value.set(1.0, lerp(0.99, 0.96, darkness), lerp(0.92, 0.82, darkness));
      CHAR.uCharShade.value = lerp(0.92, 0.8, darkness);
      CHAR.uGrad.value = 0.06; CHAR.uBodyGrad.value = 0.16;
      CHAR.uSideTint.value.set(lerp(0.9, 1.0, darkness), lerp(0.96, 0.9, darkness), lerp(0.94, 0.78, darkness));
      RIM.uRimL.value.set(lerp(0.2, 0.85, golden), lerp(0.16, 0.38, golden), lerp(0.08, 0.08, golden));
      RIM.uRimR.value.set(lerp(0.1, 0.7, golden), lerp(0.08, 0.3, golden), lerp(0.05, 0.06, golden));
      RIM.uRimW.value = lerp(0.8, 1.25, golden);
      RIM.uTopTint.value.set(1.03, lerp(1.0, 0.94, darkness), lerp(0.94, 0.82, darkness));
      RIM.uBotTint.value.set(lerp(0.9, 0.82, darkness), lerp(0.92, 0.8, darkness), lerp(0.86, 0.74, darkness));

      // ---- camera per shot (always moving; vertical framing) ----
      let look = 0, arm = 0, tap = 0, expr: "grin" | "smile" | "smug" | "wow" | "focus" = "smile";
      if (shot === 1) {
        const k = 1 - Math.pow(1 - clamp01(t / 7.6), 2.2);
        cam.fov = lerp(54, 46, smooth(t / shotDur)); cam.near = 0.12; cam.far = 700; cam.updateProjectionMatrix();
        cam.position.set(lerp(-0.95, 0.35, k) + 0.05 * Math.sin(t * 0.9), lerp(1.5, 1.95, k) + 0.03 * Math.sin(t * 1.25 + 1), lerp(8.8, 4.9, k));
        tmp.set(lerp(-0.1, -0.05, k), lerp(1.95, 2.05, k), 0); cam.lookAt(tmp);
        cam.rotateZ(0.02 * Math.sin(t * 0.7));
        look = lerp(-0.72, -0.4, smooth(t / 2.5));
        arm = smooth((t - 1.1) / 0.8) * (1 - 0.4 * smooth((t - 6.2) / 1.6));
        expr = t < 1.1 ? "wow" : t < 5.5 ? "smile" : "grin";
      } else if (shot === 2) {
        const k = smoother(t / shotDur);
        cam.fov = lerp(47, 44, k); cam.near = 0.12; cam.far = 700; cam.updateProjectionMatrix();
        const ang = lerp(-0.42, 0.4, k);
        cam.position.set(Math.sin(ang) * 5.6, lerp(1.9, 2.25, k), Math.cos(ang) * 5.6);
        tmp.set(0, 1.7, 0); cam.lookAt(tmp);
        cam.rotateZ(0.028 * Math.sin(t * 0.6 + 2) - 0.015);
        look = lerp(-0.55, 0.55, smooth((t - 0.8) / 3.4));
        arm = 0.62 * smooth((t - 0.4) / 0.8) * (1 - 0.25 * smooth((t - 7.2) / 1.4));
        tap = 0.4 * smooth((t - 2.5) / 1.5);
        expr = t < 3.5 ? "smug" : "smile";
      } else {
        const k = smoother(t / shotDur);
        cam.fov = lerp(46, 41, k); cam.near = 0.12; cam.far = 700; cam.updateProjectionMatrix();
        cam.position.set(lerp(0.85, 0.3, k) + 0.04 * Math.sin(t * 0.8), lerp(2.15, 1.8, k), lerp(5.8, 3.9, k));
        tmp.set(0, lerp(1.62, 1.55, k), 0); cam.lookAt(tmp);
        cam.rotateZ(-0.02 * k + 0.012 * Math.sin(t * 0.55));
        look = lerp(0.55, 0.02, smooth(t / 1.3));
        arm = smooth(t / 0.7);
        tap = 0.3 * Math.sin(t * 2.2) * smooth(t / 1.5);
        expr = "grin";
      }

      // ---- hero (lip-sync from the voice: visemeAt(global t)) ----
      const { vis, amp } = visemeAt(gt);
      const tq = Math.round(t * 12.5) / 12.5;
      const blink = blinkAt(gt, 3, 1.1);
      hero.update(heroPos, cam, `sj${shot}_${tq.toFixed(2)}_${look.toFixed(2)}_${arm.toFixed(2)}_${tap.toFixed(1)}_${expr}_${vis}_${Math.round(amp * 8)}_${blink}`,
        (p) => drawWorldHero(p, { outfit: "jungle", t: tq, look, arm, tap, blink, expr, vis: amp > 0.06 ? vis : "_", light: -Math.PI * (0.7 - fr * 0.25) }));

      // ---- atmosphere motion ----
      for (const b of [beam, beam2]) {
        const m = b.material as THREE.ShaderMaterial;
        m.uniforms.uTime.value = gt; m.uniforms.uInt.value = 0.20 * golden * smooth(t / 1.2 + 0.2);
        m.uniforms.uFog.value.set(fog.near, fog.far);
      }
      fogCards.forEach((f) => {
        const m = f.material as THREE.ShaderMaterial;
        m.uniforms.uTime.value = gt;
        (m.uniforms.uColor.value as THREE.Color).copy(scheme.fog).lerp(_c1.set("#ffffff"), 0.25);
      });
      dust.set(gt, fog); dust.mat.uniforms.uOpacity.value = 0.5 * (1 - darkness * 0.75);
      fireflies.set(gt, fog); fireflies.mat.uniforms.uOpacity.value = 0.95 * darkness;
      steam.set(gt, fog); steam.mat.uniforms.uOpacity.value = 0.17 * (1 - darkness * 0.4);

      // birds cross shot 1 world-time, gone afterwards
      birds.forEach((b, i) => {
        const bx = -26 + gt * 2.1 + i * 2.6;
        b.g.position.set(bx, 10.5 - i * 1.3 + Math.sin(gt * 0.9 + b.ph) * 0.5, -34 - i * 3);
        b.g.visible = gt < 13;
        const flap = Math.sin(gt * 7 + b.ph) * 0.55;
        b.wl.rotation.z = flap; b.wr.rotation.z = -flap;
      });
      // butterfly loops in the light, settles away at dusk
      {
        const visB = 1 - smooth((fr - 0.62) / 0.12);
        bGroup.visible = visB > 0.02;
        const bt = gt * 0.55;
        bGroup.position.set(1.9 + Math.sin(bt * 1.3) * 0.9, 0, 1.9 + Math.cos(bt) * 0.8);
        bGroup.position.y = groundH(bGroup.position.x, bGroup.position.z) + 0.62 + Math.sin(bt * 2.9) * 0.22;
        bGroup.rotation.set(-0.35, Math.cos(bt * 1.3) > 0 ? 0.6 : -2.2, 0);
        const flap = 0.2 + 1.1 * Math.abs(Math.sin(gt * 11));
        bpl.rotation.y = flap; bpr.rotation.y = -flap;
        bGroup.scale.setScalar(Math.max(0.001, visB) * 0.85);
      }
      void _c2;
      return { focus: V(0, groundH(0, 0) + 1.55, 0), cInf: lerp(10, 13, darkness) };
    },
  };
}
