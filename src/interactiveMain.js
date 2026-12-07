import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { computeMotorState } from './motorPhysics.js';
import { DCMotor3D } from './motorScene3d.js';
import { loadFlemingLeftHandTemplate, FlemingLeftHandRig } from './flemingHand.js';
import { drawCrossSectionAndTorque } from './crossSection2d.js';
import { I18N, PART_INFO, QUIZ_QUESTIONS } from './i18n.js';

const STORAGE_LANG_KEY = 'dc-motor-lab-lang';
const STORAGE_QUIZ_KEY = 'dc-motor-lab-quiz';
const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const isCaptureMode = new URLSearchParams(window.location.search).get('capture') === '1';

function readSavedLang() {
  try {
    const saved = localStorage.getItem(STORAGE_LANG_KEY);
    return saved === 'en' || saved === 'zh' ? saved : 'zh';
  } catch {
    return 'zh';
  }
}

function readSavedQuiz() {
  try {
    const raw = localStorage.getItem(STORAGE_QUIZ_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

const DEFAULT_STATE = {
  lang: readSavedLang(),
  activeTab: 'controls',
  thetaDeg: 18,
  omegaDegPerSec: 0,
  playing: false,
  speedScale: 0.5,
  hasCommutator: true,
  multiTurn: true,
  batteryReversed: false,
  polesSwapped: false,
  magnetEnabled: true,
  circuitClosed: true,
  showBField: true,
  showForces: true,
  animateCurrent: !prefersReducedMotion,
  flowPhase: 0,
  showEye: false,
  ecoMode: false,
  handMode: 'left', // 'none' | 'left' | 'right' | 'both'
  selectedPart: null,
  currentView: '3d', // '3d' | 'eye' | 'commutator'
  tipDismissed: false,
  gapKickActive: false,
};

const savedQuiz = readSavedQuiz();
const appState = {
  ...DEFAULT_STATE,
  quizQueue: Array.isArray(savedQuiz?.quizQueue) && savedQuiz.quizQueue.length
    ? savedQuiz.quizQueue
    : QUIZ_QUESTIONS.map((_, i) => i),
  quizCursor: Number.isInteger(savedQuiz?.quizCursor) ? savedQuiz.quizCursor : 0,
  quizAnswers: savedQuiz?.quizAnswers && typeof savedQuiz.quizAnswers === 'object' ? savedQuiz.quizAnswers : {},
  quizShowSummary: Boolean(savedQuiz?.quizShowSummary),
  quizAutoSync: savedQuiz?.quizAutoSync !== false,
};

function saveQuizState() {
  try {
    localStorage.setItem(
      STORAGE_QUIZ_KEY,
      JSON.stringify({
        quizQueue: appState.quizQueue,
        quizCursor: appState.quizCursor,
        quizAnswers: appState.quizAnswers,
        quizShowSummary: appState.quizShowSummary,
        quizAutoSync: appState.quizAutoSync,
      })
    );
  } catch {
    // ignore storage failures in private browsing
  }
}

// ============================================================================
// 1. THREE.JS INTERACTIVE VIEWPORT SETUP (WITH WEBGL FALLBACK + DEMAND RENDER)
// ============================================================================
const viewport = document.getElementById('viewport');
const canvas3d = document.getElementById('canvas3d');
const webglFallback = document.getElementById('webglFallback');

let webglAvailable = true;
let renderer = null;
let scene = null;
let camera = null;
let controls = null;
let keyLight = null;
let rimLight = null;
let hemiLight = null;
let motor = null;
let handLeft = null;
let handRight = null;
let lastPhys = null;
let needsRender = true;
let tabHidden = document.hidden;

function markDirty() {
  needsRender = true;
}

try {
  renderer = new THREE.WebGLRenderer({
    canvas: canvas3d,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: isCaptureMode,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x111926);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  pmrem.dispose();

  camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);
  camera.position.set(2.4, 2.35, 5.1);

  controls = new OrbitControls(camera, canvas3d);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.target.set(0, 0.1, 0.15);
  controls.minDistance = 2.0;
  controls.maxDistance = 12.0;
  controls.maxPolarAngle = Math.PI * 0.85;
  controls.addEventListener('change', markDirty);

  hemiLight = new THREE.HemisphereLight(0xfff8ee, 0x334155, 0.95);
  keyLight = new THREE.DirectionalLight(0xfff7ed, 2.1);
  keyLight.position.set(4.2, 6.2, 5.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -4;
  keyLight.shadow.camera.right = 4;
  keyLight.shadow.camera.top = 4;
  keyLight.shadow.camera.bottom = -4;
  rimLight = new THREE.DirectionalLight(0x93c5fd, 0.9);
  rimLight.position.set(-4.5, 3.0, -4.0);
  scene.add(hemiLight, keyLight, rimLight);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36),
    new THREE.MeshStandardMaterial({ color: 0x161f2e, roughness: 0.86, metalness: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.65;
  floor.receiveShadow = true;
  scene.add(floor);

  motor = new DCMotor3D();
  scene.add(motor.group);
} catch (err) {
  console.warn('WebGL unavailable, falling back to 2D diagram mode:', err);
  webglAvailable = false;
  canvas3d.classList.add('hidden');
  webglFallback.classList.remove('hidden');
  appState.activeTab = 'diagram';
}

// ============================================================================
// 2. CAMERA PRESETS & SMOOTH FLY-TO
// ============================================================================
const camAnim = {
  active: false,
  startPos: new THREE.Vector3(),
  endPos: new THREE.Vector3(),
  startTarget: new THREE.Vector3(),
  endTarget: new THREE.Vector3(),
  t: 0,
};

function flyToCamera(pos, target, viewKey = null) {
  if (viewKey) appState.currentView = viewKey;
  updateClickTipVisibility();
  if (!webglAvailable || !camera || !controls) return;
  if (prefersReducedMotion) {
    camera.position.set(pos[0], pos[1], pos[2]);
    controls.target.set(target[0], target[1], target[2]);
    controls.update();
    camAnim.active = false;
    markDirty();
    return;
  }
  camAnim.active = true;
  camAnim.startPos.copy(camera.position);
  camAnim.endPos.set(pos[0], pos[1], pos[2]);
  camAnim.startTarget.copy(controls.target);
  camAnim.endTarget.set(target[0], target[1], target[2]);
  camAnim.t = 0;
  markDirty();
}

const VIEW_PRESETS = {
  '3d': { pos: [2.4, 2.35, 5.1], target: [0, 0.1, 0.15] },
  eye: { pos: [0, 0.05, 6.2], target: [0, 0.05, 0] },
  commutator: { pos: [0.65, 0.52, 2.95], target: [0, -0.05, 1.44] },
};

// ============================================================================
// 3. CLICK-TO-INSPECT RAYCASTER (VISIBLE-ONLY + FOREGROUND PRIORITY)
// ============================================================================
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = { x: 0, y: 0 };

const PRIORITY_PARTS = new Set(['brushes', 'gap', 'commutatorRed', 'commutatorBlue', 'battery', 'forceArrow', 'bField', 'coil']);

function pickBestHit(hits) {
  if (!hits.length) return null;
  const minDist = hits[0].distance;
  for (const h of hits) {
    if (h.distance - minDist > 0.45) break;
    const pid = h.object.userData?.partId;
    if (pid && PRIORITY_PARTS.has(pid)) return pid;
  }
  return hits[0].object.userData?.partId || null;
}

canvas3d.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY };
});

canvas3d.addEventListener('pointerup', (e) => {
  if (!webglAvailable || !motor || !camera) return;
  const moveDist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  if (moveDist > 6) return;

  const rect = canvas3d.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const visibleMeshes = motor.getVisibleClickableMeshes();
  const hits = raycaster.intersectObjects(visibleMeshes, false);
  if (hits.length > 0) {
    const partId = pickBestHit(hits);
    if (partId) showPartInspector(partId);
  }
});

// ============================================================================
// 4. DOM REFS & UI HELPERS
// ============================================================================
const elAngleVal = document.getElementById('valAngle');
const elTorqueVal = document.getElementById('valTorque');
const elCurrentVal = document.getElementById('valCurrent');
const elStatusBox = document.getElementById('liveStatusBox');
const elFormulaCond = document.getElementById('formulaCondBox');
const elAngleSlider = document.getElementById('angleSlider');
const elAngleNum = document.getElementById('angleNum');
const elCrossCanvas = document.getElementById('crossSectionCanvas');
const elInspector = document.getElementById('partInspector');
const elPartPicker = document.getElementById('partPicker');
const elClickTipBox = document.getElementById('clickTipBox');
const elGlossaryTable = document.getElementById('glossaryTable');

const PART_PICKER_ORDER = [
  'magnetN',
  'magnetS',
  'magnetYoke',
  'bField',
  'coil',
  'forceArrow',
  'commutatorRed',
  'commutatorBlue',
  'gap',
  'brushes',
  'battery',
];

function getInspectorInfo(partId) {
  const key = partId === 'coil' && !appState.multiTurn ? 'coilSingle' : partId;
  return PART_INFO[key]?.[appState.lang] || null;
}

function showPartInspector(partId) {
  appState.selectedPart = partId;
  const info = getInspectorInfo(partId);
  if (!info) return;
  document.getElementById('partName').textContent = info.name;
  document.getElementById('partDesc').textContent = info.desc;
  elInspector.classList.remove('hidden');
  elPartPicker.value = partId;
}

function populatePartPicker() {
  const t = I18N[appState.lang];
  const prev = elPartPicker.value;
  elPartPicker.innerHTML = '';
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = t.partPickerPlaceholder;
  elPartPicker.appendChild(placeholder);
  for (const pid of PART_PICKER_ORDER) {
    const info = getInspectorInfo(pid);
    if (!info) continue;
    const opt = document.createElement('option');
    opt.value = pid;
    opt.textContent = info.name;
    elPartPicker.appendChild(opt);
  }
  elPartPicker.value = appState.selectedPart || prev || '';
}

function populateGlossary() {
  const t = I18N[appState.lang];
  elGlossaryTable.innerHTML = '';
  for (const [zhTerm, enTerm, def] of t.glossaryRows) {
    const tr = document.createElement('tr');
    const td1 = document.createElement('td');
    td1.textContent = zhTerm;
    const td2 = document.createElement('td');
    td2.textContent = enTerm;
    const td3 = document.createElement('td');
    td3.textContent = def;
    tr.append(td1, td2, td3);
    elGlossaryTable.appendChild(tr);
  }
}

function updateClickTipVisibility() {
  const hide = appState.tipDismissed || appState.currentView === 'commutator';
  elClickTipBox.classList.toggle('hidden', hide);
}

// ============================================================================
// 5. SYNCHRONIZED PHYSICS -> 3D -> HANDS -> HUD -> 2D DIAGRAM
// ============================================================================
function normalizeDeg(deg) {
  const d = Math.round(((deg % 360) + 360) % 360);
  return d === 360 ? 0 : d;
}

function syncScene() {
  const thetaRad = (appState.thetaDeg * Math.PI) / 180;
  const phys = computeMotorState({
    thetaRad,
    hasCommutator: appState.hasCommutator,
    multiTurn: appState.multiTurn,
    batteryReversed: appState.batteryReversed,
    polesSwapped: appState.polesSwapped,
    magnetEnabled: appState.magnetEnabled,
    circuitClosed: appState.circuitClosed,
  });
  lastPhys = phys;

  if (!phys.inGap) appState.gapKickActive = false;

  if (webglAvailable && motor) {
    motor.applyState(phys, {
      hasCommutator: appState.hasCommutator,
      multiTurn: appState.multiTurn,
      showForces: appState.showForces,
      showBField: appState.showBField,
      showEye: appState.showEye,
      showInertia: phys.inGap,
      batteryReversed: appState.batteryReversed,
      polesSwapped: appState.polesSwapped,
      magnetEnabled: appState.magnetEnabled,
      circuitClosed: appState.circuitClosed,
      flowPhase: appState.flowPhase,
      assemblyMix: 1.0,
    });
  }

  // Sync Realistic Left Hands
  const xA = -0.78 * Math.cos(thetaRad);
  const yA = 0.78 * Math.sin(thetaRad);
  const xB = -xA;
  const yB = -yA;
  const bVec = new THREE.Vector3(appState.polesSwapped ? -1 : 1, 0, 0);

  if (handLeft) {
    const showL =
      (appState.handMode === 'left' || appState.handMode === 'both') &&
      appState.magnetEnabled &&
      appState.circuitClosed &&
      phys.iA !== 0 &&
      phys.fAy !== 0;
    handLeft.group.visible = showL;
    if (showL) {
      handLeft.group.position.set(xA * 1.26, yA * 1.26, 1.56);
      handLeft.group.scale.setScalar(0.92);
      handLeft.orientTo(
        bVec,
        new THREE.Vector3(0, 0, phys.iA > 0 ? 1 : -1),
        new THREE.Vector3(0, phys.fAy > 0 ? 1 : -1, 0)
      );
      handLeft.setVectorsVisible({
        B: appState.showBField && appState.magnetEnabled,
        F: appState.showForces,
        I: appState.circuitClosed && phys.iA !== 0,
      });
    }
  }
  if (handRight) {
    const showR =
      (appState.handMode === 'right' || appState.handMode === 'both') &&
      appState.magnetEnabled &&
      appState.circuitClosed &&
      phys.iB !== 0 &&
      phys.fBy !== 0;
    handRight.group.visible = showR;
    if (showR) {
      handRight.group.position.set(xB * 1.26, yB * 1.26, 1.56);
      handRight.group.scale.setScalar(0.92);
      handRight.orientTo(
        bVec,
        new THREE.Vector3(0, 0, phys.iB > 0 ? 1 : -1),
        new THREE.Vector3(0, phys.fBy > 0 ? 1 : -1, 0)
      );
      handRight.setVectorsVisible({
        B: appState.showBField && appState.magnetEnabled,
        F: appState.showForces,
        I: appState.circuitClosed && phys.iB !== 0,
      });
    }
  }

  // Update HUD Telemetry (strictly unified 0..359 deg + localized labels & relative unit)
  const t = I18N[appState.lang];
  const dispDeg = normalizeDeg(appState.thetaDeg);
  elAngleVal.textContent = `${dispDeg}°`;
  elAngleSlider.value = String(dispDeg);
  elAngleNum.textContent = `${dispDeg}°`;

  const signStr = phys.torqueCW > 0.01 ? '+' : phys.torqueCW < -0.01 ? '-' : '';
  elTorqueVal.textContent = `${signStr}${phys.torqueMag.toFixed(2)} ${t.torqueUnit}`;

  if (!appState.circuitClosed) {
    elCurrentVal.textContent = t.hudSwitchOpen;
  } else if (phys.inGap) {
    elCurrentVal.textContent = t.hudGapOpen;
  } else {
    elCurrentVal.textContent = phys.iA > 0 ? t.hudCurrentAOutBIn : t.hudCurrentAInBOut;
  }

  // Update Live Status Banner & Formula Condition
  if (!appState.magnetEnabled) {
    elStatusBox.className = 'status-banner status-off';
    elStatusBox.textContent = t.statusNoB;
    elFormulaCond.className = 'formula-cond warn';
    elFormulaCond.textContent = t.formulaCondNoB;
  } else if (!appState.circuitClosed) {
    elStatusBox.className = 'status-banner status-off';
    elStatusBox.textContent = t.statusCircuitOpen;
    elFormulaCond.className = 'formula-cond warn';
    elFormulaCond.textContent = t.formulaCondSwitchOpen;
  } else if (phys.inGap) {
    elStatusBox.className = 'status-banner status-gap';
    elStatusBox.textContent = appState.gapKickActive ? `${t.statusGap} ${t.statusGapKickNote}` : t.statusGap;
    elFormulaCond.className = 'formula-cond warn';
    elFormulaCond.textContent = t.formulaCondGap;
  } else if (!appState.hasCommutator && Math.cos(thetaRad) < 0) {
    elStatusBox.className = 'status-banner status-err';
    elStatusBox.textContent =
      dispDeg > 150 && dispDeg < 345 ? `${t.statusBrake} ${t.statusTwistNote}` : t.statusBrake;
    elFormulaCond.className = 'formula-cond';
    elFormulaCond.textContent = t.formulaCondActive;
  } else if (phys.swapped) {
    elStatusBox.className = 'status-banner status-swap';
    elStatusBox.textContent = t.statusSwapped;
    elFormulaCond.className = 'formula-cond';
    elFormulaCond.textContent = t.formulaCondActive;
  } else {
    elStatusBox.className = 'status-banner status-ok';
    const expectedSign = appState.batteryReversed ^ appState.polesSwapped ? -1 : 1;
    if (expectedSign > 0) {
      elStatusBox.textContent = appState.playing ? t.statusCW : t.statusCWPaused;
    } else {
      elStatusBox.textContent = appState.playing ? t.statusCCW : t.statusCCWPaused;
    }
    elFormulaCond.className = 'formula-cond';
    elFormulaCond.textContent = t.formulaCondActive;
  }

  // Draw synchronized 2D Canvas
  drawCrossSectionAndTorque(elCrossCanvas, phys, {
    hasCommutator: appState.hasCommutator,
    multiTurn: appState.multiTurn,
    batteryReversed: appState.batteryReversed,
    polesSwapped: appState.polesSwapped,
    magnetEnabled: appState.magnetEnabled,
    circuitClosed: appState.circuitClosed,
    showBField: appState.showBField,
    showForces: appState.showForces,
    flowPhase: appState.flowPhase,
    animateCurrent: appState.animateCurrent,
    lang: appState.lang,
  });

  markDirty();
}

// ============================================================================
// 6. BILINGUAL UI & TRANSLATIONS
// ============================================================================
function setButtonToggleState(id, active) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.toggle('active', active);
  el.setAttribute('aria-pressed', String(active));
}

function applyTranslations() {
  const t = I18N[appState.lang];
  document.documentElement.lang = appState.lang === 'zh' ? 'zh-HK' : 'en';
  document.title = t.pageTitle;

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (t[key] !== undefined) el.textContent = t[key];
  });

  const btnLangZh = document.getElementById('btnLangZh');
  const btnLangEn = document.getElementById('btnLangEn');
  btnLangZh.classList.toggle('active', appState.lang === 'zh');
  btnLangZh.setAttribute('aria-pressed', String(appState.lang === 'zh'));
  btnLangEn.classList.toggle('active', appState.lang === 'en');
  btnLangEn.setAttribute('aria-pressed', String(appState.lang === 'en'));

  const btnPlay = document.getElementById('btnPlay');
  btnPlay.textContent = appState.playing ? t.pause : t.play;
  btnPlay.setAttribute('aria-pressed', String(appState.playing));

  populatePartPicker();
  populateGlossary();

  if (appState.selectedPart) showPartInspector(appState.selectedPart);
  renderQuiz();
  syncScene();
}

