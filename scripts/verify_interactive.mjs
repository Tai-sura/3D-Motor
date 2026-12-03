import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const puppeteer = require('C:\\Users\\surat\\AppData\\Roaming\\npm\\node_modules\\hyperframes\\node_modules\\puppeteer-core');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const chromePath =
  'C:\\Users\\surat\\.cache\\hyperframes\\chrome\\chrome-headless-shell\\win64-158.0.8127.88\\chrome-headless-shell-win64\\chrome-headless-shell.exe';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ttf': 'font/ttf',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.json': 'application/json',
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = urlPath === '/' ? 'interactive.html' : urlPath.replace(/^\/+/, '');
  const fullPath = path.resolve(rootDir, rel);
  if (!fullPath.startsWith(rootDir) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(fullPath).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const url = `http://127.0.0.1:${port}/interactive.html`;

let browser;
try {
  browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto(url, { waitUntil: 'networkidle0', timeout: 45000 });
  await page.waitForFunction(() => window.__interactiveReady === true, { timeout: 45000 });
  await new Promise((r) => setTimeout(r, 600));

  // Verify WebGL canvas has real rendered content (not blank)
  const webglCheck = await page.evaluate(() => {
    const c = document.getElementById('canvas3d');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    const px = new Uint8Array(4);
    gl.readPixels(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return { w: c.width, h: c.height, centerRGBA: Array.from(px) };
  });

  // 1. Capture ZH desktop screenshot (Controls tab + Left hand)
  await page.screenshot({ path: path.join(rootDir, 'renders', 'qc_interactive_desktop_zh.png') });

  // 2. Switch to English, select 105° Swapped preset, then open 2D Cross-Section tab
  await page.click('#btnLang');
  await page.click('[data-preset="105"]');
  await page.click('[data-tab="diagram"]');
  await new Promise((r) => setTimeout(r, 450));
  await page.screenshot({ path: path.join(rootDir, 'renders', 'qc_interactive_desktop_en.png') });

  // 3. Quick sanity test on Quiz tab
  await page.click('[data-tab="quiz"]');
  await new Promise((r) => setTimeout(r, 150));
  const quizText = await page.$eval('#quizQuestion', (el) => el.textContent);

  console.log(JSON.stringify({
    ok: consoleErrors.length === 0 && pageErrors.length === 0,
    consoleErrors,
    pageErrors,
    webglCheck,
    quizSampleEN: quizText,
  }, null, 2));
} finally {
  if (browser) await browser.close();
  server.close();
}
