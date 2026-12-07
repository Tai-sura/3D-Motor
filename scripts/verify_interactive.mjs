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
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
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
const url = `http://127.0.0.1:${port}/index.html?capture=1`;

let browser;
try {
  browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const reqUrl = req.url();
    if (reqUrl.startsWith(`http://127.0.0.1:${port}/`) || reqUrl.startsWith('data:')) {
      req.continue();
    } else {
      // Abort external Google Fonts in offline sandbox cleanly
      req.abort();
    }
  });

  const consoleErrors = [];
  const pageErrors = [];
  const failedLocal = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!txt.includes('fonts.googleapis') && !txt.includes('net::ERR_FAILED')) {
        consoleErrors.push(txt);
      }
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', (res) => {
    if (res.url().startsWith(`http://127.0.0.1:${port}/`) && res.status() >= 400) {
      failedLocal.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.goto(url, { waitUntil: 'networkidle0', timeout: 45000 });
  await page.waitForFunction(() => window.__interactiveReady === true, { timeout: 45000 });
  await new Promise((r) => setTimeout(r, 700));

  // 1. WebGL rendered pixels check
  const webglCheck = await page.evaluate(() => {
    const c = document.getElementById('canvas3d');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    const px = new Uint8Array(4);
    gl.readPixels(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return { w: c.width, h: c.height, centerRGBA: Array.from(px) };
  });

  // 2. Check color text fix & dynamic coil name (multi -> single -> multi)
  await page.select('#partPicker', 'bField');
  const bDescZh = await page.$eval('#partDesc', (el) => el.textContent);
  await page.select('#partPicker', 'coil');
  const coilMultiZh = await page.$eval('#partName', (el) => el.textContent);
  await page.click('#btnSingleTurn');
  const coilSingleZh = await page.$eval('#partName', (el) => el.textContent);
  await page.click('#btnMultiTurn');
  await page.click('#btnCloseInspector');

  // 3. Check 4x torque scaling at 0 deg & B=0 / Circuit Open physics switches
  await page.click('[data-preset="0"]');
  const tauMulti = await page.$eval('#valTorque', (el) => el.textContent);
  await page.click('#btnSingleTurn');
  const tauSingle = await page.$eval('#valTorque', (el) => el.textContent);
  await page.click('#btnMultiTurn');
  await page.click('#btnToggleMagnet');
  const tauNoB = await page.$eval('#valTorque', (el) => el.textContent);
  await page.click('#btnToggleMagnet');
  await page.click('#btnToggleCircuit');
  const curOpen = await page.$eval('#valCurrent', (el) => el.textContent);
  await page.click('#btnToggleCircuit');

  // 4. Check angle consistency, inertia strictly at 90 gap, AND animated current flow toggle
  await page.click('[data-preset="90"]');
  const at90 = await page.evaluate(() => ({
    hud: document.getElementById('valAngle').textContent,
    slider: document.getElementById('angleNum').textContent,
    inertia: window.__dcMotorDebug.getMotorFlags()?.inertiaVisible,
    coilFlow: window.__dcMotorDebug.getMotorFlags()?.coilFlowVisible,
    extFlow: window.__dcMotorDebug.getMotorFlags()?.extFlowVisible,
  }));
  await page.click('[data-preset="105"]');
  const phaseStart = await page.evaluate(() => window.__dcMotorDebug.getState().flowPhase);
  await new Promise((r) => setTimeout(r, 250));
  const phaseEnd = await page.evaluate(() => window.__dcMotorDebug.getState().flowPhase);
  await page.click('#btnToggleFlow');
  const flowBtnPressedOff = await page.$eval('#btnToggleFlow', (el) => el.getAttribute('aria-pressed'));
  const phaseStoppedA = await page.evaluate(() => window.__dcMotorDebug.getState().flowPhase);
  await new Promise((r) => setTimeout(r, 180));
  const phaseStoppedB = await page.evaluate(() => window.__dcMotorDebug.getState().flowPhase);
  await page.click('#btnToggleFlow');
  const flowBtnPressedOn = await page.$eval('#btnToggleFlow', (el) => el.getAttribute('aria-pressed'));
  const at105 = await page.evaluate(() => ({
    hud: document.getElementById('valAngle').textContent,
    slider: document.getElementById('angleNum').textContent,
    inertia: window.__dcMotorDebug.getMotorFlags()?.inertiaVisible,
    coilFlow: window.__dcMotorDebug.getMotorFlags()?.coilFlowVisible,
    extFlow: window.__dcMotorDebug.getMotorFlags()?.extFlowVisible,
  }));

  await page.evaluate(() => window.__dcMotorDebug.setAngle(18));
  await new Promise((r) => setTimeout(r, 300));
  await page.screenshot({ path: path.join(rootDir, 'renders', 'qc_interactive_desktop_zh.png') });

  // 5. Switch to EN, verify html lang, title, tab text, persistence on reload
  await page.click('#btnLangEn');
  await page.click('[data-preset="105"]');
  await page.click('[data-tab="diagram"]');
  await new Promise((r) => setTimeout(r, 400));
  const enCheck = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    title: document.title,
    tabDiagram: document.getElementById('tab-diagram').textContent,
  }));
  await page.screenshot({ path: path.join(rootDir, 'renders', 'qc_interactive_desktop_en.png') });

  // 6. Reload & verify language persisted as 'en'
  await page.reload({ waitUntil: 'networkidle0', timeout: 45000 });
  await page.waitForFunction(() => window.__interactiveReady === true, { timeout: 45000 });
  const persistedLang = await page.evaluate(() => document.documentElement.lang);

  // 7. Quiz end UX check (Q1 -> Q5 -> Finish -> Summary card)
  await page.click('[data-tab="quiz"]');
  for (let i = 0; i < 4; i++) await page.click('#btnQuizNext');
  const q5NextLabelBeforeFinish = await page.$eval('#btnQuizNext', (el) => el.textContent);
  await page.click('#btnQuizNext');
  const summaryVisible = await page.evaluate(() => !document.getElementById('quizSummary').classList.contains('hidden'));

  // 8. No-Commutator dynamic double-helix leads verification at 90°, 218°, and 300°
  await page.click('[data-tab="controls"]');
  await page.click('#btnNoComm');
  await page.click('[data-preset="90"]');
  await new Promise((r) => setTimeout(r, 250));
  await page.screenshot({ path: path.join(rootDir, 'renders', 'qc_nocomm_90.png') });
  await page.evaluate(() => window.__dcMotorDebug.setAngle(218));
  await page.click('[data-hand="left"]');
  await new Promise((r) => setTimeout(r, 250));
  await page.screenshot({ path: path.join(rootDir, 'renders', 'qc_nocomm_218.png') });
  await page.evaluate(() => window.__dcMotorDebug.setAngle(300));
  await new Promise((r) => setTimeout(r, 250));
  await page.screenshot({ path: path.join(rootDir, 'renders', 'qc_nocomm_300.png') });
  await page.click('#btnRevBat');
  await page.click('#btnToggleCircuit');
  await page.click('#btnToggleCircuit');
  await page.click('#btnRevBat');
  await page.click('#btnSplitRing');

  // 9. Mobile viewport screenshot check
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await page.click('#btnLangZh');
  await page.click('[data-tab="controls"]');
  await new Promise((r) => setTimeout(r, 350));
  await page.screenshot({ path: path.join(rootDir, 'renders', 'qc_interactive_mobile_zh.png') });

  const assertions = {
    bDescFixed: bDescZh.includes('青藍') && !bDescZh.includes('綠色'),
    coilNameDynamic: coilMultiZh.includes('4-Turn') && coilSingleZh.includes('1-Turn'),
    torque4x: tauMulti.startsWith('+4.00') && tauSingle.startsWith('+1.00'),
    physicsSwitches: tauNoB.startsWith('0.00') && curOpen.includes('I = 0'),
    angleAndInertiaFixed:
      at90.hud === '90°' &&
      at90.slider === '90°' &&
      at90.inertia === true &&
      at105.hud === '105°' &&
      at105.slider === '105°' &&
      at105.inertia === false,
    i18nAndPersist: enCheck.lang === 'en' && enCheck.tabDiagram.includes('Torque') && persistedLang === 'en',
    quizSummaryWorks: q5NextLabelBeforeFinish.includes('Finish') && summaryVisible === true,
    currentFlowAnimatedAndToggle:
      at90.coilFlow === false &&
      at90.extFlow === false &&
      at105.coilFlow === true &&
      at105.extFlow === true &&
      phaseEnd !== phaseStart &&
      flowBtnPressedOff === 'false' &&
      phaseStoppedA === phaseStoppedB &&
      flowBtnPressedOn === 'true',
  };

  const allPassed =
    consoleErrors.length === 0 &&
    pageErrors.length === 0 &&
    failedLocal.length === 0 &&
    webglCheck.centerRGBA.some((v) => v > 0) &&
    Object.values(assertions).every(Boolean);

  console.log(
    JSON.stringify(
      {
        ok: allPassed,
        consoleErrors,
        pageErrors,
        failedLocal,
        webglCheck,
        assertions,
        samples: { tauMulti, tauSingle, tauNoB, at90, at105, enCheck, q5NextLabelBeforeFinish },
      },
      null,
      2
    )
  );
  if (!allPassed) process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.close();
}
