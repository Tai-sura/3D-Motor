import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function makePoleCanvasTexture(letter, bgHex, textHex) {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 480;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 160, 480);
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 144, 464);

  ctx.fillStyle = textHex;
  ctx.font = '800 116px "Noto Sans HK", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 80, 246);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeBadgeTexture(symbol, bgHex, fgHex, ringHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.arc(128, 128, 106, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = ringHex;
  ctx.lineWidth = 18;
  ctx.stroke();

  if (symbol === 'odot') {
    ctx.fillStyle = fgHex;
    ctx.beginPath();
    ctx.arc(128, 128, 36, 0, Math.PI * 2);
    ctx.fill();
  } else if (symbol === 'otimes') {
    ctx.strokeStyle = fgHex;
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(74, 74);
    ctx.lineTo(182, 182);
    ctx.moveTo(182, 74);
    ctx.lineTo(74, 182);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeArrowMesh(colorHex, shaftR = 0.048, headR = 0.125, headLen = 0.28) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.32,
    metalness: 0.08,
    emissive: colorHex,
    emissiveIntensity: 0.14,
  });

  const shaftGeo = new THREE.CylinderGeometry(shaftR, shaftR, 1, 18);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);
  shaft.castShadow = true;

  const cap = new THREE.Mesh(new THREE.SphereGeometry(shaftR, 14, 10), mat);
  const headGeo = new THREE.ConeGeometry(headR, headLen, 20);
  headGeo.translate(0, headLen * 0.5, 0);
  const head = new THREE.Mesh(headGeo, mat);
  head.castShadow = true;

  group.add(shaft, cap, head);
  group.userData.setLength = (totalLen) => {
    const L = Math.max(0.01, totalLen);
    const hL = Math.min(headLen, L * 0.6);
    const sL = Math.max(0.005, L - hL);
    shaft.scale.set(1, sL, 1);
    head.position.set(0, sL, 0);
    head.scale.set(1, hL / headLen, 1);
    group.visible = totalLen > 0.02;
  };
  group.userData.mat = mat;
  group.userData.setLength(1.0);
  return group;
}

function createSplitRingHalf(innerR, outerR, depth, arcAngle, colorHex, partId) {
  const shape = new THREE.Shape();
  const start = -arcAngle / 2;
  const end = arcAngle / 2;
  shape.absarc(0, 0, outerR, start, end, false);
  shape.lineTo(Math.cos(end) * innerR, Math.sin(end) * innerR);
  shape.absarc(0, 0, innerR, end, start, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 28,
  });
  geo.translate(0, 0, -depth / 2);

  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.42,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.partId = partId;
  return mesh;
}

function tagPart(root, partId) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.userData.partId = partId;
  });
}

function makeHitProxy(geo, partId, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  mesh.userData.partId = partId;
  mesh.userData.isHitProxy = true;
  return mesh;
}