function setLanguage(lang) {
  const safe = lang === 'en' ? 'en' : 'zh';
  appState.lang = safe;
  try {
    localStorage.setItem(STORAGE_LANG_KEY, safe);
  } catch {
    // ignore
  }
  applyTranslations();
}

function switchTab(tabName) {
  appState.activeTab = tabName;
  document.querySelectorAll('.tab-btn').forEach((b) => {
    const active = b.dataset.tab === tabName;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('hidden', p.id !== `panel-${tabName}`);
  });
  if (tabName === 'quiz' && appState.quizAutoSync && !appState.quizShowSummary) {
    applyCurrentQuizDemo();
  }
}

// ============================================================================
// 7. CONTROL EVENT HANDLERS
// ============================================================================
document.getElementById('btnLangZh').addEventListener('click', () => setLanguage('zh'));
document.getElementById('btnLangEn').addEventListener('click', () => setLanguage('en'));

document.getElementById('btnView3d').addEventListener('click', () =>
  flyToCamera(VIEW_PRESETS['3d'].pos, VIEW_PRESETS['3d'].target, '3d')
);
document.getElementById('btnViewEye').addEventListener('click', () =>
  flyToCamera(VIEW_PRESETS.eye.pos, VIEW_PRESETS.eye.target, 'eye')
);
document.getElementById('btnViewComm').addEventListener('click', () =>
  flyToCamera(VIEW_PRESETS.commutator.pos, VIEW_PRESETS.commutator.target, 'commutator')
);
document.getElementById('btnResetView').addEventListener('click', () =>
  flyToCamera(VIEW_PRESETS['3d'].pos, VIEW_PRESETS['3d'].target, '3d')
);

