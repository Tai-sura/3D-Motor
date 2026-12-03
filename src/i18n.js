/**
 * Full Bilingual (Traditional Chinese / English) Dictionary for
 * 3D Simple DC Motor Interactive Physics Lab (HKDSE / IGCSE).
 */

export const I18N = {
  zh: {
    appTitle: '3D 簡易直流馬達物理實驗室',
    appSubtitle: 'HKDSE / IGCSE 電磁學互動教具 · 含真人 3D 弗萊明左手定則',
    langBtn: 'English',
    view3d: '3D 斜角全景',
    viewEye: '👁️ 眼睛正面視角',
    viewCommutator: '換向器微距',
    resetAll: '重設全部',

    tabControls: '模擬控制',
    tabCrossSection: '考卷截面＋力矩圖',
    tabQuiz: '必考小測 (5題)',

    secMode: '馬達結構模式',
    modeNoComm: '無換向器 (No Commutator)',
    modeSplitRing: '開口換向器＋碳刷 (Split-Ring)',
    coilTurnsLabel: '線圈匝數',
    turnSingle: '單匝 (1-Turn)',
    turnMulti: '多匝 (4-Turn)',

    secPlayback: '角度與時間控制',
    play: '▶ 播放模擬',
    pause: '⏸ 暫停',
    slowMo: '0.2× 慢鏡',
    normalSpeed: '1.0× 常速',
    angleLabel: '線圈角度 θ',

    secShortcuts: '4 大必考定格捷徑',
    sc0: '0° 水平最大力矩',
    sc45: '45° 順時針加速',
    sc90: '90° 縫隙斷路 + 慣性',
    sc105: '105° 換向反轉 (I→F)',

    secWhatIf: 'What-If 變題實驗器',
    revBattery: '反轉電池正負極 (±)',
    swapPoles: '對調磁鐵南北極 (N↔S)',
    showB: '顯示磁場線 B (N→S)',
    showF: '顯示磁力箭頭 F',
    showEye: '顯示橙色眼睛視角標記',

    secHand: '3D 弗萊明左手定則模型 (GLB)',
    handOff: '隱藏左手',
    handLeft: '左導線',
    handRight: '右導線',
    handBoth: '雙手並排對比',

    statusLabel: '即時物理狀態',
    statusCW: '順時針加速轉動 (Clockwise Torque)',
    statusCCW: '逆時針轉動 (Anticlockwise Torque)',
    statusGap: '碳刷壓在絕緣縫隙 → 斷路 I = 0, F = 0 → 全靠慣性 (Inertia) 衝過垂直位！',
    statusBrake: '無換向器過 90°：I 未反轉 → 產生反向制動力矩拉回垂直卡死！',
    statusSwapped: '已過 90° 換向！紅／藍半環互換碳刷 → I 反轉 → F 反轉 → 繼續同向旋轉！',

    torqueTitle: '即時力矩 τ(θ) 波形圖',
    crossSectionTitle: '眼睛正面 2D 考卷截面與外電路',
    cheatTitle: '必背 3 步標準評分鏈 (Function of Commutator & Carbon Brushes)',
    cheat1: '1. Reverse direction of I（每轉半圈反轉線圈內的電流方向）',
    cheat2: '2. Reverse direction of F（反轉線圈兩邊所受的磁力方向）',
    cheat3: '3. Coil rotates in the same direction（令線圈保持同一方向持續轉動）',
    cheatNote: '碳刷 (Carbon Brushes) 亦能保持滑動接觸而不致電線纏繞打結。',

    clickHint: '💡 點擊左側 3D 模型任何零件（磁鐵、線圈、紅/藍半環、縫隙、碳刷、電池）可查看考試定義！',
    inspectorTitle: '3D 零件考綱詳解',
    close: '關閉',

    quizProgress: '問題',
    quizScore: '得分',
    quizDemoBtn: '🔬 3D 現場演示此題情境',
    quizNext: '下一題 →',
    quizRestart: '重新測驗',
    quizCorrect: '✅ 答對了！',
    quizWrong: '❌ 再想想！',
  },
  en: {
    appTitle: '3D Simple DC Motor Physics Lab',
    appSubtitle: "HKDSE / IGCSE Electromagnetism · with Realistic 3D Fleming's Left Hand",
    langBtn: '繁體中文',
    view3d: '3D Isometric',
    viewEye: '👁️ Eye Front View',
    viewCommutator: 'Commutator Close-up',
    resetAll: 'Reset All',

    tabControls: 'Controls',
    tabCrossSection: '2D Cross-Section',
    tabQuiz: 'Exam Quiz (5 Qs)',

    secMode: 'Motor Structure Mode',
    modeNoComm: 'No Commutator',
    modeSplitRing: 'Split-Ring + Carbon Brushes',
    coilTurnsLabel: 'Coil Turns',
    turnSingle: '1-Turn Coil',
    turnMulti: 'Multi-Turn (4-Turn)',

    secPlayback: 'Angle & Playback',
    play: '▶ Play',
    pause: '⏸ Pause',
    slowMo: '0.2× Slow-Mo',
    normalSpeed: '1.0× Normal',
    angleLabel: 'Coil Angle θ',

    secShortcuts: '4 Exam Keyframe Presets',
    sc0: '0° Max Torque',
    sc45: '45° Turning',
    sc90: '90° Gap Open + Inertia',
    sc105: '105° Current Reversal',

    secWhatIf: 'What-If Polarity Lab',
    revBattery: 'Reverse Battery Polarity (±)',
    swapPoles: 'Swap Magnet Poles (N↔S)',
    showB: 'Show Magnetic Field B (N→S)',
    showF: 'Show Force Arrows F',
    showEye: 'Show Orange Eye Marker',

    secHand: "3D Fleming's Left-Hand Model (GLB)",
    handOff: 'Hide Hand',
    handLeft: 'Left Wire',
    handRight: 'Right Wire',
    handBoth: 'Both Sides',

    statusLabel: 'Live Physics Status',
    statusCW: 'Clockwise Torque Driving Rotation',
    statusCCW: 'Anticlockwise Torque Driving Rotation',
    statusGap: 'Brushes on Insulating Gap → Open Circuit (I = 0, F = 0) → Inertia carries coil past vertical!',
    statusBrake: 'No Commutator past 90°: I not reversed → Opposing torque brakes & jams coil vertically!',
    statusSwapped: 'Past 90°! Half-rings swapped brushes → Reverse I → Reverse F → Continues same direction!',

    torqueTitle: 'Live Torque τ(θ) Waveform',
    crossSectionTitle: 'Front Eye 2D Cross-Section & Circuit',
    cheatTitle: '3-Step Exam Marking Scheme (Function of Commutator & Carbon Brushes)',
    cheat1: '1. Reverse direction of I (every half turn)',
    cheat2: '2. Reverse direction of F (on both sides of the coil)',
    cheat3: '3. Coil rotates in the same direction (continuously)',
    cheatNote: 'Carbon brushes maintain sliding electrical contact without twisting external wires.',

    clickHint: '💡 Click any 3D part (Magnet N/S, Coil, Red/Blue Ring, Gap, Brushes, Battery) to inspect its exam definition!',
    inspectorTitle: '3D Part Inspector',
    close: 'Close',

    quizProgress: 'Question',
    quizScore: 'Score',
    quizDemoBtn: '🔬 Demo This in 3D',
    quizNext: 'Next →',
    quizRestart: 'Restart Quiz',
    quizCorrect: '✅ Correct!',
    quizWrong: '❌ Not quite!',
  },
};

