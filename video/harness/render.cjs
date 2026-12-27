// Direct frame renderer driver (see entry.ts for why this bypasses Remotion's seek pipeline
// in the sandbox). Renders PNG frames per shot into out/frames/<post>/s<shot>-f<frame>.png.
// Usage: node harness/render.cjs [--post=full|mid|lite|plain] [--width=720] [--shots=1,2,3]
//        [--frames=0-99] (local frame range per shot) [--out=out/frames/full] [--fresh]
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), zlib = require("zlib");
const { execSync } = require("child_process");

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? "true"];
}));
const POST = args.post || "full";
const WIDTH = parseInt(args.width || "720", 10);
const HEIGHT = Math.round((WIDTH * 1920) / 1080);
const SHOTS = (args.shots || "1,2,3").split(",").map(Number);
const OUT = args.out || path.join("out", "frames", POST);
const [f0, f1] = (args.frames || "0-9999").split("-").map(Number);
const SHOT_FRAMES = { 1: 277, 2: 326, 3: 361 }; // keep in sync with src/worlds/senja.ts (or pass --frames)

async function ensureBrowser() {
  const chromium = require("@sparticuz/chromium");
  const exe = await chromium.executablePath();
  const lib = "/tmp/al2023/lib/libnss3.so";
  if (!fs.existsSync(lib)) {
    const br = path.join(__dirname, "..", "node_modules", "@sparticuz", "chromium", "bin", "al2023.tar.br");
    const tarPath = path.join(os.tmpdir(), "al2023-harness.tar");
    fs.writeFileSync(tarPath, zlib.brotliDecompressSync(fs.readFileSync(br)));
    fs.mkdirSync("/tmp/al2023", { recursive: true });
    execSync(`tar -xf ${tarPath} -C /tmp/al2023`);
  }
  process.env.LD_LIBRARY_PATH = "/tmp/al2023/lib:/tmp:" + (process.env.LD_LIBRARY_PATH || "");
  return exe;
}

function startServer() {
  const root = path.join(__dirname, "..");
  const mime = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png" };
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (p === "/") p = "/harness/page.html";
    let file = null;
    if (p === "/bundle.js") file = path.join(__dirname, "bundle.js");
    else if (p.startsWith("/voice/")) file = path.join(root, "public", p);
    else if (p === "/words.json") file = path.join(root, "public", "words.json");
    else if (p.startsWith("/harness/")) file = path.join(root, p);
    if (!file || !fs.existsSync(file)) { res.writeHead(404); return res.end("not found: " + p); }
    res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(0, "127.0.0.1", () => r(server)));
}

(async () => {
  const exe = process.env.CHROME_PATH || (await ensureBrowser());
  const puppeteer = require("puppeteer-core");
  fs.mkdirSync(OUT, { recursive: true });
  const server = await startServer();
  const port = server.address().port;
  const browser = await puppeteer.launch({
    executablePath: exe,
    args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--font-render-hinting=none", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: WIDTH, height: HEIGHT });
  page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log("PAGE", m.type(), m.text().slice(0, 200)); });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "load", timeout: 120000 });
  await page.waitForFunction("window.__ready===true", { timeout: 120000 });
  console.log(`browser ready ${WIDTH}x${HEIGHT} post=${POST}`);
  for (const shot of SHOTS) {
    const tShot = Date.now();
    await page.evaluate((s, m) => window.__setShot(s, m), shot, POST);
    const last = Math.min(SHOT_FRAMES[shot] - 1, f1);
    let done = 0, skipped = 0;
    for (let f = f0; f <= last; f++) {
      const file = path.join(OUT, `s${shot}-f${String(f).padStart(4, "0")}.png`);
      if (fs.existsSync(file) && !args.fresh) { skipped++; continue; }
      await page.evaluate((t) => window.__frame(t), f / 25);
      // force 2 compositor frames so the 2D caption overlay paints before the shot (headless-old lags one frame)
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await page.screenshot({ path: file, type: "png" });
      done++;
      if (done % 25 === 0) {
        const el = (Date.now() - tShot) / 1000;
        console.log(`s${shot} frame ${f} (+${done}) ${el.toFixed(1)}s elapsed`);
      }
    }
    console.log(`shot ${shot}: ${done} rendered, ${skipped} skipped, ${((Date.now() - tShot) / 1000).toFixed(1)}s`);
  }
  await browser.close();
  server.close();
  console.log("DONE", OUT);
})().catch((e) => { console.error(e); process.exit(1); });