function isObjectVisibleInHierarchy(obj) {
  let cur = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

/**
 * Full 3D Simple DC Motor Assembly matching all elements in the textbook diagram:
 * - U-shaped magnet yoke + N (Red) & S (White/Blue) poles (supports N<->S swap)
 * - B-field cyan arrows
 * - Rotating copper armature coil (Single-Turn & 4-Turn bundle) + front cross-section badges
 * - Red/Blue Split-Ring Commutator with clear insulating gaps
 * - Stationary Carbon Brushes + DC Battery circuit (gold active / grey open-circuit)
 * - No-commutator continuous twisted leads option
 * - Vertical Purple Magnetic Force arrows F on Left/Right wires
 * - Pink Inertia curved top arc arrow + Orange Front Eye marker
 */
export class DCMotor3D {
  constructor() {
    this.group = new THREE.Group();
    this.clickableMeshes = [];

    // Dimensions in scene units (coil radius = 0.78, coil front z = +1.05, back z = -1.05)
    this.coilR = 0.78;
    this.coilHalfLen = 1.02;

    this._buildMagnets();
    this._buildBField();
    this._buildRotor();
    this._buildExternalCircuit();
    this._buildVectorsAndCues();

    // Collect clickable meshes for raycasting
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.userData.partId) {
        this.clickableMeshes.push(obj);
      }
    });
  }

  getVisibleClickableMeshes() {
    return this.clickableMeshes.filter(isObjectVisibleInHierarchy);
  }

  _buildMagnets() {
    this.magnetGroup = new THREE.Group();
    this.group.add(this.magnetGroup);

    const yokeMat = new THREE.MeshStandardMaterial({
      color: 0x6f7782,
      roughness: 0.42,
      metalness: 0.52,
    });

    // U-shaped yoke (top arch + side arms with ample headroom for vertical force arrow)
    const archTop = new THREE.Mesh(new RoundedBoxGeometry(3.85, 0.36, 1.95, 3, 0.04), yokeMat);
    archTop.position.set(0, 1.68, -0.05);
    const armL = new THREE.Mesh(new RoundedBoxGeometry(0.38, 2.48, 1.95, 3, 0.04), yokeMat);
    armL.position.set(-1.735, 0.56, -0.05);
    const armR = new THREE.Mesh(new RoundedBoxGeometry(0.38, 2.48, 1.95, 3, 0.04), yokeMat);
    armR.position.set(1.735, 0.56, -0.05);
    [archTop, armL, armR].forEach((m) => {
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.partId = 'magnetYoke';
      this.magnetGroup.add(m);
    });

    // Pole textures
    this.texN = makePoleCanvasTexture('N', '#D93829', '#FFFFFF');
    this.texS = makePoleCanvasTexture('S', '#F4F6FA', '#1E3A8A');
    this.matN = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.42, metalness: 0.12 });
    this.matNFace = new THREE.MeshStandardMaterial({ map: this.texN, roughness: 0.42, metalness: 0.08 });
    this.matS = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.45, metalness: 0.08 });
    this.matSFace = new THREE.MeshStandardMaterial({ map: this.texS, roughness: 0.45, metalness: 0.06 });
    this.matPoleOff = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.15 });

    const poleGeo = new RoundedBoxGeometry(0.46, 1.38, 1.92, 3, 0.04);
    this.poleLeft = new THREE.Mesh(poleGeo, [
      this.matN, this.matN, this.matN, this.matN, this.matNFace, this.matN,
    ]);
    this.poleLeft.position.set(-1.32, 0.0, -0.05);
    this.poleLeft.castShadow = true;
    this.poleLeft.receiveShadow = true;

    this.poleRight = new THREE.Mesh(poleGeo, [
      this.matS, this.matS, this.matS, this.matS, this.matSFace, this.matS,
    ]);
    this.poleRight.position.set(1.32, 0.0, -0.05);
    this.poleRight.castShadow = true;
    this.poleRight.receiveShadow = true;

    this.poleLeft.userData.partId = 'magnetN';
    this.poleRight.userData.partId = 'magnetS';
    this.magnetGroup.add(this.poleLeft, this.poleRight);
  }

  _buildBField() {
    this.bFieldGroup = new THREE.Group();
    this.group.add(this.bFieldGroup);

    this.bArrows = [];
    const ys = [-0.36, 0.0, 0.36];
    const zs = [-0.45, 0.35];
    for (const y of ys) {
      for (const z of zs) {
        const arr = makeArrowMesh(0x0ea5e9, 0.020, 0.060, 0.16);
        arr.userData.setLength(1.90);
        arr.rotation.z = -Math.PI / 2; // points +X (Left -> Right)
        arr.position.set(-0.95, y, z);
        tagPart(arr, 'bField');
        const hit = makeHitProxy(new THREE.CylinderGeometry(0.068, 0.068, 1.9, 8), 'bField', [0, 0.95, 0]);
        arr.add(hit);
        this.bFieldGroup.add(arr);
        this.bArrows.push(arr);
      }
    }
  }

  _buildRotor() {
    this.rotorGroup = new THREE.Group();
    this.group.add(this.rotorGroup);

    this.copperMat = new THREE.MeshStandardMaterial({
      color: 0xe28a46,
      roughness: 0.28,
      metalness: 0.72,
    });
    this.copperDimMat = new THREE.MeshStandardMaterial({
      color: 0x9c8f84,
      roughness: 0.45,
      metalness: 0.35,
    });

    // Subtle central rotation axis dashed/thin steel rod
    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 2.75, 12),
      new THREE.MeshStandardMaterial({ color: 0x8b95a5, roughness: 0.5, metalness: 0.4, transparent: true, opacity: 0.45 })
    );
    axle.rotation.x = Math.PI / 2;
    axle.position.z = 0.08;
    this.rotorGroup.add(axle);

    // --- Single-turn copper loop ---
    this.singleCoilGroup = new THREE.Group();
    const singleCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-0.22, 0, 1.38),
        new THREE.Vector3(-0.22, 0, 1.02),
        new THREE.Vector3(-this.coilR, 0, 1.02),
        new THREE.Vector3(-this.coilR, 0, -1.02),
        new THREE.Vector3(this.coilR, 0, -1.02),
        new THREE.Vector3(this.coilR, 0, 1.02),
        new THREE.Vector3(0.22, 0, 1.02),
        new THREE.Vector3(0.22, 0, 1.38),
      ],
      false,
      'catmullrom',
      0.16
    );
    const singleMesh = new THREE.Mesh(new THREE.TubeGeometry(singleCurve, 96, 0.048, 14, false), this.copperMat);
    singleMesh.castShadow = true;
    singleMesh.userData.partId = 'coil';
    this.singleCoilGroup.add(singleMesh);
    this.rotorGroup.add(this.singleCoilGroup);

    // --- Multi-turn (4-turn bundled) copper coil ---
    this.multiCoilGroup = new THREE.Group();
    const offsets = [-0.08, -0.027, 0.027, 0.08];
    offsets.forEach((off, idx) => {
      const rOff = this.coilR + off * 0.55;
      const yOff = (idx - 1.5) * 0.018;
      const zOff = (idx - 1.5) * 0.022;
      const curve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(-0.24, yOff, 1.38),
          new THREE.Vector3(-0.24, yOff, 1.00 + zOff),
          new THREE.Vector3(-rOff, yOff, 1.00 + zOff),
          new THREE.Vector3(-rOff, yOff, -1.00 - zOff),
          new THREE.Vector3(rOff, yOff, -1.00 - zOff),
          new THREE.Vector3(rOff, yOff, 1.00 + zOff),
          new THREE.Vector3(0.24, yOff, 1.00 + zOff),
          new THREE.Vector3(0.24, yOff, 1.38),
        ],
        false,
        'catmullrom',
        0.15
      );
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 84, 0.026, 10, false), this.copperMat);
      m.castShadow = true;
      m.userData.partId = 'coil';
      this.multiCoilGroup.add(m);
    });
    this.rotorGroup.add(this.multiCoilGroup);

    // --- Split-Ring Commutator (Red half on -X Side A, Blue half on +X Side B) ---
    this.commutatorGroup = new THREE.Group();
    this.commutatorGroup.position.set(0, 0, 1.44);

    // Core dark insulating cylinder inside commutator
    const insCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.24, 24),
      new THREE.MeshStandardMaterial({ color: 0x22262d, roughness: 0.75 })
    );
    insCore.rotation.x = Math.PI / 2;
    insCore.userData.partId = 'gap';
    this.commutatorGroup.add(insCore);

    // Arc = 152° -> leaves crisp 28° insulating gaps at top (+Y) and bottom (-Y)
    const arcRad = (152 * Math.PI) / 180;
    this.redRing = createSplitRingHalf(0.185, 0.27, 0.22, arcRad, 0xe53935, 'commutatorRed');
    this.redRing.rotation.z = Math.PI; // centered at -X (Side A)
    this.blueRing = createSplitRingHalf(0.185, 0.27, 0.22, arcRad, 0x0ea5e9, 'commutatorBlue');
    this.blueRing.rotation.z = 0; // centered at +X (Side B)

    this.commutatorGroup.add(this.redRing, this.blueRing);
    this.rotorGroup.add(this.commutatorGroup);

    // --- Flowing current markers along the full rectangular coil loop ---
    this.coilFlowCurve = singleCurve;
    this._tmpPos = new THREE.Vector3();
    this._tmpTan = new THREE.Vector3();
    this._upAxis = new THREE.Vector3(0, 1, 0);

    this.flowMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.72,
      roughness: 0.25,
      metalness: 0.12,
    });
    const coilFlowGeo = new THREE.ConeGeometry(0.064, 0.165, 14);
    this.coilFlowMarkers = [];
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(coilFlowGeo, this.flowMat);
      this.rotorGroup.add(m);
      this.coilFlowMarkers.push(m);
    }

    // --- Cross-section Sprites (odot / otimes / empty circle) attached in front of Side A & B ---
    this.texOdot = makeBadgeTexture('odot', '#FFFBEB', '#D97706', '#F59E0B');
    this.texOtimes = makeBadgeTexture('otimes', '#FFFBEB', '#D97706', '#F59E0B');
    this.texOpen = makeBadgeTexture('open', '#F3F4F6', '#6B7280', '#6B7280');

    this.badgeA = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texOdot, transparent: true }));
    this.badgeA.scale.set(0.32, 0.32, 0.32);
    this.badgeB = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texOtimes, transparent: true }));
    this.badgeB.scale.set(0.32, 0.32, 0.32);
    this.group.add(this.badgeA, this.badgeB);
  }

  _buildExternalCircuit() {
    // --- Stationary Carbon Brushes + DC Battery Circuit (shown when hasCommutator = true) ---
    this.brushCircuitGroup = new THREE.Group();
    this.group.add(this.brushCircuitGroup);

    const brushMat = new THREE.MeshStandardMaterial({
      color: 0x353b45,
      roughness: 0.72,
      metalness: 0.15,
    });
    const brushGeo = new RoundedBoxGeometry(0.18, 0.11, 0.24, 2, 0.015);
    this.brushL = new THREE.Mesh(brushGeo, brushMat);
    this.brushL.position.set(-0.36, 0, 1.44);
    this.brushL.castShadow = true;
    this.brushL.userData.partId = 'brushes';

    this.brushR = new THREE.Mesh(brushGeo, brushMat);
    this.brushR.position.set(0.36, 0, 1.44);
    this.brushR.castShadow = true;
    this.brushR.userData.partId = 'brushes';
    this.brushL.add(makeHitProxy(new THREE.BoxGeometry(0.28, 0.24, 0.34), 'brushes'));
    this.brushR.add(makeHitProxy(new THREE.BoxGeometry(0.28, 0.24, 0.34), 'brushes'));
    this.brushCircuitGroup.add(this.brushL, this.brushR);

    // External circuit wires from brushes down to battery
    this.extWireActiveMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.35,
      metalness: 0.35,
      emissive: 0xd97706,
      emissiveIntensity: 0.15,
    });
    this.extWireGreyMat = new THREE.MeshStandardMaterial({
      color: 0x7d8590,
      roughness: 0.6,
      metalness: 0.1,
    });

    this.extCurveL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.45, 0, 1.44),
      new THREE.Vector3(-0.85, 0, 1.44),
      new THREE.Vector3(-0.85, -1.02, 1.44),
      new THREE.Vector3(-0.18, -1.02, 1.44),
    ]);
    this.extCurveR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.45, 0, 1.44),
      new THREE.Vector3(0.85, 0, 1.44),
      new THREE.Vector3(0.85, -1.02, 1.44),
      new THREE.Vector3(0.18, -1.02, 1.44),
    ]);

    const wireL = new THREE.Mesh(new THREE.TubeGeometry(this.extCurveL, 48, 0.028, 10, false), this.extWireActiveMat);
    const wireR = new THREE.Mesh(new THREE.TubeGeometry(this.extCurveR, 48, 0.028, 10, false), this.extWireActiveMat);
    wireL.castShadow = true;
    wireR.castShadow = true;
    wireL.userData.partId = 'battery';
    wireR.userData.partId = 'battery';
    this.extWires = [wireL, wireR];
    this.brushCircuitGroup.add(wireL, wireR);

    // Flowing external current markers (6 per wire, world space)
    const extFlowGeo = new THREE.ConeGeometry(0.048, 0.135, 12);
    this.extFlowMarkersL = [];
    this.extFlowMarkersR = [];
    for (let i = 0; i < 6; i++) {
      const mL = new THREE.Mesh(extFlowGeo, this.flowMat);
      const mR = new THREE.Mesh(extFlowGeo, this.flowMat);
      this.group.add(mL, mR);
      this.extFlowMarkersL.push(mL);
      this.extFlowMarkersR.push(mR);
    }

    // 3D DC Battery Symbol at bottom center (+ Red Right, - Dark Left by default)
    this.batteryGroup = new THREE.Group();
    this.batteryGroup.position.set(0, -1.02, 1.44);
    const longPlate = new THREE.Mesh(
      new RoundedBoxGeometry(0.05, 0.42, 0.24, 2, 0.01),
      new THREE.MeshStandardMaterial({ color: 0xe53935, roughness: 0.35, metalness: 0.2 })
    );
    longPlate.position.x = 0.10;
    const shortPlate = new THREE.Mesh(
      new RoundedBoxGeometry(0.09, 0.22, 0.24, 2, 0.01),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.3 })
    );
    shortPlate.position.x = -0.10;
    const cellGap = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.04, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8 })
    );
    tagPart(longPlate, 'battery');
    tagPart(shortPlate, 'battery');
    tagPart(cellGap, 'battery');
    this.batteryGroup.add(longPlate, shortPlate, cellGap, makeHitProxy(new THREE.BoxGeometry(0.50, 0.56, 0.34), 'battery'));
    this.brushCircuitGroup.add(this.batteryGroup);

    // --- No-Commutator dynamic flexible direct leads + full DC battery ---
    this.directLeadsGroup = new THREE.Group();
    this.directWireA = new THREE.Mesh(new THREE.BufferGeometry(), this.extWireActiveMat);
    this.directWireB = new THREE.Mesh(new THREE.BufferGeometry(), this.extWireActiveMat);
    this.directWireA.castShadow = true;
    this.directWireB.castShadow = true;
    this.directWireA.userData.partId = 'battery';
    this.directWireB.userData.partId = 'battery';

    const jointGeo = new THREE.SphereGeometry(0.056, 14, 10);
    this.directJointA = new THREE.Mesh(jointGeo, this.copperMat);
    this.directJointB = new THREE.Mesh(jointGeo, this.copperMat);
    this.directJointA.castShadow = true;
    this.directJointB.castShadow = true;
    this.directJointA.userData.partId = 'coil';
    this.directJointB.userData.partId = 'coil';

    this.directBatteryGroup = new THREE.Group();
    this.directBatteryGroup.position.set(0, -1.02, 1.88);
    const dLongPlate = new THREE.Mesh(
      new RoundedBoxGeometry(0.05, 0.42, 0.24, 2, 0.01),
      new THREE.MeshStandardMaterial({ color: 0xe53935, roughness: 0.35, metalness: 0.2 })
    );
    dLongPlate.position.x = 0.10;
    const dShortPlate = new THREE.Mesh(
      new RoundedBoxGeometry(0.09, 0.22, 0.24, 2, 0.01),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.3 })
    );
    dShortPlate.position.x = -0.10;
    const dCellGap = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.04, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8 })
    );
    tagPart(dLongPlate, 'battery');
    tagPart(dShortPlate, 'battery');
    tagPart(dCellGap, 'battery');
    this.directBatteryGroup.add(dLongPlate, dShortPlate, dCellGap, makeHitProxy(new THREE.BoxGeometry(0.50, 0.56, 0.34), 'battery'));

    const grommetGeo = new THREE.TorusGeometry(0.044, 0.015, 10, 18);
    const grommetMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.25 });
    const grommetL = new THREE.Mesh(grommetGeo, grommetMat);
    grommetL.position.set(-0.24, 0, 1.88);
    const grommetR = new THREE.Mesh(grommetGeo, grommetMat);
    grommetR.position.set(0.24, 0, 1.88);
    tagPart(grommetL, 'battery');
    tagPart(grommetR, 'battery');

    this.directLeadsGroup.add(
      this.directWireA,
      this.directWireB,
      this.directJointA,
      this.directJointB,
      grommetL,
      grommetR,
      this.directBatteryGroup
    );
    this.group.add(this.directLeadsGroup);

    this._lastDirectTheta = NaN;
    this._lastDirectMulti = null;
    this._updateDirectLeads(0, true);
  }

  _updateDirectLeads(thetaRad, multiTurn) {
    const tau2 = Math.PI * 2;
    const normTheta = ((thetaRad % tau2) + tau2) % tau2;
    const rLead = multiTurn ? 0.24 : 0.22;
    const rEnd = 0.24;
    const z0 = 1.38;
    const z1 = 1.88;

    const xA = -rLead * Math.cos(normTheta);
    const yA = rLead * Math.sin(normTheta);
    this.directJointA.position.set(xA, yA, z0);
    this.directJointB.position.set(-xA, -yA, z0);

    const ptsA = [];
    const ptsB = [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const e = u * u * (3 - 2 * u);
      const z = z0 + (z1 - z0) * u;
      // Waist stays >= 0.18 so opposing strands stay >= 0.36 apart (>6x wire diameter)
      const r = rLead + (rEnd - rLead) * u - 0.04 * Math.sin(Math.PI * u);
      const angA = Math.PI - (1 - e) * normTheta;
      const angB = angA + Math.PI;
      ptsA.push(new THREE.Vector3(r * Math.cos(angA), r * Math.sin(angA), z));
      ptsB.push(new THREE.Vector3(r * Math.cos(angB), r * Math.sin(angB), z));
    }

    ptsA.push(
      new THREE.Vector3(-0.46, -0.22, 1.88),
      new THREE.Vector3(-0.56, -0.82, 1.88),
      new THREE.Vector3(-0.10, -1.02, 1.88)
    );
    ptsB.push(
      new THREE.Vector3(0.46, -0.22, 1.88),
      new THREE.Vector3(0.56, -0.82, 1.88),
      new THREE.Vector3(0.10, -1.02, 1.88)
    );

    const curveA = new THREE.CatmullRomCurve3(ptsA, false, 'centripetal', 0.5);
    const curveB = new THREE.CatmullRomCurve3(ptsB, false, 'centripetal', 0.5);
    this.directCurveA = curveA;
    this.directCurveB = curveB;

    this.directWireA.geometry.dispose();
    this.directWireB.geometry.dispose();
    this.directWireA.geometry = new THREE.TubeGeometry(curveA, 56, 0.026, 10, false);
    this.directWireB.geometry = new THREE.TubeGeometry(curveB, 56, 0.026, 10, false);

    this._lastDirectTheta = thetaRad;
    this._lastDirectMulti = multiTurn;
  }

  _placeFlowMarkers(markers, curve, count, dir, phase) {
    for (let i = 0; i < count; i++) {
      const m = markers[i];
      const rawU = (((i / count) + (dir > 0 ? phase : 1 - phase)) % 1 + 1) % 1;
      const u = 0.03 + rawU * 0.94;
      curve.getPointAt(u, this._tmpPos);
      curve.getTangentAt(u, this._tmpTan).multiplyScalar(dir).normalize();
      m.position.copy(this._tmpPos);
      m.quaternion.setFromUnitVectors(this._upAxis, this._tmpTan);
      m.visible = true;
    }
  }

  /**
   * Updates animated conventional-current flow markers along the coil loop & external wires.
   * Safe to call every frame independently of full scene updates.
   */
  updateCurrentFlow(state, opts = {}) {
    const { hasCommutator = true, circuitClosed = true, flowPhase = 0 } = opts;
    const phase = ((flowPhase % 1) + 1) % 1;
    const coilActive = state.iA !== 0;

    if (!coilActive) {
      this.coilFlowMarkers.forEach((m) => {
        m.visible = false;
      });
    } else {
      const coilDir = state.iA > 0 ? -1 : 1; // +1 odot on Side A flows curve u: 1 -> 0
      this._placeFlowMarkers(this.coilFlowMarkers, this.coilFlowCurve, this.coilFlowMarkers.length, coilDir, phase);
    }

    const extActive = circuitClosed && !state.inGap && coilActive;
    if (!extActive) {
      this.extFlowMarkersL.forEach((m) => {
        m.visible = false;
      });
      this.extFlowMarkersR.forEach((m) => {
        m.visible = false;
      });
    } else {
      const curveL = hasCommutator ? this.extCurveL : this.directCurveA;
      const curveR = hasCommutator ? this.extCurveR : this.directCurveB;
      // Default batSign=+1 (+ Right, - Left): Right flows battery->brush (u: 1->0), Left flows brush->battery (u: 0->1)
      const dirL = state.batSign > 0 ? 1 : -1;
      const dirR = state.batSign > 0 ? -1 : 1;
      this._placeFlowMarkers(this.extFlowMarkersL, curveL, this.extFlowMarkersL.length, dirL, phase);
      this._placeFlowMarkers(this.extFlowMarkersR, curveR, this.extFlowMarkersR.length, dirR, phase);
    }
  }

  _buildVectorsAndCues() {
    // Magnetic Force Arrows (Purple F) on Side A and Side B
    this.forceArrowA = makeArrowMesh(0x8b3dff, 0.048, 0.128, 0.26);
    this.forceArrowB = makeArrowMesh(0x8b3dff, 0.048, 0.128, 0.26);
    tagPart(this.forceArrowA, 'forceArrow');
    tagPart(this.forceArrowB, 'forceArrow');
    this.group.add(this.forceArrowA, this.forceArrowB);

    // Top Pink "INERTIA" curved arc arrow
    this.inertiaGroup = new THREE.Group();
    const inertiaMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xec4899,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    const arcGeo = new THREE.TorusGeometry(0.38, 0.036, 12, 32, Math.PI * 0.72);
    const arcMesh = new THREE.Mesh(arcGeo, inertiaMat);
    arcMesh.rotation.z = Math.PI * 0.14;
    const arcTip = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.20, 16), inertiaMat);
    arcTip.position.set(0.34, 0.16, 0);
    arcTip.rotation.z = -Math.PI * 0.78;
    this.inertiaGroup.add(arcMesh, arcTip);
    this.inertiaGroup.position.set(0, 1.05, 0.2);
    this.inertiaGroup.visible = false;
    this.group.add(this.inertiaGroup);

    // Stylized 3D Orange Eye indicator at bottom-front (mirroring attached diagram)
    this.eyeGroup = new THREE.Group();
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.38 });
    const scleraMat = new THREE.MeshStandardMaterial({ color: 0xfff7ed, roughness: 0.35 });
    const irisMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25 });

    const lid1 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.32, 10), eyeMat);
    lid1.rotation.z = Math.PI / 2 - 0.35;
    lid1.position.set(0, 0.07, 0);
    const lid2 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.32, 10), eyeMat);
    lid2.rotation.z = Math.PI / 2 + 0.35;
    lid2.position.set(0, -0.07, 0);
    const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 18, 14), scleraMat);
    eyeball.position.set(-0.02, 0, -0.03);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 10), irisMat);
    iris.position.set(-0.02, 0, -0.085);
    this.eyeGroup.add(lid1, lid2, eyeball, iris);
    this.eyeGroup.position.set(0, -0.38, 2.35);
    this.group.add(this.eyeGroup);
  }

  /**
   * Updates the 3D motor mesh orientations, materials, forces & indicators
   * deterministically from computed motor state.
   */
  applyState(state, opts = {}) {
    const {
      hasCommutator = true,
      multiTurn = true,
      showForces = true,
      showBField = true,
      showEye = false,
      showInertia = false,
      batteryReversed = false,
      polesSwapped = false,
      magnetEnabled = true,
      circuitClosed = true,
      assemblyMix = 1.0,
    } = opts;

    // 1. Poles & B-field
    if (!magnetEnabled) {
      this.poleLeft.material = this.matPoleOff;
      this.poleRight.material = this.matPoleOff;
    } else if (polesSwapped) {
      this.poleLeft.material = [this.matS, this.matS, this.matS, this.matS, this.matSFace, this.matS];
      this.poleRight.material = [this.matN, this.matN, this.matN, this.matN, this.matNFace, this.matN];
    } else {
      this.poleLeft.material = [this.matN, this.matN, this.matN, this.matN, this.matNFace, this.matN];
      this.poleRight.material = [this.matS, this.matS, this.matS, this.matS, this.matSFace, this.matS];
    }
    this.bFieldGroup.visible = Boolean(showBField && magnetEnabled);
    this.bArrows.forEach((arr) => {
      arr.rotation.z = polesSwapped ? Math.PI / 2 : -Math.PI / 2;
      arr.position.x = polesSwapped ? 0.95 : -0.95;
    });

    // 2. Rotor clockwise angle (negative Z rotation in Three.js rotates -X upward toward +Y!)
    this.rotorGroup.rotation.z = -state.thetaRad;
    this.singleCoilGroup.visible = !multiTurn;
    this.multiCoilGroup.visible = multiTurn;

    // 3. Commutator vs Direct Leads
    this.commutatorGroup.visible = hasCommutator;
    this.brushCircuitGroup.visible = hasCommutator;
    this.directLeadsGroup.visible = !hasCommutator;

    if (hasCommutator && assemblyMix < 1) {
      const s = Math.max(0.001, assemblyMix);
      this.commutatorGroup.scale.set(s, s, s);
      this.brushL.position.x = -0.36 - (1 - assemblyMix) * 0.45;
      this.brushR.position.x = 0.36 + (1 - assemblyMix) * 0.45;
      this.batteryGroup.position.y = -1.02 - (1 - assemblyMix) * 0.45;
    } else {
      this.commutatorGroup.scale.set(1, 1, 1);
      this.brushL.position.x = -0.36;
      this.brushR.position.x = 0.36;
      this.batteryGroup.position.y = -1.02;
    }

    // Battery polarity flip
    this.batteryGroup.rotation.y = batteryReversed ? Math.PI : 0;
    this.directBatteryGroup.rotation.y = batteryReversed ? Math.PI : 0;

    // 4. Open circuit grey tint at insulating gap or external switch open
    const isCircuitDead = !circuitClosed || state.inGap;
    const activeExtMat = isCircuitDead ? this.extWireGreyMat : this.extWireActiveMat;
    this.extWires.forEach((w) => {
      w.material = activeExtMat;
    });
    const directMat = !circuitClosed ? this.extWireGreyMat : this.extWireActiveMat;
    this.directWireA.material = directMat;
    this.directWireB.material = directMat;

    if (!hasCommutator && (state.thetaRad !== this._lastDirectTheta || multiTurn !== this._lastDirectMulti)) {
      this._updateDirectLeads(state.thetaRad, multiTurn);
    }

    // 5. Flowing current markers along coil loop & external circuit
    this.updateCurrentFlow(state, {
      hasCommutator,
      circuitClosed,
      flowPhase: opts.flowPhase ?? 0,
    });

    // 6. World positions of Side A & Side B front cross-sections
    const xA = -this.coilR * Math.cos(state.thetaRad);
    const yA = this.coilR * Math.sin(state.thetaRad);
    const xB = -xA;
    const yB = -yA;

    this.badgeA.position.set(xA, yA, 1.12);
    this.badgeB.position.set(xB, yB, 1.12);

    const pickTex = (iVal) => (iVal > 0 ? this.texOdot : iVal < 0 ? this.texOtimes : this.texOpen);
    this.badgeA.material.map = pickTex(state.iA);
    this.badgeB.material.map = pickTex(state.iB);

    // 7. Purple Magnetic Force Arrows F at Side A & Side B (vertical world Y)
    const fLen = 0.72 * state.turnScale;
    if (showForces && state.fAy !== 0) {
      this.forceArrowA.visible = true;
      this.forceArrowA.position.set(xA, yA, 0.08);
      this.forceArrowA.rotation.z = state.fAy > 0 ? 0 : Math.PI;
      this.forceArrowA.userData.setLength(fLen);

      this.forceArrowB.visible = true;
      this.forceArrowB.position.set(xB, yB, 0.08);
      this.forceArrowB.rotation.z = state.fBy > 0 ? 0 : Math.PI;
      this.forceArrowB.userData.setLength(fLen);
    } else {
      this.forceArrowA.visible = false;
      this.forceArrowB.visible = false;
    }

    // 8. Inertia arc + Eye
    this.inertiaGroup.visible = showInertia;
    this.eyeGroup.visible = showEye;
  }
}