document.getElementById('btnDismissTip').addEventListener('click', () => {
  appState.tipDismissed = true;
  updateClickTipVisibility();
});

document.getElementById('btnCloseInspector').addEventListener('click', () => {
  appState.selectedPart = null;
  elInspector.classList.add('hidden');
  elPartPicker.value = '';
});

elPartPicker.addEventListener('change', (e) => {
  const pid = e.target.value;
  if (!pid) {
    appState.selectedPart = null;
    elInspector.classList.add('hidden');
  } else {
    showPartInspector(pid);
  }
});

// Tabs + Arrow key navigation (A11y)
const tabButtons = Array.from(document.querySelectorAll('.tab-btn'));
tabButtons.forEach((btn, idx) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  btn.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const nextIdx = e.key === 'ArrowRight'
      ? (idx + 1) % tabButtons.length
      : (idx - 1 + tabButtons.length) % tabButtons.length;
    tabButtons[nextIdx].focus();
    switchTab(tabButtons[nextIdx].dataset.tab);
  });
});

// Structure & Turns
document.getElementById('btnNoComm').addEventListener('click', () => {
  appState.hasCommutator = false;
  syncToggleUI();
  syncScene();
});
document.getElementById('btnSplitRing').addEventListener('click', () => {
  appState.hasCommutator = true;
  syncToggleUI();
  syncScene();
});
document.getElementById('btnSingleTurn').addEventListener('click', () => {
  appState.multiTurn = false;
  syncToggleUI();
  if (appState.selectedPart === 'coil') showPartInspector('coil');
  syncScene();
});
document.getElementById('btnMultiTurn').addEventListener('click', () => {
  appState.multiTurn = true;
  syncToggleUI();
  if (appState.selectedPart === 'coil') showPartInspector('coil');
  syncScene();
});

