import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { computeMotorState } from './motorPhysics.js';
import { DCMotor3D } from './motorScene3d.js';
import { createFlemingLeftHandRig, loadFlemingLeftHandTemplate, FlemingLeftHandRig } from './flemingHand.js';
import { drawCrossSectionAndTorque } from './crossSection2d.js';
import { I18N, PART_INFO, QUIZ_QUESTIONS } from './i18n.js';

// =========================================================================
// State
// =========================================================================
const appState = {
  lang: 'zh',
  hasCommutator: true,
  multiTurn: true,
  playing: false,
  slowMo: false,
  thetaDeg: 18,
  omegaDegPerSec: 0,
  batteryReversed: false,
  polesSwapped: false,
  showBField: true,
  showForces: true,
  showEye: false,
  handMode: 'left', // 'none' | 'left' | 'right' | 'both'
  activeTab: 'controls',
  quizIndex: 0,
  quizScore: 0,
  quizAnswered: new Array(QUIZ_QUESTIONS.length).fill(null),
  selectedPartId: null,
};

// =========================================================================
// Three.js Scene & OrbitControls
// =========================================================================
const viewportEl = document.getElementById('viewport');
const canvas3d = document.getElementById('canvas3d');

const renderer = new THREE.WebGLRenderer({
  canvas: canvas3d,
  antialias: true,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f172a);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
camera.position.set(3.4, 2.2, 6.2);

const controls = new OrbitControls(camera, canvas3d);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 2.0;
controls.maxDistance = 16.0;
controls.target.set(0, 0.1, 0.2);

const hemi = new THREE.HemisphereLight(0xfff8ee, 0x334155, 1.05);
const key = new THREE.DirectionalLight(0xfff7ed, 2.0);
key.position.set(4.5, 7.0, 6.0);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.bias = -0.0003;
const rim = new THREE.DirectionalLight(0x93c5fd, 0.9);
rim.position.set(-4.5, 3.0, -4.5);
scene.add(hemi, key, rim);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(24, 24),
  new THREE.MeshStandardMaterial({ color: 0x162033, roughness: 0.88, metalness: 0.05 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -1.65;
floor.receiveShadow = true;
scene.add(floor);

const motor = new DCMotor3D();
scene.add(motor.group);

let handLeft = null;
let handRight = null;

// Smooth camera flight helper
let camFlight = null;
function flyCameraTo(pos, target) {
  camFlight = {
    t: 0,
    dur: 0.55,
    fromPos: camera.position.clone(),
    toPos: new THREE.Vector3(...pos),
    fromTarget: controls.target.clone(),
    toTarget: new THREE.Vector3(...target),
  };
}

// Raycaster for 3D Part Inspector
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };

canvas3d.addEventListener('pointerdown', (e) => {
  pointerDownPos = { x: e.clientX, y: e.clientY };
});

canvas3d.addEventListener('pointerup', (e) => {
  const dx = e.clientX - pointerDownPos.x;
  const dy = e.clientY - pointerDownPos.y;
  if (dx * dx + dy * dy > 25) return; // ignore orbit drag

  const rect = canvas3d.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(motor.clickableMeshes, false);
  if (hits.length > 0) {
    const pid = hits[0].object.userData.partId;
    if (pid && PART_INFO[pid]) {
      appState.selectedPartId = pid;
      renderInspector();
    }
  }
});

function handleResize() {
  const w = Math.max(200, viewportEl.clientWidth);
  const h = Math.max(200, viewportEl.clientHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener('resize', handleResize);
handleResize();

// =========================================================================
// Sync Physics, 3D Hands & 2D Cross-Section
// =========================================================================
const csCanvas = document.getElementById('crossSectionCanvas');

function getCurrentPhysics() {
  const thetaRad = (appState.thetaDeg * Math.PI) / 180;
  return computeMotorState({
    thetaRad,
    hasCommutator: appState.hasCommutator,
    multiTurn: appState.multiTurn,
    batteryReversed: appState.batteryReversed,
    polesSwapped: appState.polesSwapped,
  });
}

function updateHands(phys) {
  if (!handLeft || !handRight) return;

  const bVec = new THREE.Vector3(phys.bDir, 0, 0);
  // Left wire current & force (wire on Left side of motor: cosT >= 0 uses Side A, else Side B)
  const cosT = Math.cos(phys.thetaRad);
  const leftI = cosT >= 0 ? phys.iA : phys.iB;
  const leftF = cosT >= 0 ? phys.fAy : phys.fBy;
  const rightI = cosT >= 0 ? phys.iB : phys.iA;
  const rightF = cosT >= 0 ? phys.fBy : phys.fAy;

  const applyOneHand = (rig, xPos, iSign, fSign, visible) => {
    if (!visible) {
      rig.group.visible = false;
      return;
    }
    rig.group.visible = true;
    rig.group.scale.setScalar(1.35);
    rig.group.position.set(xPos, -0.95, 1.95);
    if (iSign === 0) {
      // Open circuit: show only B field arrow on hand
      rig.setVectorsVisible({ F: false, B: true, I: false });
      rig.orientTo(bVec, new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));
    } else {
      rig.setVectorsVisible({ F: true, B: true, I: true });
      rig.orientTo(bVec, new THREE.Vector3(0, 0, iSign), new THREE.Vector3(0, fSign, 0));
    }
  };

  applyOneHand(
    handLeft,
    -1.08,
    leftI,
    leftF,
    appState.handMode === 'left' || appState.handMode === 'both'
  );
  applyOneHand(
    handRight,
    1.08,
    rightI,
    rightF,
    appState.handMode === 'right' || appState.handMode === 'both'
  );
}

function updateVisuals() {
  const phys = getCurrentPhysics();
  motor.applyState(phys, {
    hasCommutator: appState.hasCommutator,
    multiTurn: appState.multiTurn,
    showForces: appState.showForces,
    showBField: appState.showBField,
    showEye: appState.showEye,
    showInertia: phys.nearDeadSpot,
    batteryReversed: appState.batteryReversed,
    polesSwapped: appState.polesSwapped,
  });

  updateHands(phys);

  // Sync 2D Cross-Section + Torque graph
  drawCrossSectionAndTorque(csCanvas, phys, {
    hasCommutator: appState.hasCommutator,
    multiTurn: appState.multiTurn,
    batteryReversed: appState.batteryReversed,
    polesSwapped: appState.polesSwapped,
    lang: appState.lang,
  });

  // Update live readouts & status banner
  const t = I18N[appState.lang];
  document.getElementById('valAngle').textContent = `${Math.round(appState.thetaDeg % 360)}°`;
  document.getElementById('valTorque').textContent = `${phys.torqueCW.toFixed(2)}`;
  document.getElementById('valCurrent').textContent = phys.inGap
    ? 'I = 0 (Gap)'
    : phys.iA > 0
    ? 'A:⊙  B:⊗'
    : 'A:⊗  B:⊙';

  const statusBox = document.getElementById('liveStatusBox');
  let statusText = t.statusCW;
  let statusClass = 'status-ok';
  if (phys.inGap) {
    statusText = t.statusGap;
    statusClass = 'status-gap';
  } else if (!appState.hasCommutator && Math.cos(phys.thetaRad) < -0.05) {
    statusText = t.statusBrake;
    statusClass = 'status-err';
  } else if (appState.hasCommutator && phys.swapped) {
    statusText = t.statusSwapped;
    statusClass = 'status-swap';
  } else if (phys.torqueCW < -0.05) {
    statusText = t.statusCCW;
    statusClass = 'status-ok';
  }
  statusBox.textContent = statusText;
  statusBox.className = `status-banner ${statusClass}`;

  document.getElementById('angleSlider').value = String(Math.round(appState.thetaDeg));
  document.getElementById('angleNum').textContent = `${Math.round(appState.thetaDeg)}°`;
}

// =========================================================================
// UI Translations & Wiring
// =========================================================================
function applyTranslations() {
  const t = I18N[appState.lang];
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (t[key] !== undefined) el.textContent = t[key];
  });
  document.getElementById('btnPlay').textContent = appState.playing ? t.pause : t.play;
  document.getElementById('btnSlow').textContent = appState.slowMo ? t.normalSpeed : t.slowMo;
  renderInspector();
  renderQuiz();
  updateVisuals();
}

function renderInspector() {
  const card = document.getElementById('partInspector');
  if (!appState.selectedPartId || !PART_INFO[appState.selectedPartId]) {
    card.classList.add('hidden');
    return;
  }
  const info = PART_INFO[appState.selectedPartId][appState.lang];
  document.getElementById('partName').textContent = info.name;
  document.getElementById('partDesc').textContent = info.desc;
  card.classList.remove('hidden');
}

function renderQuiz() {
  const t = I18N[appState.lang];
  const qObj = QUIZ_QUESTIONS[appState.quizIndex];
  const qData = qObj[appState.lang];
  const chosen = appState.quizAnswered[appState.quizIndex];

  document.getElementById('quizMeta').textContent = `${t.quizProgress} ${appState.quizIndex + 1} / ${QUIZ_QUESTIONS.length} · ${t.quizScore}: ${appState.quizScore}`;
  document.getElementById('quizQuestion').textContent = qData.q;

  const optsWrap = document.getElementById('quizOptions');
  optsWrap.innerHTML = '';
  qData.opts.forEach((optTxt, idx) => {
    const btn = document.createElement('button');
    btn.className = 'quiz-opt';
    if (chosen !== null) {
      if (idx === qData.ans) btn.classList.add('correct');
      else if (idx === chosen) btn.classList.add('wrong');
      btn.disabled = true;
    }
    btn.textContent = optTxt;
    btn.onclick = () => {
      if (appState.quizAnswered[appState.quizIndex] !== null) return;
      appState.quizAnswered[appState.quizIndex] = idx;
      if (idx === qData.ans) appState.quizScore += 1;
      renderQuiz();
    };
    optsWrap.appendChild(btn);
  });

  const fb = document.getElementById('quizFeedback');
  if (chosen !== null) {
    fb.classList.remove('hidden');
    fb.className = chosen === qData.ans ? 'quiz-fb ok' : 'quiz-fb bad';
    fb.textContent = `${chosen === qData.ans ? t.quizCorrect : t.quizWrong} ${qData.exp}`;
  } else {
    fb.classList.add('hidden');
  }

  document.getElementById('btnQuizNext').textContent =
    appState.quizIndex < QUIZ_QUESTIONS.length - 1 ? t.quizNext : t.quizRestart;
}

function syncButtonStates() {
  document.getElementById('btnNoComm').classList.toggle('active', !appState.hasCommutator);
  document.getElementById('btnSplitRing').classList.toggle('active', appState.hasCommutator);
  document.getElementById('btnSingleTurn').classList.toggle('active', !appState.multiTurn);
  document.getElementById('btnMultiTurn').classList.toggle('active', appState.multiTurn);
  document.getElementById('btnRevBat').classList.toggle('active', appState.batteryReversed);
  document.getElementById('btnSwapPoles').classList.toggle('active', appState.polesSwapped);
  document.getElementById('btnShowB').classList.toggle('active', appState.showBField);
  document.getElementById('btnShowF').classList.toggle('active', appState.showForces);
  document.getElementById('btnShowEye').classList.toggle('active', appState.showEye);
  document.querySelectorAll('[data-hand]').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-hand') === appState.handMode);
  });
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-tab') === appState.activeTab);
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('hidden', p.id !== `panel-${appState.activeTab}`);
  });
}

