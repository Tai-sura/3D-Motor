import { I18N } from './i18n.js';
import { computeMotorState } from './motorPhysics.js';

/**
 * Draws the synchronized 2D textbook cross-section diagram (N/S poles, B arrows,
 * 1-turn or 4-turn coil dots/crosses, purple Force arrows, rotating Red/Blue split-ring,
 * stationary carbon brushes, gold/grey battery circuit, Inertia indicator)
 * PLUS a live Torque tau(theta) waveform graph at the bottom.
 */
export function drawCrossSectionAndTorque(canvas, state, opts) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const {
    hasCommutator,
    multiTurn,
    batteryReversed,
    polesSwapped,
    magnetEnabled = true,
    circuitClosed = true,
    showBField = true,
    showForces = true,
    flowPhase = 0,
    animateCurrent = true,
    lang = 'zh',
  } = opts;
  const t = I18N[lang];

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, W, H);

  // =========================================================================
  // 1. UPPER PANEL: Synchronized 2D Front Eye Cross-Section
  // =========================================================================
  const cx = W * 0.5;
  const cy = H * 0.36;
  const rCoil = 112;

  // Magnet N & S Poles
  const leftPole = polesSwapped ? 'S' : 'N';
  const rightPole = polesSwapped ? 'N' : 'S';
  const drawPole = (x, label) => {
    const isN = label === 'N';
    ctx.save();
    if (!magnetEnabled) {
      ctx.fillStyle = '#CBD5E1';
      ctx.strokeStyle = '#64748B';
    } else {
      ctx.fillStyle = isN ? '#DC2626' : '#FFFFFF';
      ctx.strokeStyle = isN ? '#991B1B' : '#334155';
    }
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x - 24, cy - 86, 48, 172, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = !magnetEnabled ? '#475569' : isN ? '#FFFFFF' : '#1E3A8A';
    ctx.font = '800 34px "Noto Sans HK", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(magnetEnabled ? label : 'OFF', x, cy + 2);
    ctx.restore();
  };
  drawPole(cx - 178, leftPole);
  drawPole(cx + 178, rightPole);

  // B-Field Arrow (N -> S)
  const bDir = state.bDir;
  const drawArrow2D = (x0, y0, x1, y1, color, lw = 4, head = 11) => {
    const ang = Math.atan2(y1 - y0, x1 - x0);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - head * Math.cos(ang - 0.45), y1 - head * Math.sin(ang - 0.45));
    ctx.lineTo(x1 - head * Math.cos(ang + 0.45), y1 - head * Math.sin(ang + 0.45));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  if (!magnetEnabled) {
    ctx.save();
    ctx.fillStyle = '#64748B';
    ctx.font = '700 15px "Noto Sans HK", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('B = 0', cx, cy - 64);
    ctx.restore();
  } else if (showBField && bDir !== 0) {
    drawArrow2D(cx - 125 * bDir, cy - 58, cx + 125 * bDir, cy - 58, '#0284C7', 3.5, 11);
    ctx.fillStyle = '#0284C7';
    ctx.font = 'italic 700 22px "Noto Serif HK", serif';
    ctx.textAlign = 'center';
    ctx.fillText('B', cx + (bDir > 0 ? 110 : -110), cy - 72);
  }

  // External Circuit + Carbon Brushes / Flexible Direct Leads
  const ringR = 36;
  const drawBatterySymbol = (batY) => {
    // Conventional current (+ Right red long plate, - Left dark short plate by default)
    const rightLong = !batteryReversed;
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = rightLong ? 4 : 7;
    ctx.beginPath();
    ctx.moveTo(cx + 14, batY - (rightLong ? 18 : 9));
    ctx.lineTo(cx + 14, batY + (rightLong ? 18 : 9));
    ctx.stroke();

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = rightLong ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(cx - 14, batY - (rightLong ? 9 : 18));
    ctx.lineTo(cx - 14, batY + (rightLong ? 9 : 18));
    ctx.stroke();

    ctx.font = '700 15px "Noto Sans HK", sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText(rightLong ? '-' : '+', cx - 26, batY - 14);
    ctx.fillStyle = '#DC2626';
    ctx.fillText(rightLong ? '+' : '-', cx + 26, batY - 14);
  };

  if (hasCommutator) {
    const wireCol = state.inGap || !circuitClosed ? '#94A3B8' : '#F59E0B';
    const batY = cy + 122;
    ctx.save();
    ctx.strokeStyle = wireCol;
    ctx.lineWidth = 4;
    ctx.beginPath();
    // Left brush -> down to battery
    ctx.moveTo(cx - ringR - 14, cy);
    ctx.lineTo(cx - 102, cy);
    ctx.lineTo(cx - 102, batY);
    ctx.lineTo(cx - 16, batY);
    // Right brush -> down to battery (draw open switch gap if !circuitClosed)
    ctx.moveTo(cx + ringR + 14, cy);
    ctx.lineTo(cx + 102, cy);
    if (circuitClosed) {
      ctx.lineTo(cx + 102, batY);
      ctx.lineTo(cx + 16, batY);
    } else {
      ctx.lineTo(cx + 102, cy + 52);
      ctx.moveTo(cx + 102, cy + 78);
      ctx.lineTo(cx + 102, batY);
      ctx.lineTo(cx + 16, batY);
    }
    ctx.stroke();

    if (circuitClosed && !state.inGap && state.iA !== 0 && animateCurrent) {
      ctx.save();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 13]);
      // Left wire: brush -> battery (batSign > 0 moves forward along subpath)
      ctx.lineDashOffset = -flowPhase * 20 * state.batSign;
      ctx.beginPath();
      ctx.moveTo(cx - ringR - 14, cy);
      ctx.lineTo(cx - 102, cy);
      ctx.lineTo(cx - 102, batY);
      ctx.lineTo(cx - 16, batY);
      ctx.stroke();
      // Right wire: battery -> brush (batSign > 0 moves backward along subpath)
      ctx.lineDashOffset = flowPhase * 20 * state.batSign;
      ctx.beginPath();
      ctx.moveTo(cx + ringR + 14, cy);
      ctx.lineTo(cx + 102, cy);
      ctx.lineTo(cx + 102, batY);
      ctx.lineTo(cx + 16, batY);
      ctx.stroke();
      ctx.restore();
    }

    if (!circuitClosed) {
      ctx.strokeStyle = '#E11D48';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + 102, cy + 78);
      ctx.lineTo(cx + 120, cy + 55);
      ctx.stroke();
    }

    drawBatterySymbol(batY);

    // Carbon brushes (stationary grey blocks)
    ctx.fillStyle = '#475569';
    ctx.fillRect(cx - ringR - 20, cy - 8, 18, 16);
    ctx.fillRect(cx + ringR + 2, cy - 8, 18, 16);

    // Rotating Red / Blue Split-Ring Halves (theta=0 => Red Left, Blue Right)
    // Screen canvas Y points DOWN, so CW rotation adds +thetaRad
    const rot = state.thetaRad;
    const halfArc = (74 * Math.PI) / 180;
    const drawHalfRing = (centerAng, col) => {
      ctx.beginPath();
      ctx.strokeStyle = col;
      ctx.lineWidth = 10;
      ctx.lineCap = 'butt';
      ctx.arc(cx, cy, ringR, centerAng - halfArc, centerAng + halfArc);
      ctx.stroke();
    };
    drawHalfRing(Math.PI + rot, '#EF4444'); // Red (Side A)
    drawHalfRing(0 + rot, '#0EA5E9'); // Blue (Side B)
    ctx.restore();
  } else {
    // No Commutator: flexible direct wires from inner coil ends to fixed DC battery
    const cosT2 = Math.cos(state.thetaRad);
    const sinT2 = Math.sin(state.thetaRad);
    const rLead2d = 34;
    const lxA = cx - rLead2d * cosT2;
    const lyA = cy - rLead2d * sinT2;
    const lxB = cx + rLead2d * cosT2;
    const lyB = cy + rLead2d * sinT2;
    const batY = cy + 122;
    const wireCol = !circuitClosed ? '#94A3B8' : '#F59E0B';

    ctx.save();
    ctx.strokeStyle = wireCol;
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lxA, lyA);
    ctx.bezierCurveTo(lxA - 42, cy + 52, cx - 96, cy + 108, cx - 16, batY);
    ctx.moveTo(lxB, lyB);
    ctx.bezierCurveTo(lxB + 42, cy + 68, cx + 96, cy + 114, cx + 16, batY);
    ctx.stroke();

    if (circuitClosed && state.iA !== 0 && animateCurrent) {
      ctx.save();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 13]);
      ctx.lineDashOffset = -flowPhase * 20 * state.batSign;
      ctx.beginPath();
      ctx.moveTo(lxA, lyA);
      ctx.bezierCurveTo(lxA - 42, cy + 52, cx - 96, cy + 108, cx - 16, batY);
      ctx.stroke();
      ctx.lineDashOffset = flowPhase * 20 * state.batSign;
      ctx.beginPath();
      ctx.moveTo(lxB, lyB);
      ctx.bezierCurveTo(lxB + 42, cy + 68, cx + 96, cy + 114, cx + 16, batY);
      ctx.stroke();
      ctx.restore();
    }

    // Terminal solder dots at coil leads
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(lxA, lyA, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0284C7';
    ctx.beginPath();
    ctx.arc(lxB, lyB, 4.5, 0, Math.PI * 2);
    ctx.fill();

    if (!circuitClosed) {
      ctx.strokeStyle = '#E11D48';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + 58, batY - 4);
      ctx.lineTo(cx + 76, batY - 24);
      ctx.stroke();
    }

    drawBatterySymbol(batY);
    ctx.restore();
  }

  // Coil Wire Cross-Sections (Side A & Side B)
  // Clockwise on screen (Y down): Side A (-cosT, -sinT), Side B (+cosT, +sinT)
  const cosT = Math.cos(state.thetaRad);
  const sinT = Math.sin(state.thetaRad);
  const xA = cx - rCoil * cosT;
  const yA = cy - rCoil * sinT;
  const xB = cx + rCoil * cosT;
  const yB = cy + rCoil * sinT;

  // Coil plane bar
  ctx.save();
  ctx.strokeStyle = 'rgba(180, 83, 9, 0.32)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(xA, yA);
  ctx.lineTo(xB, yB);
  ctx.stroke();
  ctx.restore();

  const drawWireBundle = (wx, wy, iVal, forceDirY, ringTint) => {
    const count = multiTurn ? 4 : 1;
    const rDot = multiTurn ? 9.5 : 14;
    const spacing = multiTurn ? 18 : 0;
    // Perpendicular tilt along coil plane
    const tx = -sinT;
    const ty = cosT;

    for (let k = 0; k < count; k++) {
      const off = (k - (count - 1) / 2) * spacing;
      const px = wx + tx * off * 0.4;
      const py = wy + ty * off * 0.4;

      ctx.save();
      ctx.fillStyle = iVal === 0 ? '#FFFFFF' : '#FFFBEB';
      ctx.strokeStyle = iVal === 0 ? '#64748B' : ringTint;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(px, py, rDot, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (iVal > 0) {
        // odot (out of page)
        ctx.fillStyle = '#D97706';
        ctx.beginPath();
        ctx.arc(px, py, rDot * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else if (iVal < 0) {
        // otimes (into page)
        const d = rDot * 0.45;
        ctx.strokeStyle = '#D97706';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(px - d, py - d);
        ctx.lineTo(px + d, py + d);
        ctx.moveTo(px + d, py - d);
        ctx.lineTo(px - d, py + d);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Purple Force Arrow F (world UP = -Y on screen, DOWN = +Y)
    if (showForces && forceDirY !== 0) {
      const fLen = multiTurn ? 62 : 50;
      const yEnd = wy - forceDirY * fLen;
      drawArrow2D(wx, wy, wx, yEnd, '#7C3AED', 4.5, 11);
      ctx.fillStyle = '#6D28D9';
      ctx.font = 'italic 700 20px "Noto Serif HK", serif';
      ctx.textAlign = 'left';
      ctx.fillText('F', wx + 10, yEnd + (forceDirY > 0 ? 12 : -4));
    }
  };

  drawWireBundle(xA, yA, state.iA, state.fAy, hasCommutator ? '#DC2626' : '#D97706');
  drawWireBundle(xB, yB, state.iB, state.fBy, hasCommutator ? '#0284C7' : '#D97706');

  // Pink Inertia indicator strictly in gap (I = 0)
  if (state.inGap) {
    ctx.save();
    ctx.fillStyle = 'rgba(244, 114, 182, 0.22)';
    ctx.strokeStyle = '#DB2777';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 98, cy - rCoil - 46, 196, 30, 15);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9D174D';
    ctx.font = '700 14px "Noto Sans HK", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.inertiaBadge, cx, cy - rCoil - 31);
    ctx.restore();
  }

  // =========================================================================
  // 2. LOWER PANEL: Live Torque tau(theta) Waveform Graph (0°..360°, ±4 rel.)
  // =========================================================================
  const gx = 54;
  const gy = H * 0.72;
  const gw = W - 82;
  const gh = H * 0.215;
  const midY = gy + gh * 0.57;
  const maxTau = 4.2;
  const amp = (gh * 0.34) / maxTau;

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(gx - 12, gy - 16, gw + 24, gh + 38, 10);
  ctx.fill();
  ctx.stroke();

  // Horizontal dashed guides for ±1 and ±4 relative torque
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  for (const lvl of [4, 1, -1, -4]) {
    const yLvl = midY - lvl * amp;
    ctx.beginPath();
    ctx.moveTo(gx, yLvl);
    ctx.lineTo(gx + gw, yLvl);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Axes
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(gx, midY);
  ctx.lineTo(gx + gw, midY);
  ctx.moveTo(gx, gy + 14);
  ctx.lineTo(gx, gy + gh);
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = '600 10px "Noto Sans HK", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('+4', gx - 4, midY - 4 * amp + 3);
  ctx.fillText('0', gx - 4, midY + 3);
  ctx.fillText('-4', gx - 4, midY + 4 * amp + 3);

  ctx.fillStyle = '#475569';
  ctx.font = '700 13px "Noto Sans HK", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(t.torqueTitle, gx + 4, gy);
  ctx.fillStyle = '#64748B';
  ctx.textAlign = 'right';
  ctx.fillText('0°', gx + 14, gy + gh + 14);
  ctx.fillText('90°', gx + gw * 0.25, gy + gh + 14);
  ctx.fillText('180°', gx + gw * 0.5, gy + gh + 14);
  ctx.fillText('270°', gx + gw * 0.75, gy + gh + 14);
  ctx.fillText('360°', gx + gw, gy + gh + 14);

  // Waveform curve using exact physics computeMotorState (4x turns proportionality)
  ctx.strokeStyle = !magnetEnabled || !circuitClosed ? '#94A3B8' : hasCommutator ? '#059669' : '#DC2626';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 180; i++) {
    const deg = i * 2;
    const rad = (deg * Math.PI) / 180;
    const pt = computeMotorState({
      thetaRad: rad,
      hasCommutator,
      multiTurn,
      batteryReversed,
      polesSwapped,
      magnetEnabled,
      circuitClosed,
    });
    const px = gx + (deg / 360) * gw;
    const py = midY - pt.torqueCW * amp;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Moving dot at current normAngle
  const curX = gx + (state.deg / 360) * gw;
  const curY = midY - state.torqueCW * amp;
  const isDrivingSameWay = state.torqueCW * state.batSign * state.bDir >= 0;
  ctx.fillStyle = state.openCircuit || !magnetEnabled ? '#64748B' : isDrivingSameWay ? '#7C3AED' : '#DC2626';
  ctx.beginPath();
  ctx.arc(curX, curY, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}