// Hand Modes
document.querySelectorAll('[data-hand]').forEach((btn) => {
  btn.addEventListener('click', () => {
    appState.handMode = btn.dataset.hand;
    syncToggleUI();
    syncScene();
  });
});

// Playback & Speeds
document.getElementById('btnPlay').addEventListener('click', () => {
  appState.playing = !appState.playing;
  if (appState.playing) {
    const thetaRad = (appState.thetaDeg * Math.PI) / 180;
    const phys = computeMotorState({
      thetaRad,
      hasCommutator: appState.hasCommutator,
      multiTurn: appState.multiTurn,
      batteryReversed: appState.batteryReversed,
      polesSwapped: appState.polesSwapped,
      magnetEnabled: appState.magnetEnabled,
      circuitClosed: appState.circuitClosed,
    });
    if (appState.magnetEnabled && appState.circuitClosed && phys.inGap && Math.abs(appState.omegaDegPerSec) < 5) {
      const expectedDir = appState.batteryReversed ^ appState.polesSwapped ? -1 : 1;
      appState.omegaDegPerSec = 55 * expectedDir;
      appState.gapKickActive = true;
    }
  }
  applyTranslations();
});

document.querySelectorAll('[data-speed]').forEach((btn) => {
  btn.addEventListener('click', () => {
    appState.speedScale = Number(btn.dataset.speed) || 0.5;
    syncToggleUI();
  });
});

