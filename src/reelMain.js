import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  FPS,
  TOTAL_FRAMES,
  WIDTH,
  HEIGHT,
  clamp,
  lerp,
  mapRange,
  easeInOutCubic,
  buildReelTimeline,
} from './motorPhysics.js';
import { DCMotor3D } from './motorScene3d.js';
import { createFlemingLeftHandRig } from './flemingHand.js';
import { drawReelHud2D } from './reelHud2d.js';

const outCanvas = document.getElementById('stage-canvas');
const outCtx = outCanvas.getContext('2d', { alpha: false });

const webglCanvas = document.createElement('canvas');
webglCanvas.width = WIDTH;
webglCanvas.height = HEIGHT;

const uiCanvas = document.createElement('canvas');
uiCanvas.width = WIDTH;
uiCanvas.height = HEIGHT;
const uiCtx = uiCanvas.getContext('2d');

const renderer = new THREE.WebGLRenderer({
  canvas: webglCanvas,
  antialias: true,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
renderer.setSize(WIDTH, HEIGHT, false);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.48;
pmrem.dispose();

window.__app = { renderer, scene };

// Cameras: Strict Hard-Cut between Perspective & 9:16 Orthographic
const perspCam = new THREE.PerspectiveCamera(34, WIDTH / HEIGHT, 0.1, 80);
const orthoCam = new THREE.OrthographicCamera(-3.6, 3.6, 6.4, -6.4, 0.1, 80);
orthoCam.position.set(0, 0, 14);
orthoCam.lookAt(0, 0, 0);
orthoCam.updateProjectionMatrix();

// Two-Mood Studio Lighting
const bgDark = new THREE.Color(0x131922);
const bgLight = new THREE.Color(0xf5f2ea);

const hemiLight = new THREE.HemisphereLight(0xfff8ee, 0x334155, 0.95);
const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.0);
keyLight.position.set(4.0, 6.5, 6.0);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.left = -5;
keyLight.shadow.camera.right = 5;
keyLight.shadow.camera.top = 5;
keyLight.shadow.camera.bottom = -5;
keyLight.shadow.bias = -0.0003;
const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.95);
rimLight.position.set(-4.5, 3.0, -4.0);
scene.add(hemiLight, keyLight, rimLight);

// Subtle studio pedestal plane
const studioFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30),
  new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.85, metalness: 0.05 })
);
studioFloor.rotation.x = -Math.PI / 2;
studioFloor.position.y = -1.65;
studioFloor.receiveShadow = true;
scene.add(studioFloor);

const motor = new DCMotor3D();
scene.add(motor.group);

let handRig = null;
const timeline = buildReelTimeline();