export const PART_INFO = {
  magnetN: {
    zh: { name: 'N 極磁鐵（北極・紅）', desc: '提供由 N 極指向 S 極的均勻磁場 B。對調磁鐵 N↔S 會令磁場 B 與磁力 F 同時反轉，馬達反方向轉動。' },
    en: { name: 'North Magnetic Pole (Red)', desc: 'Produces uniform magnetic field B directed from N to S. Swapping N↔S reverses B and F, reversing rotation.' },
  },
  magnetS: {
    zh: { name: 'S 極磁鐵（南極・白/藍）', desc: '接收來自 N 極的磁力線 B。U 型導磁軛 (Yoke) 集中磁通量，增強線圈受力。' },
    en: { name: 'South Magnetic Pole (White/Blue)', desc: 'Receives magnetic field lines B from North pole. The U-shaped yoke concentrates magnetic flux.' },
  },
  magnetYoke: {
    zh: { name: 'U 型軟鐵導磁軛', desc: '固定 N、S 兩極並構成閉合磁路，減少漏磁以增強中間氣隙的磁場強度 B。' },
    en: { name: 'U-Shaped Soft-Iron Yoke', desc: 'Supports the poles and channels magnetic flux cleanly across the air gap.' },
  },
  bField: {
    zh: { name: '磁場 B (Magnetic Field)', desc: '方向由 N 指向 S。應用弗萊明左手定則時，將左手食指（綠色 B）對準此方向。' },
    en: { name: 'Magnetic Field B', desc: 'Directed from N to S. Point your Left-Hand Index finger (green B) along these arrows.' },
  },
  coil: {
    zh: { name: '多匝銅線圈 (Armature Coil)', desc: '載流導線置於磁場中會受磁力 F = BIL。改用多匝線圈 (Multi-turn) 可倍增受力與轉動力矩。' },
    en: { name: 'Multi-Turn Copper Coil', desc: 'Carries current I inside field B (F = BIL). Increasing coil turns multiplies the turning moment (torque).' },
  },
  commutatorRed: {
    zh: { name: '開口換向器 — 紅半環 (Split-Ring Half A)', desc: '固定於線圈左端並隨線圈一同旋轉。每轉半圈 (過 90°)，會由左碳刷換至接觸右碳刷，從而反轉電流 I！' },
    en: { name: 'Split-Ring Half A (Red)', desc: 'Rotates with the coil. Every half-turn past 90°, it switches from the left brush to the right brush, reversing current I.' },
  },
  commutatorBlue: {
    zh: { name: '開口換向器 — 藍半環 (Split-Ring Half B)', desc: '固定於線圈右端並隨之旋轉。與紅半環互為鏡像，確保無論哪一邊轉到左側永遠流出 ⊙、右側永遠流入 ⊗。' },
    en: { name: 'Split-Ring Half B (Blue)', desc: 'Rotates with coil Side B. Swapping brushes every 180° keeps current ⊙ on the left and ⊗ on the right.' },
  },
  gap: {
    zh: { name: '絕緣縫隙 (Insulating Gap)', desc: '當線圈轉至垂直位 (90° / 270°)，碳刷剛好壓在此絕緣隙上，電路暫時斷開 (I = 0, F = 0)，線圈靠慣性 (Inertia) 越過垂直線。' },
    en: { name: 'Insulating Gap', desc: 'At 90°/270°, brushes cross this insulating gap: circuit opens briefly (I = 0, F = 0) while inertia carries the coil past vertical.' },
  },
  brushes: {
    zh: { name: '固定石墨碳刷 (Stationary Carbon Brushes)', desc: '固定不動並輕壓旋轉中的換向環，把外電路電池的電流傳入線圈，同時避免電線因轉動而扭曲打結。' },
    en: { name: 'Stationary Carbon Brushes', desc: 'Conductive graphite blocks pressed against the spinning split-ring to supply current without twisting wires.' },
  },
  battery: {
    zh: { name: '直流電源 (DC Battery)', desc: '提供單向直流電。反轉電池正負極 (±) 會反轉電流 I 與磁力 F，令馬達改為逆時針轉動。' },
    en: { name: 'DC Battery Supply', desc: 'Supplies direct current. Reversing battery polarity flips I and F, reversing motor spin direction.' },
  },
  forceArrow: {
    zh: { name: '磁力 F (Magnetic Force)', desc: '由弗萊明左手定則決定（拇指 F）。兩邊等大反向的垂直力形成力偶 (Couple)，驅動線圈轉動。' },
    en: { name: 'Magnetic Force F', desc: 'Found via Fleming’s Left-Hand Rule (Thumb). Equal and opposite forces on both sides create a turning couple.' },
  },
};

