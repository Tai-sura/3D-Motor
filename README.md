# 3D Simple DC Motor Interactive Physics Lab (HKDSE / IGCSE)

An interactive bilingual (Traditional Chinese `zh-HK` / English) 3D DC Motor simulation built for HKDSE and IGCSE Physics classrooms.

## Features
- **Interactive 3D Motor Assembly** with OrbitControls, camera presets (3D Isometric, Eye Front View, Commutator Close-up), and click-to-inspect exam definitions for every part.
- **3D Fleming's Left-Hand Rule Model** dynamically aligned along the Left and Right coil sides (`F` Purple Thumb, `B` Cyan-Blue Index, `I` Gold Middle).
- **Live Physics Controls**:
  - Split-Ring Commutator + Carbon Brushes vs No Commutator (oscillates and jams vertically at 90°)
  - 1-Turn (`1.0×`) vs 4-Turn (`4.0×`) Coil torque scaling (`τ ∝ N B I A cos θ`)
  - What-If Polarity & Physics Switches: Battery Polarity (±), Magnet Poles (N↔S), Magnetic Field (`B = 0` switch), External Circuit (`I = 0` switch), plus visual overlay toggles
- **Synchronized 2D Exam Cross-Section & Live `τ(θ)` Torque Graph** + 3-Step Exam Marking Scheme & HKDSE↔IGCSE Glossary.
- **5-Question Interactive Exam Quiz** with auto-synced 3D demonstrations, summary review, retry-missed mode, and `localStorage` persistence.

## Local Development
Because this app uses native ES Modules (`<script type="importmap">`), serve the directory via any static HTTP server:

```bash
python -m http.server 8080
```
Then open `http://localhost:8080/index.html`.

## Credits & License
- **License**: [MIT](./LICENSE)
- **3D Engine**: Three.js r169 (MIT License), vendored under `vendor/three/`
- **3D Fleming's Left Hand Model**: Adapted from [`Tai-sura/PHY-Fleming-s-hands-rule`](https://github.com/Tai-sura/PHY-Fleming-s-hands-rule)