elAngleSlider.addEventListener('input', (e) => {
  appState.playing = false;
  appState.omegaDegPerSec = 0;
  appState.thetaDeg = normalizeDeg(Number(e.target.value));
  applyTranslations();
});

document.querySelectorAll('[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    appState.playing = false;
    appState.omegaDegPerSec = 0;
    appState.thetaDeg = normalizeDeg(Number(btn.dataset.preset));
    applyTranslations();
  });
});

// What-If & Physics Toggles
document.getElementById('btnRevBat').addEventListener('click', () => {
  appState.batteryReversed = !appState.batteryReversed;
  syncToggleUI();
  syncScene();
});
document.getElementById('btnSwapPoles').addEventListener('click', () => {
  appState.polesSwapped = !appState.polesSwapped;
  syncToggleUI();
  syncScene();
});
document.getElementById('btnToggleMagnet').addEventListener('click', () => {
  appState.magnetEnabled = !appState.magnetEnabled;
  if (!appState.magnetEnabled) appState.omegaDegPerSec = 0;
  syncToggleUI();
  syncScene();
});
document.getElementById('btnToggleCircuit').addEventListener('click', () => {
  appState.circuitClosed = !appState.circuitClosed;
  if (!appState.circuitClosed) appState.omegaDegPerSec = 0;
  syncToggleUI();
  syncScene();
});
document.getElementById('btnShowB').addEventListener('click', () => {
  appState.showBField = !appState.showBField;
  syncToggleUI();
  syncScene();
});
document.getElementById('btnShowF').addEventListener('click', () => {
  appState.showForces = !appState.showForces;
  syncToggleUI();
  syncScene();
});
document.getElementById('btnToggleFlow').addEventListener('click', () => {
  appState.animateCurrent = !appState.animateCurrent;
  syncToggleUI();
  syncScene();
});
document.getElementById('btnShowEye').addEventListener('click', () => {
  appState.showEye = !appState.showEye;
  syncToggleUI();
  syncScene();
});
document.getElementById('btnEcoMode').addEventListener('click', () => {
  appState.ecoMode = !appState.ecoMode;
  if (webglAvailable && renderer && keyLight) {
    renderer.shadowMap.enabled = !appState.ecoMode;
    keyLight.castShadow = !appState.ecoMode;
    renderer.setPixelRatio(appState.ecoMode ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    handleResize();
  }
  syncToggleUI();
  markDirty();
});

// Reset Simulation (preserves chosen language)
document.getElementById('btnResetSim').addEventListener('click', () => {
  const keepLang = appState.lang;
  Object.assign(appState, {
    ...DEFAULT_STATE,
    lang: keepLang,
    activeTab: webglAvailable ? 'controls' : 'diagram',
    quizQueue: QUIZ_QUESTIONS.map((_, i) => i),
    quizCursor: 0,
    quizAnswers: {},
    quizShowSummary: false,
    quizAutoSync: appState.quizAutoSync,
  });
  saveQuizState();
  if (webglAvailable && renderer && keyLight) {
    renderer.shadowMap.enabled = true;
    keyLight.castShadow = true;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    handleResize();
  }
  elInspector.classList.add('hidden');
  elPartPicker.value = '';
  flyToCamera(VIEW_PRESETS['3d'].pos, VIEW_PRESETS['3d'].target, '3d');
  switchTab(appState.activeTab);
  syncToggleUI();
  applyTranslations();
});

function syncToggleUI() {
  setButtonToggleState('btnNoComm', !appState.hasCommutator);
  setButtonToggleState('btnSplitRing', appState.hasCommutator);
  setButtonToggleState('btnSingleTurn', !appState.multiTurn);
  setButtonToggleState('btnMultiTurn', appState.multiTurn);

  document.querySelectorAll('[data-hand]').forEach((b) => {
    const active = b.dataset.hand === appState.handMode;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('[data-speed]').forEach((b) => {
    const active = Number(b.dataset.speed) === appState.speedScale;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });

  setButtonToggleState('btnRevBat', appState.batteryReversed);
  setButtonToggleState('btnSwapPoles', appState.polesSwapped);
  setButtonToggleState('btnToggleMagnet', appState.magnetEnabled);
  setButtonToggleState('btnToggleCircuit', appState.circuitClosed);
  setButtonToggleState('btnShowB', appState.showBField);
  setButtonToggleState('btnShowF', appState.showForces);
  setButtonToggleState('btnToggleFlow', appState.animateCurrent);
  setButtonToggleState('btnShowEye', appState.showEye);
  setButtonToggleState('btnEcoMode', appState.ecoMode);
}

// ============================================================================
// 8. EXAM QUIZ MODULE (PREV/NEXT, SUMMARY CARD, RETRY MISSED, PERSISTENCE)
// ============================================================================
const chkQuizAutoSync = document.getElementById('chkQuizAutoSync');
const quizSummaryEl = document.getElementById('quizSummary');
const quizActiveCard = document.getElementById('quizActiveCard');

chkQuizAutoSync.checked = appState.quizAutoSync;
chkQuizAutoSync.addEventListener('change', (e) => {
  appState.quizAutoSync = e.target.checked;
  saveQuizState();
  if (appState.quizAutoSync && appState.activeTab === 'quiz' && !appState.quizShowSummary) {
    applyCurrentQuizDemo();
  }
});

function computeQuizStats() {
  let score = 0;
  const missedIndices = [];
  QUIZ_QUESTIONS.forEach((item, idx) => {
    const ans = appState.quizAnswers[item.id];
    if (ans === item.ans) score++;
    else missedIndices.push(idx);
  });
  return { score, total: QUIZ_QUESTIONS.length, missedIndices };
}

function applyQuizDemo(item) {
  if (!item?.demo) return;
  appState.playing = false;
  appState.omegaDegPerSec = 0;
  appState.magnetEnabled = true;
  appState.circuitClosed = true;
  Object.assign(appState, item.demo);
  syncToggleUI();
  applyTranslations();
}

function applyCurrentQuizDemo() {
  const qIdx = appState.quizQueue[appState.quizCursor] ?? 0;
  const item = QUIZ_QUESTIONS[qIdx];
  if (!item?.demo) return;
  appState.playing = false;
  appState.omegaDegPerSec = 0;
  appState.magnetEnabled = true;
  appState.circuitClosed = true;
  Object.assign(appState, item.demo);
  syncToggleUI();
  syncScene();
}

function renderQuizSummary() {
  const t = I18N[appState.lang];
  const { score, total, missedIndices } = computeQuizStats();
  quizActiveCard.classList.add('hidden');
  quizSummaryEl.classList.remove('hidden');
  quizSummaryEl.innerHTML = '';

  const h4 = document.createElement('h4');
  h4.textContent = `${t.quizSummaryTitle} — ${score} / ${total}`;
  const p = document.createElement('p');
  p.textContent = missedIndices.length === 0 ? t.quizAllCorrect : t.quizNeedsReview;

  const btnWrap = document.createElement('div');
  btnWrap.className = 'btn-grid-2';

  if (missedIndices.length > 0) {
    const retryBtn = document.createElement('button');
    retryBtn.textContent = `${t.quizRetryWrong} (${missedIndices.length})`;
    retryBtn.className = 'active';
    retryBtn.addEventListener('click', () => {
      missedIndices.forEach((qi) => {
        delete appState.quizAnswers[QUIZ_QUESTIONS[qi].id];
      });
      appState.quizQueue = missedIndices;
      appState.quizCursor = 0;
      appState.quizShowSummary = false;
      saveQuizState();
      if (appState.quizAutoSync) applyCurrentQuizDemo();
      renderQuiz();
    });
    btnWrap.appendChild(retryBtn);
  }

  const restartBtn = document.createElement('button');
  restartBtn.textContent = t.quizRestart;
  restartBtn.addEventListener('click', () => {
    appState.quizQueue = QUIZ_QUESTIONS.map((_, i) => i);
    appState.quizCursor = 0;
    appState.quizAnswers = {};
    appState.quizShowSummary = false;
    saveQuizState();
    if (appState.quizAutoSync) applyCurrentQuizDemo();
    renderQuiz();
  });
  btnWrap.appendChild(restartBtn);

  quizSummaryEl.append(h4, p, btnWrap);
}

function renderQuiz() {
  const t = I18N[appState.lang];
  if (appState.quizShowSummary) {
    renderQuizSummary();
    return;
  }

  quizSummaryEl.classList.add('hidden');
  quizActiveCard.classList.remove('hidden');

  if (appState.quizCursor >= appState.quizQueue.length) appState.quizCursor = 0;
  const qIdx = appState.quizQueue[appState.quizCursor] ?? 0;
  const item = QUIZ_QUESTIONS[qIdx];
  const qData = item[appState.lang];
  const chosen = appState.quizAnswers[item.id];
  const answered = chosen !== undefined;
  const { score, total } = computeQuizStats();

  document.getElementById('quizMeta').textContent =
    `${t.quizProgress} ${appState.quizCursor + 1} / ${appState.quizQueue.length} · ${t.quizScore}: ${score} / ${total}`;
  document.getElementById('quizQuestion').textContent = qData.q;

  const optsEl = document.getElementById('quizOptions');
  const fbEl = document.getElementById('quizFeedback');
  optsEl.innerHTML = '';

  if (answered) {
    const ok = chosen === item.ans;
    fbEl.classList.remove('hidden', 'ok', 'bad');
    fbEl.classList.add(ok ? 'ok' : 'bad');
    fbEl.textContent = `${ok ? t.quizCorrect : t.quizWrong} ${qData.exp}`;
  } else {
    fbEl.classList.add('hidden');
  }

  qData.opts.forEach((optText, idx) => {
    const btn = document.createElement('button');
    btn.className = 'quiz-opt';
    btn.textContent = optText;
    if (answered) {
      btn.disabled = true;
      if (idx === item.ans) btn.classList.add('correct');
      else if (idx === chosen) btn.classList.add('wrong');
    } else {
      btn.addEventListener('click', () => {
        appState.quizAnswers[item.id] = idx;
        saveQuizState();
        renderQuiz();
      });
    }
    optsEl.appendChild(btn);
  });

  const btnPrev = document.getElementById('btnQuizPrev');
  const btnNext = document.getElementById('btnQuizNext');
  btnPrev.disabled = appState.quizCursor === 0;
  const isLast = appState.quizCursor >= appState.quizQueue.length - 1;
  btnNext.textContent = isLast ? t.quizFinish : t.quizNext;
}

document.getElementById('btnQuizDemo').addEventListener('click', () => {
  const qIdx = appState.quizQueue[appState.quizCursor] ?? 0;
  applyQuizDemo(QUIZ_QUESTIONS[qIdx]);
});

document.getElementById('btnQuizPrev').addEventListener('click', () => {
  if (appState.quizCursor > 0) {
    appState.quizCursor--;
    saveQuizState();
    if (appState.quizAutoSync) applyCurrentQuizDemo();
    renderQuiz();
  }
});

document.getElementById('btnQuizNext').addEventListener('click', () => {
  if (appState.quizCursor < appState.quizQueue.length - 1) {
    appState.quizCursor++;
    saveQuizState();
    if (appState.quizAutoSync) applyCurrentQuizDemo();
    renderQuiz();
  } else {
    appState.quizShowSummary = true;
    saveQuizState();
    renderQuiz();
  }
});

// ============================================================================
// 9. RESIZE & DEMAND-DRIVEN ANIMATION LOOP
// ============================================================================
function handleResize() {
  if (!webglAvailable || !renderer || !camera) return;
  const w = viewport.clientWidth || 800;
  const h = viewport.clientHeight || 600;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  markDirty();
}
window.addEventListener('resize', handleResize);

document.addEventListener('visibilitychange', () => {
  tabHidden = document.hidden;
  if (!tabHidden) {
    lastTime = performance.now();
    markDirty();
  }
});

let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  if (tabHidden || !webglAvailable) return;

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  // Camera fly-to animation
  if (camAnim.active && camera && controls) {
    camAnim.t = Math.min(1, camAnim.t + dt * 2.8);
    const u = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, u);
    controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, u);
    if (camAnim.t >= 1) camAnim.active = false;
    markDirty();
  }

  // Physics time-stepping
  if (appState.playing) {
    const thetaRad = (appState.thetaDeg * Math.PI) / 180;
    const phys = computeMotorState({
      thetaRad,
      hasCommutator: appState.hasCommutator,
      multiTurn: appState.multiTurn,
      batteryReversed: appState.batteryReversed,
      polesSwapped: appState.polesSwapped,
      magnetEnabled: appState.magnetEnabled,
      circuitClosed: appState.circuitClosed,
    });
    // Accel scaled so 4-turn spins faster than 1-turn while 0.5x remains readable in class
    const torqueAccel = phys.torqueCW * 120 * appState.speedScale;
    appState.omegaDegPerSec = (appState.omegaDegPerSec + torqueAccel * dt) * Math.exp(-1.2 * dt);
    if (Math.abs(appState.omegaDegPerSec) < 0.15 && Math.abs(torqueAccel) < 0.5) {
      appState.omegaDegPerSec = 0;
    }
    appState.thetaDeg = ((appState.thetaDeg + appState.omegaDegPerSec * dt) % 360 + 360) % 360;
    syncScene();
  }

  // Animated current flow along coil & external circuit (runs smoothly even while motor is paused!)
  const hasActiveCurrent = Boolean(lastPhys && lastPhys.iA !== 0 && appState.circuitClosed && !lastPhys.inGap);
  if (appState.animateCurrent && hasActiveCurrent) {
    appState.flowPhase = (appState.flowPhase + dt * 0.55) % 1;
    if (motor) {
      motor.updateCurrentFlow(lastPhys, {
        hasCommutator: appState.hasCommutator,
        circuitClosed: appState.circuitClosed,
        flowPhase: appState.flowPhase,
      });
    }
    if (appState.activeTab === 'diagram') {
      drawCrossSectionAndTorque(elCrossCanvas, lastPhys, {
        hasCommutator: appState.hasCommutator,
        multiTurn: appState.multiTurn,
        batteryReversed: appState.batteryReversed,
        polesSwapped: appState.polesSwapped,
        magnetEnabled: appState.magnetEnabled,
        circuitClosed: appState.circuitClosed,
        showBField: appState.showBField,
        showForces: appState.showForces,
        flowPhase: appState.flowPhase,
        animateCurrent: appState.animateCurrent,
        lang: appState.lang,
      });
    }
    needsRender = true;
  }

  if (controls) {
    const moved = controls.update();
    if (moved) needsRender = true;
  }

  if (needsRender && renderer && scene && camera) {
    renderer.render(scene, camera);
    needsRender = false;
  }
}