function bindEvents() {
  document.getElementById('btnLang').onclick = () => {
    appState.lang = appState.lang === 'zh' ? 'en' : 'zh';
    applyTranslations();
  };

  document.getElementById('btnView3d').onclick = () => flyCameraTo([3.4, 2.2, 6.2], [0, 0.1, 0.2]);
  document.getElementById('btnViewEye').onclick = () => flyCameraTo([0, 0.05, 6.8], [0, 0.0, 0.2]);
  document.getElementById('btnViewComm').onclick = () => flyCameraTo([1.45, 0.65, 3.35], [0, -0.15, 1.44]);

  document.getElementById('btnResetAll').onclick = () => {
    appState.hasCommutator = true;
    appState.multiTurn = true;
    appState.playing = false;
    appState.slowMo = false;
    appState.thetaDeg = 18;
    appState.omegaDegPerSec = 0;
    appState.batteryReversed = false;
    appState.polesSwapped = false;
    appState.showBField = true;
    appState.showForces = true;
    appState.showEye = false;
    appState.handMode = 'left';
    appState.selectedPartId = null;
    flyCameraTo([3.4, 2.2, 6.2], [0, 0.1, 0.2]);
    syncButtonStates();
    applyTranslations();
  };

  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.onclick = () => {
      appState.activeTab = b.getAttribute('data-tab');
      syncButtonStates();
      updateVisuals();
    };
  });

  document.getElementById('btnNoComm').onclick = () => {
    appState.hasCommutator = false;
    appState.omegaDegPerSec = 0;
    syncButtonStates();
    updateVisuals();
  };
  document.getElementById('btnSplitRing').onclick = () => {
    appState.hasCommutator = true;
    appState.omegaDegPerSec = 0;
    syncButtonStates();
    updateVisuals();
  };
  document.getElementById('btnSingleTurn').onclick = () => {
    appState.multiTurn = false;
    syncButtonStates();
    updateVisuals();
  };
  document.getElementById('btnMultiTurn').onclick = () => {
    appState.multiTurn = true;
    syncButtonStates();
    updateVisuals();
  };

  document.getElementById('btnPlay').onclick = () => {
    appState.playing = !appState.playing;
    if (appState.playing && Math.abs(appState.omegaDegPerSec) < 5) {
      appState.omegaDegPerSec = 95 * (appState.batteryReversed ? -1 : 1) * (appState.polesSwapped ? -1 : 1);
    }
    applyTranslations();
  };
  document.getElementById('btnSlow').onclick = () => {
    appState.slowMo = !appState.slowMo;
    applyTranslations();
  };

  document.getElementById('angleSlider').oninput = (e) => {
    appState.playing = false;
    appState.thetaDeg = Number(e.target.value);
    appState.omegaDegPerSec = 0;
    applyTranslations();
  };

  document.querySelectorAll('[data-preset]').forEach((b) => {
    b.onclick = () => {
      appState.playing = false;
      appState.thetaDeg = Number(b.getAttribute('data-preset'));
      appState.omegaDegPerSec = 0;
      applyTranslations();
    };
  });

  document.getElementById('btnRevBat').onclick = () => {
    appState.batteryReversed = !appState.batteryReversed;
    syncButtonStates();
    updateVisuals();
  };
  document.getElementById('btnSwapPoles').onclick = () => {
    appState.polesSwapped = !appState.polesSwapped;
    syncButtonStates();
    updateVisuals();
  };
  document.getElementById('btnShowB').onclick = () => {
    appState.showBField = !appState.showBField;
    syncButtonStates();
    updateVisuals();
  };
  document.getElementById('btnShowF').onclick = () => {
    appState.showForces = !appState.showForces;
    syncButtonStates();
    updateVisuals();
  };
  document.getElementById('btnShowEye').onclick = () => {
    appState.showEye = !appState.showEye;
    syncButtonStates();
    updateVisuals();
  };

  document.querySelectorAll('[data-hand]').forEach((b) => {
    b.onclick = () => {
      appState.handMode = b.getAttribute('data-hand');
      syncButtonStates();
      updateVisuals();
    };
  });

  document.getElementById('btnCloseInspector').onclick = () => {
    appState.selectedPartId = null;
    renderInspector();
  };

  document.getElementById('btnQuizDemo').onclick = () => {
    const d = QUIZ_QUESTIONS[appState.quizIndex].demo;
    appState.playing = false;
    appState.thetaDeg = d.thetaDeg;
    appState.hasCommutator = d.hasCommutator;
    appState.multiTurn = d.multiTurn;
    appState.batteryReversed = d.batteryReversed;
    appState.polesSwapped = d.polesSwapped;
    appState.handMode = d.hand;
    appState.showEye = true;
    flyCameraTo([0, 0.08, 6.8], [0, 0.0, 0.2]);
    syncButtonStates();
    updateVisuals();
  };

  document.getElementById('btnQuizNext').onclick = () => {
    if (appState.quizIndex < QUIZ_QUESTIONS.length - 1) {
      appState.quizIndex += 1;
    } else {
      appState.quizIndex = 0;
      appState.quizScore = 0;
      appState.quizAnswered.fill(null);
    }
    renderQuiz();
  };
}

