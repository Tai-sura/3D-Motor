import {
  WIDTH,
  HEIGHT,
  clamp01,
  mapRange,
  easeOutCubic,
  easeOutBack,
} from './motorPhysics.js';

const FONT_SANS = '"Noto Sans HK", sans-serif';
const FONT_SERIF = '"Noto Serif HK", serif';

function drawPill(ctx, x, y, w, h, r, fill, stroke = null, lineWidth = 2) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

function drawText(ctx, txt, x, y, alpha, {
  font = `700 54px ${FONT_SANS}`,
  color = '#1E242D',
  align = 'left',
  slideY = 0,
} = {}) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(txt, x, y + slideY);
  ctx.restore();
}

export function drawReelHud2D(ctx, frame, state) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);

  const act = state.act;

  // =====================================================================
  // ACT 1 (F0..104): Hook — Why does the coil jam at 90°?
  // =====================================================================
  if (act === 1) {
    const a1 = mapRange(frame, 0, 12, 0.35, 1, easeOutCubic);
    const a2 = mapRange(frame, 10, 24, 0, 1, easeOutCubic);

    drawPill(ctx, 88, 224, 904, 62, 14, 'rgba(245, 158, 11, 0.16)', 'rgba(245, 158, 11, 0.55)', 2);
    drawText(ctx, '⚡ HKDSE / IGCSE 必考：DC Motor 致命盲點', 114, 267, a1, {
      font: `700 34px ${FONT_SANS}`,
      color: '#FCD34D',
    });

    drawText(ctx, '點解條線圈轉半圈', 92, 370, a1, {
      font: `800 72px ${FONT_SANS}`,
      color: '#F8FAFC',
      slideY: (1 - a1) * 14,
    });
    drawText(ctx, '就卡死唔郁？', 92, 462, a2, {
      font: `800 72px ${FONT_SANS}`,
      color: '#FB7185',
      slideY: (1 - a2) * 14,
    });

    if (state.showInertiaBadge) {
      drawPill(ctx, 355, 535, 370, 62, 31, 'rgba(244, 114, 182, 0.22)', '#F472B6', 2.5);
      drawText(ctx, '⇒ Inertia 慣性衝過 90°', 540, 577, 1, {
        font: `700 32px ${FONT_SANS}`,
        color: '#FBCFE8',
        align: 'center',
      });
    }

    if (state.jamAlert > 0.05) {
      const ja = state.jamAlert;
      drawPill(ctx, 92, 1388, 820, 140, 18, 'rgba(225, 29, 72, 0.24)', '#FB7185', 3);
      drawText(ctx, '❌ 無換向器：過 90° 電流無反轉', 124, 1446, ja, {
        font: `700 42px ${FONT_SANS}`,
        color: '#FECDD3',
      });
      drawText(ctx, '反向磁力將線圈拉返垂直卡死！（電線亦會打結）', 124, 1500, ja, {
        font: `600 31px ${FONT_SANS}`,
        color: '#F8FAFC',
      });
    }
    return;
  }

  // =====================================================================
  // ACT 2 (F105..269): Front Orange Eye View + Realistic 3D Left-Hand Rule
  // =====================================================================
  if (act === 2) {
    const lf = frame - 105;
    if (lf < 40) {
      // 3.5..4.8s Perspective dive into Orange Eye
      const fin = mapRange(lf, 0, 14, 0, 1, easeOutCubic);
      drawPill(ctx, 88, 224, 620, 60, 14, 'rgba(249, 115, 22, 0.18)', '#FB923C', 2);
      drawText(ctx, '👁️ 切換至「線圈正面視角」', 114, 266, fin, {
        font: `700 36px ${FONT_SANS}`,
        color: '#FDBA74',
      });
      drawText(ctx, '看清點解會有順時針力矩', 92, 360, fin, {
        font: `800 58px ${FONT_SANS}`,
        color: '#F8FAFC',
      });
      return;
    }

    // F145..269: Orthographic front view with realistic 3D Fleming's Left Hand
    const fOrtho = lf - 40; // 0..124
    const fin = mapRange(fOrtho, 0, 14, 0, 1, easeOutCubic);
    const isRight = state.handMode === 'swipeToRight' && state.handMix > 0.45;

    drawPill(ctx, 88, 224, 600, 56, 14, 'rgba(139, 61, 255, 0.12)', 'rgba(139, 61, 255, 0.45)', 2);
    drawText(ctx, "Fleming's Left-Hand Rule 弗萊明左手定則", 112, 262, fin, {
      font: `700 29px ${FONT_SANS}`,
      color: '#6D28D9',
    });

    if (!isRight) {
      drawText(ctx, '左導線 ⊙ 電流出紙面', 92, 355, fin, {
        font: `800 56px ${FONT_SANS}`,
        color: '#1E242D',
      });
      drawText(ctx, 'B (N→S) ＋ I (⊙)  ⇒  磁力 F 向上 ↑', 92, 425, fin, {
        font: `700 40px ${FONT_SANS}`,
        color: '#6D28D9',
      });
    } else {
      const rIn = mapRange(state.handMix, 0.45, 0.9, 0, 1, easeOutCubic);
      drawText(ctx, '右導線 ⊗ 電流入紙面', 92, 355, rIn, {
        font: `800 56px ${FONT_SANS}`,
        color: '#1E242D',
      });
      drawText(ctx, 'B (N→S) ＋ I (⊗)  ⇒  磁力 F 向下 ↓', 92, 425, rIn, {
        font: `700 40px ${FONT_SANS}`,
        color: '#6D28D9',
      });
    }

    // Color legend strip at bottom safe zone
    drawPill(ctx, 88, 1410, 820, 88, 16, 'rgba(255, 255, 255, 0.88)', 'rgba(30, 36, 45, 0.15)', 2);
    ctx.save();
    ctx.font = `700 32px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#6D28D9';
    ctx.fillText('👍 F 磁力', 120, 1454);
    ctx.fillStyle = '#0284C7';
    ctx.fillText('☝️ B 磁場 (N→S)', 325, 1454);
    ctx.fillStyle = '#D97706';
    ctx.fillText('🖕 I 電流 (⊙/⊗)', 630, 1454);
    ctx.restore();
    return;
  }

  // =====================================================================
  // ACT 3 (F270..419): Without Commutator — 4 Textbook Stages
  // =====================================================================
  if (act === 3) {
    const lf = frame - 270;
    const fin = mapRange(lf, 0, 12, 0, 1, easeOutCubic);

    drawPill(ctx, 88, 224, 590, 56, 14, 'rgba(225, 29, 72, 0.12)', 'rgba(225, 29, 72, 0.45)', 2);
    drawText(ctx, '情況一：無換向器 (No Commutator)', 112, 262, fin, {
      font: `700 31px ${FONT_SANS}`,
      color: '#BE123C',
    });

    const stageTitles = [
      { main: '① 0° 水平位置：順時針啟動', sub: '左 ⊙ 受 F↑，右 ⊗ 受 F↓' },
      { main: '② 45° 傾斜：繼續順時針轉動', sub: '電流方向不變，力偶繼續推動' },
      { main: '③ 90° 垂直死點：靠 Inertia 衝過', sub: '兩力共線（力矩 = 0），靠慣性越過垂直線' },
      { main: '④ 過 90° 後：反向力矩拉返轉！', sub: 'I 無反轉 → 左仍↑右仍↓ → 震盪卡死' },
    ];
    const st = stageTitles[state.stageIndex] || stageTitles[0];

    drawText(ctx, st.main, 92, 355, fin, {
      font: `800 50px ${FONT_SANS}`,
      color: state.stageIndex === 3 ? '#BE123C' : '#1E242D',
    });
    drawText(ctx, st.sub, 92, 422, fin, {
      font: `600 35px ${FONT_SANS}`,
      color: '#475569',
    });

    if (state.showInertiaBadge) {
      drawPill(ctx, 350, 510, 380, 62, 31, 'rgba(244, 114, 182, 0.22)', '#DB2777', 2.5);
      drawText(ctx, '⇒ Inertia（慣性）推進', 540, 552, 1, {
        font: `700 32px ${FONT_SANS}`,
        color: '#9D174D',
        align: 'center',
      });
    }

    // 4-step progress pills at bottom safe zone
    const labels = ['0°', '45°', '90° 慣性', '>90° 卡死'];
    labels.forEach((lbl, idx) => {
      const active = idx === state.stageIndex;
      const bx = 92 + idx * 206;
      drawPill(
        ctx,
        bx,
        1390,
        190,
        74,
        14,
        active ? (idx === 3 ? '#BE123C' : '#1E293B') : 'rgba(255,255,255,0.8)',
        active ? null : 'rgba(30,36,45,0.2)',
        2
      );
      drawText(ctx, lbl, bx + 95, 1439, 1, {
        font: `700 30px ${FONT_SANS}`,
        color: active ? '#FFFFFF' : '#475569',
        align: 'center',
      });
    });
    return;
  }

  // =====================================================================
  // ACT 4 (F420..689): Split-Ring Commutator + Carbon Brushes Miracle
  // =====================================================================
  if (act === 4) {
    if (frame < 495) {
      // 4A: 3D Assembly
      const lf = frame - 420;
      const fin = mapRange(lf, 0, 14, 0, 1, easeOutCubic);
      drawPill(ctx, 88, 224, 710, 58, 14, 'rgba(14, 165, 233, 0.16)', '#38BDF8', 2);
      drawText(ctx, '情況二：加裝 Split-Ring Commutator ＋ 碳刷', 112, 264, fin, {
        font: `700 31px ${FONT_SANS}`,
        color: '#7DD3FC',
      });
      drawText(ctx, '點樣令線圈無限同向旋轉？', 92, 362, fin, {
        font: `800 60px ${FONT_SANS}`,
        color: '#F8FAFC',
      });
      drawText(ctx, '🔴紅半環 ＋ 🔵藍半環 ＋ 多匝銅線圈', 92, 434, fin, {
        font: `700 38px ${FONT_SANS}`,
        color: '#FDE68A',
      });
      return;
    }

    if (frame < 620) {
      // 4B: Orthographic Bullet-Time through 90° Gap & 105° Swap!
      const lf = frame - 495;
      const fin = mapRange(lf, 0, 10, 0, 1, easeOutCubic);

      if (state.stageIndex === 0) {
        drawPill(ctx, 88, 224, 620, 56, 14, 'rgba(245, 158, 11, 0.14)', '#D97706', 2);
        drawText(ctx, '① 0° → 50°：紅環接左刷 · 藍環接右刷', 112, 262, fin, {
          font: `700 31px ${FONT_SANS}`,
          color: '#B45309',
        });
        drawText(ctx, '左 ⊙⊙⊙⊙ (F↑) · 右 ⊗⊗⊗⊗ (F↓)', 92, 355, 1, {
          font: `800 46px ${FONT_SANS}`,
          color: '#1E242D',
        });
      } else if (state.stageIndex === 1) {
        drawPill(ctx, 88, 224, 730, 56, 14, 'rgba(100, 116, 139, 0.18)', '#475569', 2);
        drawText(ctx, '② 90° 慢鏡特寫：碳刷壓中絕緣縫隙 (Gap)！', 112, 262, 1, {
          font: `700 31px ${FONT_SANS}`,
          color: '#334155',
        });
        drawText(ctx, '電路斷開 ○○○○ (I = 0, F = 0)', 92, 355, 1, {
          font: `800 48px ${FONT_SANS}`,
          color: '#475569',
        });
        if (state.showInertiaBadge) {
          drawPill(ctx, 290, 405, 500, 62, 31, 'rgba(244, 114, 182, 0.24)', '#DB2777', 2.5);
          drawText(ctx, '⇒ 全靠 Inertia（慣性）衝過死點！', 540, 447, 1, {
            font: `700 32px ${FONT_SANS}`,
            color: '#9D174D',
            align: 'center',
          });
        }
      } else {
        drawPill(ctx, 88, 224, 730, 56, 14, 'rgba(16, 185, 129, 0.16)', '#059669', 2);
        drawText(ctx, '③ 過 90° 瞬間換向：紅／藍半環互換碳刷！', 112, 262, 1, {
          font: `700 31px ${FONT_SANS}`,
          color: '#047857',
        });
        drawText(ctx, '電流 I 立即反轉 → F 亦反轉 → 繼續順轉！', 92, 355, 1, {
          font: `800 43px ${FONT_SANS}`,
          color: '#065F46',
        });
      }

      // Bottom circuit status bar
      const inGap = state.motor.inGap;
      const swapped = state.motor.swapped;
      const barCol = inGap ? 'rgba(100,116,139,0.22)' : swapped ? 'rgba(16,185,129,0.18)' : 'rgba(245,158,11,0.18)';
      const borderCol = inGap ? '#64748B' : swapped ? '#10B981' : '#F59E0B';
      const statusTxt = inGap
        ? '🔌 斷路 (Open Circuit)：I = 0, F = 0 → 慣性滑行'
        : swapped
        ? '🔁 紅環已接右碳刷(⊗) · 藍環已接左碳刷(⊙) → 順時針加速！'
        : '🔋 閉合電路：紅環(⊙) F↑ ＋ 藍環(⊗) F↓ → 順時針';
      drawPill(ctx, 88, 1405, 820, 82, 16, barCol, borderCol, 2.5);
      drawText(ctx, statusTxt, 498, 1457, 1, {
        font: `700 28px ${FONT_SANS}`,
        color: '#1E242D',
        align: 'center',
      });
      return;
    }

    // 4C (F620..689): Triumphant continuous spin
    drawPill(ctx, 88, 224, 610, 58, 14, 'rgba(16, 185, 129, 0.22)', '#34D399', 2);
    drawText(ctx, '✅ 換向器每半圈反轉電流 I', 112, 264, 1, {
      font: `700 34px ${FONT_SANS}`,
      color: '#6EE7B7',
    });
    drawText(ctx, '馬達順時針高速暢順運轉！', 92, 362, 1, {
      font: `800 60px ${FONT_SANS}`,
      color: '#F8FAFC',
    });
    return;
  }

  // =====================================================================
  // ACT 5 (F690..899): 3-Step Exam Scoring Cheat-Sheet & Save CTA
  // =====================================================================
  const lf5 = frame - 690;
  const cardIn = mapRange(lf5, 0, 18, 0, 1, easeOutCubic);
  const s1In = mapRange(lf5, 14, 30, 0, 1, easeOutBack);
  const s2In = mapRange(lf5, 36, 52, 0, 1, easeOutBack);
  const s3In = mapRange(lf5, 58, 74, 0, 1, easeOutBack);
  const ctaIn = mapRange(lf5, 82, 100, 0, 1, easeOutCubic);

  drawText(ctx, 'Function of Commutator & Carbon Brushes', 96, 860, cardIn, {
    font: `italic 700 40px ${FONT_SERIF}`,
    color: '#FDE68A',
  });

  const drawStepBox = (y, num, enTxt, zhTxt, accent, a) => {
    if (a <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = clamp01(a);
    drawPill(ctx, 88, y, 815, 114, 16, 'rgba(15, 23, 42, 0.88)', accent, 2.5);
    drawText(ctx, `${num}. ${enTxt}`, 118, y + 52, 1, {
      font: `800 37px ${FONT_SANS}`,
      color: '#FFFFFF',
    });
    drawText(ctx, zhTxt, 118, y + 95, 1, {
      font: `600 29px ${FONT_SANS}`,
      color: '#CBD5E1',
    });
    ctx.restore();
  };

  drawStepBox(895, '1', 'Reverse direction of I', '每轉半圈反轉線圈內的電流方向', '#F59E0B', s1In);
  drawText(ctx, '⬇', 495, 1044, s2In, { font: `800 36px ${FONT_SANS}`, color: '#94A3B8', align: 'center' });
  drawStepBox(1055, '2', 'Reverse direction of F', '令線圈兩邊所受磁力方向反轉', '#A855F7', s2In);
  drawText(ctx, '⬇', 495, 1204, s3In, { font: `800 36px ${FONT_SANS}`, color: '#94A3B8', align: 'center' });
  drawStepBox(1215, '3', 'Coil rotates in the same direction', '保持同一方向持續轉動（碳刷防電線纏繞）', '#10B981', s3In);

  drawPill(ctx, 88, 1372, 815, 92, 18, 'rgba(249, 115, 22, 0.22)', '#FB923C', 2.5);
  drawText(ctx, '📌 截圖背熟 3 步滿分鏈！試玩 3D 互動網頁工具 👇', 495, 1430, ctaIn, {
    font: `800 34px ${FONT_SANS}`,
    color: '#FFEDD5',
    align: 'center',
  });
}