// ============================================================================
// 10. BOOTSTRAP
// ============================================================================
handleResize();
syncToggleUI();
updateClickTipVisibility();
switchTab(appState.activeTab);
applyTranslations();
window.__interactiveReady = true;
requestAnimationFrame(animate);

if (webglAvailable && scene) {
  loadFlemingLeftHandTemplate('./assets/models/fleming-left.glb')
    .then((tpl) => {
      handLeft = new FlemingLeftHandRig(tpl);
      handRight = new FlemingLeftHandRig(tpl);
      scene.add(handLeft.group, handRight.group);
      document.getElementById('handLoadingBadge')?.classList.add('hidden');
      syncScene();
    })
    .catch((err) => {
      console.warn('3D hand model load error:', err);
      document.getElementById('handLoadingBadge')?.classList.add('hidden');
      document.getElementById('handErrorBanner')?.classList.remove('hidden');
    });
} else {
  document.getElementById('handLoadingBadge')?.classList.add('hidden');
}

// Expose read-only test handle for automated QA verification
window.__dcMotorDebug = {
  getState: () => ({ ...appState }),
  setAngle: (deg) => {
    appState.playing = false;
    appState.omegaDegPerSec = 0;
    appState.thetaDeg = normalizeDeg(deg);
    applyTranslations();
  },
  getMotorFlags: () =>
    motor
      ? {
          inertiaVisible: motor.inertiaGroup.visible,
          coilFlowVisible: motor.coilFlowMarkers.some((m) => m.visible),
          extFlowVisible: motor.extFlowMarkersL.some((m) => m.visible),
        }
      : null,
};