function renderCore(rawFrame) {
  const frame = clamp(Math.round(rawFrame), 0, TOTAL_FRAMES - 1);
  const st = timeline[frame];

  const isLightScene = st.cameraMode === 'ortho';
  scene.background = isLightScene ? bgLight : bgDark;
  studioFloor.visible = !isLightScene;
  hemiLight.intensity = isLightScene ? 1.25 : 0.85;
  keyLight.intensity = isLightScene ? 1.85 : 2.15;

  motor.applyState(st.motor, {
    hasCommutator: st.hasCommutator,
    multiTurn: st.multiTurn,
    showForces: st.showForces,
    showBField: st.showBField,
    showEye: st.showEye,
    showInertia: st.showInertiaBadge,
    assemblyMix: st.assemblyMix,
  });

  // Motor positioning & scale per Act
  if (st.act === 1) {
    motor.group.position.set(0, -0.08, 0);
    motor.group.scale.setScalar(1.0);
  } else if (st.act === 2) {
    if (st.cameraMode === 'persp') {
      motor.group.position.set(0, -0.08, 0);
      motor.group.scale.setScalar(1.0);
    } else {
      // Elevated in ortho so realistic 3D Left Hand fits cleanly below without blocking coil
      motor.group.position.set(0, 0.95, 0);
      motor.group.scale.setScalar(1.04);
    }
  } else if (st.act === 3) {
    motor.group.position.set(0, -0.15, 0);
    motor.group.scale.setScalar(1.12);
  } else if (st.act === 4) {
    if (st.cameraMode === 'persp') {
      motor.group.position.set(0, -0.10, 0);
      motor.group.scale.setScalar(1.0);
    } else {
      motor.group.position.set(0, 0.65, 0);
      motor.group.scale.setScalar(1.02);
    }
  } else {
    // Act 5: compact hero motor in upper stage above 3-step cheat sheet
    motor.group.position.set(0, 2.15, 0);
    motor.group.scale.setScalar(0.72);
  }

  // Realistic 3D Fleming's Left Hand orientation & staging
  if (handRig) {
    if (st.handMode === 'none') {
      handRig.group.visible = false;
    } else {
      handRig.group.visible = true;
      handRig.setVectorsVisible({ F: true, B: true, I: true });

      const bVec = new THREE.Vector3(1, 0, 0); // N -> S
      if (st.handMode === 'left') {
        const s = Math.max(0.001, st.handMix) * 2.00;
        handRig.group.scale.setScalar(s);
        handRig.group.position.set(-1.35, -1.55, 2.2);
        // Left wire: B=+X, I=+Z (odot), F=+Y (UP)
        handRig.orientTo(bVec, new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));
      } else if (st.handMode === 'swipeToRight') {
        const t = st.handMix;
        handRig.group.scale.setScalar(2.00);
        handRig.group.position.set(lerp(-1.35, 1.35, t), -1.55, 2.2);
        // Smooth 180° rotation around B (+X) axis so Index stays along B while I flips +Z->-Z and F flips +Y->-Y!
        const ang = t * Math.PI;
        const iVec = new THREE.Vector3(0, -Math.sin(ang), Math.cos(ang));
        const fVec = new THREE.Vector3(0, Math.cos(ang), Math.sin(ang));
        handRig.orientTo(bVec, iVec, fVec);
      } else if (st.handMode === 'right') {
        const s = Math.max(0.001, st.handMix) * 1.82;
        handRig.group.scale.setScalar(s);
        handRig.group.position.set(1.32, -1.62, 2.2);
        // Right wire: B=+X, I=-Z (otimes), F=-Y (DOWN)
        handRig.orientTo(bVec, new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0));
      }
    }
  }

  // Camera Choreography (hard cuts between perspCam & orthoCam)
  let activeCam = perspCam;
  if (st.cameraMode === 'ortho') {
    activeCam = orthoCam;
  } else {
    perspCam.fov = 34;
    perspCam.updateProjectionMatrix();
    if (st.act === 1) {
      const orbit = mapRange(frame, 0, 104, -0.55, 0.35, easeInOutCubic);
      perspCam.position.set(orbit, 2.75, 11.4);
      perspCam.lookAt(0, 0.20, 0);
    } else if (st.act === 2) {
      // Dive from 3/4 view down to Orange Eye Front Perspective
      const dive = mapRange(frame, 105, 144, 0, 1, easeInOutCubic);
      perspCam.position.set(lerp(0.5, 0, dive), lerp(2.5, 0.05, dive), lerp(11.4, 9.8, dive));
      perspCam.lookAt(0, lerp(0.15, 0.05, dive), 0);
    } else if (st.act === 4) {
      if (frame < 495) {
        const rot = mapRange(frame, 420, 494, -1.6, 0.45, easeInOutCubic);
        perspCam.position.set(rot, lerp(2.9, 2.3, (frame - 420) / 74), 11.6);
        perspCam.lookAt(0, 0.20, 0);
      } else {
        const spinCam = mapRange(frame, 620, 689, -0.8, 1.35, easeInOutCubic);
        perspCam.position.set(spinCam, 2.65, 11.4);
        perspCam.lookAt(0, 0.18, 0);
      }
    } else {
      // Act 5: Gentle high angle keeping hero motor cleanly in upper frame above cheat sheet
      const drift = Math.sin(((frame - 690) / 210) * Math.PI) * 0.85;
      perspCam.position.set(drift, 2.8, 10.8);
      perspCam.lookAt(0, 0.45, 0);
    }
    activeCam = perspCam;
  }

  renderer.render(scene, activeCam);
  drawReelHud2D(uiCtx, frame, st);

  outCtx.clearRect(0, 0, WIDTH, HEIGHT);
  outCtx.drawImage(webglCanvas, 0, 0, WIDTH, HEIGHT);
  outCtx.drawImage(uiCanvas, 0, 0, WIDTH, HEIGHT);
}

function renderAt(timeSeconds) {
  const frame = Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.round(timeSeconds * FPS)));
  renderCore(frame);
}

let isReady = false;
const initPromise = (async () => {
  const [_, loadedHand] = await Promise.all([
    document.fonts.ready,
    createFlemingLeftHandRig('./assets/models/fleming-left.glb'),
  ]);
  handRig = loadedHand;
  handRig.group.visible = false;
  scene.add(handRig.group);

  renderer.compile(scene, perspCam);
  renderer.compile(scene, orthoCam);

  const params = new URLSearchParams(window.location.search);
  const lockFrame = params.get('frame');
  if (lockFrame !== null && !Number.isNaN(Number(lockFrame))) {
    renderCore(Number(lockFrame));
  } else {
    renderCore(0);
  }
  isReady = true;
  window.__ready = true;
})();

window.__hf = { buildReady: initPromise };

window.addEventListener('hf-seek', (e) => {
  const t = e.detail?.time ?? 0;
  if (!isReady && e.detail?.waitUntil) {
    e.detail.waitUntil(initPromise.then(() => renderAt(t)));
    return;
  }
  renderAt(t);
});