// =========================================================================
// Main Loop (Real-time simulation + Smooth Camera Flights)
// =========================================================================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());

  if (camFlight) {
    camFlight.t += dt / camFlight.dur;
    const u = Math.min(1, camFlight.t);
    const ease = 1 - Math.pow(1 - u, 3);
    camera.position.lerpVectors(camFlight.fromPos, camFlight.toPos, ease);
    controls.target.lerpVectors(camFlight.fromTarget, camFlight.toTarget, ease);
    if (u >= 1) camFlight = null;
  }

  if (appState.playing) {
    const phys = getCurrentPhysics();
    const speedScale = appState.slowMo ? 0.2 : 1.0;
    const accel = phys.torqueCW * 340.0; // rotational acceleration proportional to torque
    const damping = appState.hasCommutator ? 1.55 : 2.2;
    appState.omegaDegPerSec += (accel - damping * appState.omegaDegPerSec) * dt;
    appState.thetaDeg = (appState.thetaDeg + appState.omegaDegPerSec * dt * speedScale + 720) % 720;
    updateVisuals();
  }

  controls.update();
  renderer.render(scene, camera);
}

// Boot (Progressive non-blocking: render 3D DC motor immediately, stream GLB hand asynchronously)
(async () => {
  bindEvents();
  syncButtonStates();
  applyTranslations();
  updateVisuals();
  animate();

  const tpl = await loadFlemingLeftHandTemplate('./assets/models/fleming-left.glb');
  handLeft = new FlemingLeftHandRig(tpl);
  handRight = new FlemingLeftHandRig(tpl);
  scene.add(handLeft.group, handRight.group);

  const badge = document.getElementById('handLoadingBadge');
  if (badge) badge.style.display = 'none';

  updateVisuals();
  window.__interactiveReady = true;
})();
