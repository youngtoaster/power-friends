# POWER FRIENDS Technical Plan

- **Web/Core Bundler**: Vite + TypeScript + `three@0.186.1` + `three-mesh-bvh@0.10.0`. Relative `./assets/...` paths served cleanly from `dist/`.
- **Branding & Assets**: Process uploaded `POWER FRIENDS` logo into transparent PNG (`public/assets/branding/power_friends_logo.png`), ICO (`build/icon.ico`), and Android mipmap icons (`android/app/src/main/res/mipmap-*`).
- **Main Menu Diorama**: Pose `giantGroup` at plaza center facing the camera; position all 5 `kitty` meshes using world/local measurements on `Head` crest and `ArmL`/`ArmR` shoulder pauldrons with custom sitting joint transforms and gentle idle ear/blink/tail animations.
- **Built-in Touch Controls**: Multi-touch virtual joystick (left), swipe camera look (canvas right/free touch), and tactile action buttons (Jump/Fly, Attack, Morph, Mech, Giant Robot, Switch Cat) rendered automatically on touch-capable screens or when toggled on.
- **Windows EXE**: Electron with a privileged custom `app://` protocol (avoiding `file://` fetch limitations with zero open network ports) packaged via `electron-builder` `portable` target into a single self-contained `.exe`.
- **Android APK**: Capacitor Android project (`androidScheme: 'https'`) bundling `dist/` offline inside `assets/public`, built into a directly installable signed `.apk` via Gradle.
- **GitHub & Releases**: Versioned git repository + `scripts/release.cjs` helper + GitHub Actions workflow + `gh release create v1.0.0` attaching the `.exe` and `.apk`.
