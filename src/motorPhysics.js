export const FPS = 30;
export const TOTAL_FRAMES = 900; // 30.000 s exact
export const DURATION = 30.0;
export const WIDTH = 1080;
export const HEIGHT = 1920;

export function clamp(x, min, max) {
  return x < min ? min : x > max ? max : x;
}

export function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function mapRange(x, inMin, inMax, outMin, outMax, easeFn = null) {
  const raw = clamp01((x - inMin) / (inMax - inMin));
  const t = easeFn ? easeFn(raw) : raw;
  return outMin + (outMax - outMin) * t;
}

export function easeOutCubic(t) {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

export function easeInOutCubic(t) {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

export function easeOutExpo(t) {
  const u = clamp01(t);
  return u === 1 ? 1 : 1 - Math.pow(2, -10 * u);
}

export function easeOutBack(t, s = 1.55) {
  const u = clamp01(t) - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
}

/**
 * Exact physical state of the Simple DC Motor at coil angle thetaRad.
 * Convention looking from Front Orange Eye (+Z toward -Z):
 *   theta = 0 rad: Side A (Red half-ring) at Left (-X, y=0), Side B (Blue) at Right (+X, y=0).
 *   Increasing theta rotates CLOCKWISE:
 *     xA = -r * cos(theta), yA = +r * sin(theta)
 *     xB = +r * cos(theta), yB = -r * sin(theta)
 *   At theta = 90 deg (pi/2): Side A at Top (0, +r), Side B at Bottom (0, -r) -> vertical dead spot.
 *   At theta = 105 deg: Side A crossed to Top-Right (+X), Side B crossed to Bottom-Left (-X).
 */
export function computeMotorState({
  thetaRad,
  hasCommutator = true,
  multiTurn = true,
  batteryReversed = false,
  polesSwapped = false,
  magnetEnabled = true,
  circuitClosed = true,
}) {
  const tau2 = Math.PI * 2;
  const normAngle = ((thetaRad % tau2) + tau2) % tau2;
  const deg = (normAngle * 180) / Math.PI;

  const bDir = magnetEnabled ? (polesSwapped ? -1 : 1) : 0; // +1: N (Left) -> S (Right), 0: Magnet OFF
  const batSign = batteryReversed ? -1 : 1;

  // Insulating gap width +-9 deg around vertical 90 deg & 270 deg
  const halfGapRad = (9 * Math.PI) / 180;
  const dist90 = Math.abs(normAngle - Math.PI / 2);
  const dist270 = Math.abs(normAngle - (3 * Math.PI) / 2);
  const inGap = hasCommutator && (dist90 < halfGapRad || dist270 < halfGapRad);
  const openCircuit = !circuitClosed || inGap;

  const cosT = Math.cos(normAngle);
  let iA = 0; // +1 = out of page (odot), -1 = into page (otimes), 0 = open circuit
  let iB = 0;
  let swapped = false;

  if (!circuitClosed) {
    // External switch open -> zero current everywhere
    iA = 0;
    iB = 0;
  } else if (!hasCommutator) {
    // Fixed wires: Side A always keeps batSign, Side B keeps -batSign
    iA = batSign;
    iB = -batSign;
  } else if (inGap) {
    // Carbon brushes rest on the insulating gap -> open circuit I = 0
    iA = 0;
    iB = 0;
  } else if (cosT >= 0) {
    // Side A (Red half-ring) contacts Left Brush
    iA = batSign;
    iB = -batSign;
  } else {
    // Side A crossed past 90° and now contacts Right Brush -> CURRENT REVERSED!
    iA = -batSign;
    iB = batSign;
    swapped = true;
  }

  // Lorentz force F = I L x B: with L along +Z (odot = +1) and B along +X (+1) -> +Z x +X = +Y (UP)
  const fAy = iA * bDir;
  const fBy = iB * bDir;
  const turns = multiTurn ? 4 : 1;
  const turnScale = multiTurn ? 1.45 : 1.0; // visual cap for 3D arrows

  // Clockwise torque: proportional to N * B * I * A * cos(theta) in relative units
  const torqueCW = cosT * fAy * turns;
  const torqueMag = Math.abs(torqueCW);

  // Inertia cue strictly when brushes cross the insulating gap (I = 0)
  const nearDeadSpot = inGap;

  return {
    thetaRad,
    normAngle,
    deg,
    bDir,
    batSign,
    magnetEnabled,
    circuitClosed,
    inGap,
    openCircuit,
    swapped,
    iA,
    iB,
    fAy,
    fBy,
    turns,
    turnScale,
    torqueCW,
    torqueMag,
    nearDeadSpot,
  };
}

/**
 * Deterministic 900-frame timeline choreography for the 30.000s IG Reel.
 * Acts:
 *   1 (F0..104):   Hook — No-commutator coil starts CW, shoots past 90°, brakes & jams vertically
 *   2 (F105..269): Orange Eye front transition + Realistic 3D Fleming's Left Hand on Left & Right wires
 *   3 (F270..419): No-Commutator 4 stages (0°, 45°, 90° Inertia, 110°->90° Reversed braking torque)
 *   4 (F420..689): Split-Ring Commutator + Carbon Brushes + Multi-turn Assembly + 90° Gap Bullet-Time + Spin
 *   5 (F690..899): 3-Step Exam Scoring Chain + Continuous spinning motor hero + Save CTA
 */
export function buildReelTimeline() {
  const frames = new Array(TOTAL_FRAMES);

  for (let f = 0; f < TOTAL_FRAMES; f++) {
    let act = 1;
    let cameraMode = 'persp';
    let thetaDeg = 0;
    let hasCommutator = false;
    let multiTurn = false;
    let showForces = true;
    let showBField = true;
    let showEye = false;
    let showInertiaBadge = false;
    let handMode = 'none'; // 'none' | 'left' | 'right' | 'swipeToRight'
    let handMix = 0;
    let assemblyMix = 1;
    let jamAlert = 0;
    let stageIndex = 0;

    if (f < 105) {
      // ACT 1: Hook (F0..104, 0.0..3.5s) — Coil turns past 90° and jams!
      act = 1;
      cameraMode = 'persp';
      hasCommutator = false;
      multiTurn = false;
      if (f < 28) {
        // 0° -> 118° initial clockwise surge
        thetaDeg = mapRange(f, 0, 28, 8, 118, easeOutCubic);
      } else {
        // Damped oscillation back to vertical 90° dead spot!
        const dt = (f - 28) / FPS;
        thetaDeg = 90 + 28 * Math.exp(-2.1 * dt) * Math.cos(dt * 9.5);
      }
      jamAlert = smoothstep(38, 55, f);
      showInertiaBadge = f >= 20 && f <= 36;
    } else if (f < 270) {
      // ACT 2: Orange Eye Dive + Fleming's Left Hand Rule (F105..269, 3.5..9.0s)
      act = 2;
      hasCommutator = false;
      multiTurn = false;
      thetaDeg = 0;
      if (f < 145) {
        // Perspective camera dives into Orange Eye front perspective
        cameraMode = 'persp';
        handMode = 'none';
        showEye = true;
      } else {
        // Orthographic pure elevation for exact Fleming's Left Hand alignment
        cameraMode = 'ortho';
        if (f < 205) {
          handMode = 'left';
          handMix = mapRange(f, 145, 165, 0, 1, easeOutBack);
        } else {
          handMode = 'swipeToRight';
          handMix = mapRange(f, 205, 232, 0, 1, easeInOutCubic);
        }
      }
    } else if (f < 420) {
      // ACT 3: No-Commutator 4 Stages (F270..419, 9.0..14.0s)
      act = 3;
      cameraMode = 'ortho';
      hasCommutator = false;
      multiTurn = false;
      const lf = f - 270; // 0..149
      if (lf < 35) {
        stageIndex = 0;
        thetaDeg = mapRange(lf, 0, 18, 0, 4, easeOutCubic);
      } else if (lf < 70) {
        stageIndex = 1;
        thetaDeg = mapRange(lf, 35, 55, 4, 45, easeOutCubic);
      } else if (lf < 105) {
        stageIndex = 2;
        thetaDeg = mapRange(lf, 70, 90, 45, 90, easeOutCubic);
        showInertiaBadge = lf >= 78;
      } else {
        stageIndex = 3;
        const dt = (lf - 105) / FPS;
        // Overshoots to 112°, then reversed force pulls back toward 90°
        thetaDeg = 90 + 22 * Math.sin(clamp01(dt * 2.5) * Math.PI * 0.5) * Math.cos(dt * 6.0);
        if (lf < 126) thetaDeg = mapRange(lf, 105, 122, 90, 114, easeOutCubic);
        else thetaDeg = 90 + 24 * Math.exp(-2.8 * ((lf - 122) / FPS)) * Math.cos(((lf - 122) / FPS) * 7.5);
        jamAlert = smoothstep(115, 130, lf);
      }
    } else if (f < 690) {
      // ACT 4: Split-Ring Commutator + Carbon Brushes Miracle (F420..689, 14.0..23.0s)
      act = 4;
      hasCommutator = true;
      multiTurn = true;
      if (f < 495) {
        // 4A (F420..494): Isometric 3D assembly of Split-Ring, Brushes & Multi-Turn Coil
        cameraMode = 'persp';
        thetaDeg = 12;
        assemblyMix = mapRange(f, 426, 466, 0, 1, easeOutBack);
      } else if (f < 620) {
        // 4B (F495..619): Orthographic Front Bullet-Time through 90° Gap -> 108° Reversal!
        cameraMode = 'ortho';
        const lf = f - 495; // 0..124
        if (lf < 40) {
          stageIndex = 0; // 0° -> 50°
          thetaDeg = mapRange(lf, 0, 38, 0, 50, easeOutCubic);
        } else if (lf < 78) {
          stageIndex = 1; // 50° -> 90° insulating gap open circuit + Inertia
          thetaDeg = mapRange(lf, 40, 56, 50, 90, easeOutCubic);
          showInertiaBadge = lf >= 50;
        } else {
          stageIndex = 2; // 90° -> 135° brush swap + current reversal + right hand confirmation
          thetaDeg = mapRange(lf, 78, 115, 90, 140, easeOutCubic);
          if (lf >= 86) {
            handMode = 'right';
            handMix = mapRange(lf, 86, 102, 0, 1, easeOutBack);
          }
        }
      } else {
        // 4C (F620..689): Triumphant continuous high-speed 3D rotation
        cameraMode = 'persp';
        const lf = f - 620;
        thetaDeg = 140 + lf * 9.5;
      }
    } else {
      // ACT 5: 3-Step Exam Scoring Chain + Spinning Hero Motor + CTA (F690..899, 23.0..30.0s)
      act = 5;
      cameraMode = 'persp';
      hasCommutator = true;
      multiTurn = true;
      thetaDeg = (f - 690) * 6.5 + 30;
      showEye = false;
    }

    const thetaRad = (thetaDeg * Math.PI) / 180;
    const motor = computeMotorState({
      thetaRad,
      hasCommutator,
      multiTurn,
      batteryReversed: false,
      polesSwapped: false,
    });

    frames[f] = {
      frame: f,
      act,
      cameraMode,
      thetaDeg,
      thetaRad,
      hasCommutator,
      multiTurn,
      showForces,
      showBField,
      showEye,
      showInertiaBadge,
      handMode,
      handMix,
      assemblyMix,
      jamAlert,
      stageIndex,
      motor,
    };
  }

  return frames;
}
