// Direct frame renderer for the cartoon-world kit (sandbox harness).
// Remotion's seek+screenshot pipeline stalls with the npm-bundled full Chromium
// (~30 s/frame even for an empty scene), while direct WebGL+screenshot is ~0.1 s.
// This entry reuses the exact same world code and post stack as WorldScene.tsx
// (ink -> lens blur -> bloom -> ACES -> vignette), driven frame by frame instead.
import * as THREE from "three";
import { EffectComposer, EffectPass, RenderPass, BloomEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect, BlendFunction } from "postprocessing";
import { makeSenja, SENJA_SHOTS } from "../src/worlds/senja";
import { InkPass, noInkFallback, NOINK } from "../src/kit/ink";
import { LensBlur } from "../src/kit/lensblur";
import { faceHalos, World } from "../src/kit/worldsKit";
import { loadVisemes } from "../src/kit/voice";

type PostMode = "plain" | "lite" | "mid" | "full" | "full0" | "fullN" | "fullS";
const W = window.innerWidth, H = window.innerHeight;

const renderer = new THREE.WebGLRenderer({ antialias: false, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.style.position = "fixed"; renderer.domElement.style.inset = "0";
document.body.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(40, W / H, 0.15, 800);
camera.layers.enable(NOINK); // hero/sky/effects live on the NOINK layer (InkPass constructor does this in WorldScene)
let scene = new THREE.Scene();
let world: World | null = null;
let composer: EffectComposer | null = null;
let ink: InkPass | null = null;
let lens: LensBlur | null = null;
let mode: PostMode = "plain";
let shotStart = 0;
const fwd = new THREE.Vector3(), fpt = new THREE.Vector3();

// ---- captions (same cue logic as kit/Captions.tsx, drawn as SVG overlay) ----
type Cue = { text: string; a: number; b: number };
// ---- captions: karaoke style matched to the reference short (NAYSI) ----
// Whole sentence on screen: spoken words white, current word amber with a soft glow,
// upcoming words dimmed. Poppins SemiBold. Bottom-anchored block over a dark gradient zone.
type CapWord = { w: string; s: number; e: number };
type CapSent = { start: number; end: number; words: CapWord[] };
let SENT: CapSent[] = [];
const capCanvas = document.getElementById("cap2d") as HTMLCanvasElement | null;
const capCtx = capCanvas?.getContext("2d") ?? null;
const wmCanvas = document.getElementById("wm2d") as HTMLCanvasElement | null;
const wmCtx = wmCanvas?.getContext("2d") ?? null;
const AMBER = "#E8A93B";
let lastCap = "";
let capGrad: CanvasGradient | null = null;
let capGradH = 0;

function wrapLines(sent: CapSent, fontPx: number, maxW: number): { words: CapWord[]; width: number }[] {
  if (!capCtx) return [];
  capCtx.font = `600 ${fontPx}px Poppins, sans-serif`;
  const spaceW = capCtx.measureText(" ").width;
  const lines: { words: CapWord[]; width: number }[] = [];
  let cur: CapWord[] = [];
  let curW = 0;
  for (const wd of sent.words) {
    const ww = capCtx.measureText(wd.w).width;
    if (cur.length && curW + spaceW + ww > maxW) { lines.push({ words: cur, width: curW }); cur = []; curW = 0; }
    curW += (cur.length ? spaceW : 0) + ww;
    cur.push(wd);
  }
  if (cur.length) lines.push({ words: cur, width: curW });
  return lines;
}

function updateCaption(gt: number) {
  if (!capCtx || !capCanvas) return;
  const cw = renderer.domElement.width, ch = renderer.domElement.height;
  if (capCanvas.width !== cw || capCanvas.height !== ch) { capCanvas.width = cw; capCanvas.height = ch; capGrad = null; }
  let si = -1;
  for (let i = 0; i < SENT.length; i++) {
    const nextStart = i + 1 < SENT.length ? SENT[i + 1].start : SENT[i].end + 0.4;
    if (gt >= SENT[i].start && gt < nextStart) { si = i; break; }
  }
  let wi = -1;
  if (si >= 0) SENT[si].words.forEach((wd, i) => { if (gt >= wd.s && gt < wd.e) wi = i; });
  const key = si + ":" + wi;
  if (key === lastCap) return;
  lastCap = key;
  capCtx.clearRect(0, 0, cw, ch);
  if (si < 0) return;
  const sent = SENT[si];
  if (!capGrad || capGradH !== ch) {
    capGrad = capCtx.createLinearGradient(0, ch * 0.60, 0, ch);
    capGrad.addColorStop(0, "rgba(5,7,9,0)");
    capGrad.addColorStop(0.55, "rgba(5,7,9,0.55)");
    capGrad.addColorStop(1, "rgba(5,7,9,0.85)");
    capGradH = ch;
  }
  capCtx.fillStyle = capGrad;
  capCtx.fillRect(0, ch * 0.60, cw, ch * 0.40);
  const sc = cw / 1080;
  let fontPx = 60 * sc;
  let lines = wrapLines(sent, fontPx, cw * 0.92);
  for (const k of [0.92, 0.85, 0.78, 0.72]) {
    if (lines.length <= 3) break;
    fontPx = 60 * sc * k;
    lines = wrapLines(sent, fontPx, cw * 0.92);
  }
  const lh = fontPx * 1.38;
  const spaceW = capCtx.measureText(" ").width;
  capCtx.textAlign = "left";
  capCtx.textBaseline = "middle";
  const lastCenterY = ch * 0.825;
  lines.forEach((line, li) => {
    const y = lastCenterY - (lines.length - 1 - li) * lh;
    let x = (cw - line.width) / 2;
    for (const wd of line.words) {
      const spoken = gt >= wd.e;
      const current = !spoken && gt >= wd.s;
      if (current) { capCtx.shadowColor = AMBER; capCtx.shadowBlur = fontPx * 0.32; capCtx.fillStyle = AMBER; }
      else { capCtx.shadowBlur = 0; capCtx.fillStyle = spoken ? "#FFFFFF" : "rgba(255,255,255,0.40)"; }
      capCtx.fillText(wd.w, x, y);
      x += capCtx.measureText(wd.w).width + spaceW;
    }
  });
  capCtx.shadowBlur = 0;
}

// ---- channel watermark: amber square + name, top-left (reference branding style) ----
function drawWatermark() {
  if (!wmCtx || !wmCanvas) return;
  const cw = renderer.domElement.width, ch = renderer.domElement.height;
  if (wmCanvas.width !== cw || wmCanvas.height !== ch) { wmCanvas.width = cw; wmCanvas.height = ch; }
  wmCtx.clearRect(0, 0, cw, ch);
  const sc = cw / 1080;
  wmCtx.font = `600 ${23 * sc}px Poppins, sans-serif`;
  try { (wmCtx as unknown as { letterSpacing: string }).letterSpacing = `${2.5 * sc}px`; } catch { /* older canvas */ }
  wmCtx.textAlign = "left";
  wmCtx.textBaseline = "middle";
  wmCtx.shadowColor = "rgba(0,0,0,0.45)";
  wmCtx.shadowBlur = 6 * sc;
  wmCtx.shadowOffsetY = 1.5 * sc;
  const sq = 11 * sc, x0 = 28 * sc, y0 = 30 * sc;
  wmCtx.fillStyle = AMBER;
  wmCtx.beginPath();
  wmCtx.roundRect(x0, y0, sq, sq, 2.5 * sc);
  wmCtx.fill();
  wmCtx.fillStyle = "rgba(255,255,255,0.92)";
  wmCtx.fillText("JavaScript-28", x0 + sq + 13 * sc, y0 + sq / 2 + 1 * sc);
  wmCtx.shadowBlur = 0;
  wmCtx.shadowOffsetY = 0;
  try { (wmCtx as unknown as { letterSpacing: string }).letterSpacing = "0px"; } catch { /* noop */ }
}
async function init() {
  await loadVisemes("voice/visemes.json").catch(() => null);
  try {
    const ff = new FontFace("Poppins", "url(harness/fonts/Poppins-SemiBold.ttf)", { weight: "600" });
    document.fonts.add(ff);
    await Promise.race([ff.load(), new Promise((r) => setTimeout(r, 4000))]);
  } catch { /* fallback sans-serif */ }
  try {
    const j = await (await fetch("voice/sentences.json")).json();
    if (Array.isArray(j)) SENT = j;
  } catch { SENT = []; }
  (window as any).__ready = true;
}

(window as any).__setShot = (shot: number, m: PostMode) => {
  mode = m;
  shotStart = SENJA_SHOTS[shot - 1].start;
  scene = new THREE.Scene();
  world = makeSenja({ models: {}, tex: {}, heights: {} }, shot);
  scene.add(world.root);
  scene.fog = world.fog;
  ink = null; lens = null; composer = null;
  if (mode !== "plain") {
    composer = new EffectComposer(renderer, { multisampling: mode === "full" ? 4 : 0 });
    composer.addPass(new RenderPass(scene, camera)); // @react-three/postprocessing inserts this automatically in WorldScene
    if (mode === "full" || mode === "full0" || mode === "mid" || mode === "fullN" || mode === "fullS") {
      ink = new InkPass(scene, camera, { widthNear: 3.4, widthFar: 2.0, creaseScale: 0.55, strength: 0.85 });
      composer.addPass(ink);
    }
    if (mode === "full" || mode === "full0" || mode === "fullS") {
      lens = new LensBlur({ maxCoC: 20, nearScale: 1.25 });
      composer.addPass(new EffectPass(camera, lens.pre));
      composer.addPass(new EffectPass(camera, lens.main));
    }
    if (mode !== "lite") {
      const bloom = new BloomEffect({
        blendFunction: BlendFunction.ADD, intensity: world.bloom.intensity, luminanceThreshold: world.bloom.threshold,
        luminanceSmoothing: 0.25, mipmapBlur: true, levels: 5, radius: world.bloom.radius ?? 0.62,
      });
      composer.addPass(new EffectPass(camera, bloom));
    }
    composer.addPass(new EffectPass(camera, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })));
    composer.addPass(new EffectPass(camera, new VignetteEffect({ eskil: false, offset: 0.28, darkness: 0.34 })));
    composer.setSize(W, H);
  }
  drawWatermark();
  lastCap = "\u0001"; // force caption refresh
};

(window as any).__frame = (t: number) => {
  if (!world) return 0;
  const s = performance.now();
  scene.fog = world.fog;
  renderer.toneMappingExposure = world.exposure;
  const res = world.update(t, camera, renderer);
  camera.updateMatrixWorld();
  faceHalos(world.root, camera);
  if (ink) noInkFallback(world.root);
  if (lens) {
    camera.getWorldDirection(fwd);
    fpt.copy(res.focus);
    lens.focus = Math.max(0.5, fpt.sub(camera.position).dot(fwd));
    lens.cInf = res.cInf;
  }
  if (composer) composer.render(); else renderer.render(scene, camera);
  updateCaption(shotStart + t);
  return performance.now() - s;
};

init().catch((e) => { console.error(e); (window as any).__ready = true; });