export const QUIZ_QUESTIONS = [
  {
    id: 1,
    demo: { thetaDeg: 0, hasCommutator: true, multiTurn: true, batteryReversed: false, polesSwapped: false, hand: 'left' },
    zh: {
      q: '1. 由正面（橙色眼睛）望入線圈，左邊導線電流出紙面 (⊙)，磁場由左(N)向右(S)。用左手定則判斷左邊導線所受磁力方向？',
      opts: ['A. 向上 ↑', 'B. 向下 ↓', 'C. 向左 ←', 'D. 向右 →'],
      ans: 0,
      exp: '左手食指(B)向右(N→S)，中指(I)指向出紙面(⊙)，拇指(F)自然指向「向上 ↑」。同時右邊導線 ⊗ 受力「向下 ↓」，形成順時針力偶。',
    },
    en: {
      q: '1. Viewing from the front orange eye, the left wire carries current out of page (⊙) in a Left→Right field B (N→S). What is the direction of force F?',
      opts: ['A. Upwards ↑', 'B. Downwards ↓', 'C. Left ←', 'D. Right →'],
      ans: 0,
      exp: 'Point Left Index (B) right (N→S) and Middle finger (I) out of the page (⊙) → Thumb (F) points UPWARDS ↑.',
    },
  },
  {
    id: 2,
    demo: { thetaDeg: 90, hasCommutator: true, multiTurn: true, batteryReversed: false, polesSwapped: false, hand: 'none' },
    zh: {
      q: '2. 當線圈轉到 90° 垂直位置時，碳刷剛好接觸換向器的絕緣縫隙 (Gap)，此時電路呈斷路 (I = 0, F = 0)。線圈點解唔會停低？',
      opts: ['A. 因為磁力仲係最大', 'B. 靠線圈的慣性 (Inertia) 衝過垂直位', 'C. 因為碳刷自己會推郁線圈', 'D. 因為電池電壓瞬間倍增'],
      ans: 1,
      exp: '必考滿分關鍵字：在 90° 時 I = 0、F = 0，全靠線圈自身的「慣性 (Inertia)」帶過垂直死點，隨即重新接通對側碳刷。',
    },
    en: {
      q: '2. At 90° vertical, brushes cross the insulating gap so I = 0 and F = 0. Why does the coil not stop there?',
      opts: ['A. Magnetic force is maximum at 90°', 'B. Inertia carries the coil past the vertical position', 'C. Brushes physically push the coil', 'D. Battery voltage doubles'],
      ans: 1,
      exp: 'Key exam answer: Even with I = 0 and F = 0 at the gap, the coil’s inertia carries it past the vertical dead spot.',
    },
  },
  {
    id: 3,
    demo: { thetaDeg: 112, hasCommutator: false, multiTurn: false, batteryReversed: false, polesSwapped: false, hand: 'none' },
    zh: {
      q: '3. 如果唔裝開口換向器（No Commutator），當線圈靠慣性衝過 90° 到達 110° 時會發生咩事？',
      opts: ['A. 繼續順時針加速', 'B. 因為 I 無反轉，反向力矩將線圈拉回垂直位震盪並卡死', 'C. 線圈會向上飛出磁場', 'D. 電流會自動變成零'],
      ans: 1,
      exp: '無換向器時，轉過右邊的導線依然流出 ⊙（受 F↑），轉過左邊的依然流入 ⊗（受 F↓），變成「逆時針制動力矩」拉回 90° 卡死。',
    },
    en: {
      q: '3. Without a split-ring commutator, what happens when inertia carries the coil past 90° (e.g. to 110°)?',
      opts: ['A. It keeps spinning clockwise', 'B. Unreversed I creates an opposing torque that pulls it back to jam vertically', 'C. It flies upward out of the magnet', 'D. Current permanently stops'],
      ans: 1,
      exp: 'Because I does not reverse, forces stay in the same directions (now opposing clockwise motion), oscillating the coil to a stop at 90°.',
    },
  },
  {
    id: 4,
    demo: { thetaDeg: 105, hasCommutator: true, multiTurn: true, batteryReversed: false, polesSwapped: false, hand: 'right' },
    zh: {
      q: '4. 考試問「開口換向器 (Split-ring commutator) 的作用」，標準 3 步因果鏈是甚麼？',
      opts: [
        'A. 增強磁場 → 增加電流 → 減少摩擦',
        'B. 反轉電流 I 方向 → 反轉磁力 F 方向 → 線圈同向持續轉動',
        'C. 保持電流不變 → 保持磁力不變 → 線圈停於水平',
        'D. 把交流電變成靜電',
      ],
      ans: 1,
      exp: '必背 3 步滿分句式：(1) Reverse direction of I → (2) Reverse direction of F → (3) Coil rotates in the same direction。',
    },
    en: {
      q: '4. Which 3-step chain correctly explains the function of the split-ring commutator?',
      opts: [
        'A. Increase B → Increase I → Reduce friction',
        'B. Reverse direction of I → Reverse direction of F → Coil rotates in the same direction',
        'C. Keep I constant → Keep F constant → Stop horizontally',
        'D. Convert AC to static charge',
      ],
      ans: 1,
      exp: 'Exact marking scheme chain: Reverse direction of I → Reverse direction of F → Coil rotates in the same direction.',
    },
  },
  {
    id: 5,
    demo: { thetaDeg: 15, hasCommutator: true, multiTurn: true, batteryReversed: true, polesSwapped: true, hand: 'left' },
    zh: {
      q: '5. 【高階變題】若同時「反轉電池正負極 (±)」並且「對調磁鐵南北極 (N↔S)」，馬達的轉向會如何改變？',
      opts: ['A. 變成逆時針轉', 'B. 完全停止轉動', 'C. 轉向不變（仍然順時針）', 'D. 速度會變成零'],
      ans: 2,
      exp: '負負得正！I 反轉一次、B 又反轉一次，磁力 F = I L × B 兩次反轉後方向維持不變，所以轉向不變！（可在左方工具同時勾選兩個按鈕實測）',
    },
    en: {
      q: '5. [Challenge] If BOTH the battery polarity (±) AND magnet poles (N↔S) are reversed simultaneously, how does rotation change?',
      opts: ['A. Reverses to anticlockwise', 'B. Stops completely', 'C. Direction stays the same (still clockwise)', 'D. Speed drops to zero'],
      ans: 2,
      exp: 'Reversing both I and B leaves F = I L × B unchanged! Try toggling both What-If switches in the Controls tab to see it live.',
    },
  },
];
