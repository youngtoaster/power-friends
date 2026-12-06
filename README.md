# POWER FRIENDS

**POWER FRIENDS** is a 3D comic-styled open-world co-op action adventure featuring five super-powered cats, Armored Hero forms, Animal Mechs, and the combined **POWER TITAN** Giant Robot.

All 3D models, textures, fonts, audio, and touch/gamepad/keyboard controls are bundled inside the standalone builds — **no internet connection is required to play Solo or 2P Split-Screen**. Internet or local Wi-Fi is only needed for non-split-screen Online Co-op.

## Downloads (Standalone Releases)
Download the latest standalone binaries from [GitHub Releases](https://github.com/youngtoaster/power-friends/releases):
- **Windows**: `POWER-FRIENDS-v<version>-Windows.exe` (single portable executable — double-click and play)
- **Android**: `POWER-FRIENDS-v<version>-Android.apk` (installable APK — built-in multi-touch controls & gamepad support)

## Controls
- **Solo / P1 (Keyboard & Mouse)**: `WASD` Move • `Shift` Sprint • `Space` Jump / Pink Mech Flight • Drag Mouse / `Q`/`E` Camera • `F` or Right-Click Attack / Power Laser • `M` Morph • `Z` Animal Mech / Missiles • `G` Combine / Break Apart Giant Robot • `1–5` / `Tab` Switch Cat • `Esc` Pause / Menu • `F11` Fullscreen
- **2P Split-Screen (P2)**: `Arrow Keys` Move • `Right Shift` / `/` / `Num0` Jump • `K` Sprint • `I` / `Enter` Attack / Chest Laser • `U` Morph / Missiles • `O` Mech / Aegis Shield • `P` Switch Cat
- **PS5 / Xbox Controllers**: Left Stick Move • Right Stick Camera • Cross/A Jump • Square/X Attack • Triangle/Y Morph • Circle/B Mech • L1/LB Switch Cat • R1/RB Giant Robot • Options/Start Pause
- **Android / Touchscreens**: Built-in left virtual thumbstick, right-side swipe camera look, and action buttons for Attack/Laser, Jump/Fly, Morph, Mech/Missiles, and Giant Titan.

## Building & Releasing Updates
```bash
npm install
npm run build        # Build offline web bundle in dist/
npm run build:exe    # Build standalone Windows portable .exe
npm run build:apk    # Sync Capacitor & compile signed Android .apk
npm run release      # Bump patch version, build EXE + APK, push to GitHub, and publish Release
```
To release a specific version (e.g. `1.1.0` or `minor` / `major`):
```bash
node scripts/release.mjs minor
```
