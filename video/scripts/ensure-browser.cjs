// Remotion normally downloads Chrome Headless Shell from storage.googleapis.com.
// In sandboxes without that host, use the npm-bundled Chromium (@sparticuz/chromium,
// pinned to 133.0.0 = the exact Chrome version Remotion 4.0.290 is tested with) instead.
// Prints the executable path; also extracts the bundled libnss3/libnspr4 libs (AL2023 tarball
// inside the npm package) to /tmp/al2023/lib — export LD_LIBRARY_PATH=/tmp/al2023/lib:/tmp.
const fs = require("fs"), os = require("os"), path = require("path"), zlib = require("zlib"), { execSync } = require("child_process");
(async () => {
  const chromium = require("@sparticuz/chromium");
  const exe = await chromium.executablePath();
  const libDir = "/tmp/al2023/lib";
  if (!fs.existsSync(path.join(libDir, "libnss3.so"))) {
    const br = path.join(__dirname, "..", "node_modules", "@sparticuz", "chromium", "bin", "al2023.tar.br");
    const tarPath = path.join(os.tmpdir(), "al2023.tar");
    fs.writeFileSync(tarPath, zlib.brotliDecompressSync(fs.readFileSync(br)));
    fs.mkdirSync("/tmp/al2023", { recursive: true });
    execSync(`tar -xf ${tarPath} -C /tmp/al2023`);
  }
  console.log(exe);
})().catch((e) => { console.error(e); process.exit(1); });
