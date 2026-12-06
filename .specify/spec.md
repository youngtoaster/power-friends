# POWER FRIENDS Specification

## Goals
1. Rebrand **Feline Force Five** to **POWER FRIENDS** across window titles, menu branding, HUD, voice/text callouts, save keys, and native packaging metadata.
2. Replace external CDN dependencies (`jsdelivr`, `gstatic.com/pillowfort`) with local bundled NPM packages, local persistence, and a built-in responsive touch gamepad/camera controller.
3. Build a 3D Main Menu diorama where the Giant Robot stands heroically in Central Plaza with all 5 kitties visibly posed sitting on its head and shoulders, accompanied by the official POWER FRIENDS logo and mode launch buttons (Solo, 2P Split-Screen, Online Co-op, Controls, Audio, Quit on Desktop).
4. Fix gameplay, physics, UI, and multiplayer bugs discovered during audit:
   - Fix P1/P2 `ShiftRight` key conflict in split-screen.
   - Fix `restartGame()` failing to clear active projectiles, action lights, mesh visibility, and transform state.
   - Fix rooftop citizens floating in mid-air if their supporting building collapses.
   - Fix projectiles passing straight through intact buildings.
   - Fix Online Co-op cat slot collision (both peers defaulting to Red Cat), un-cleared remote ownership on cat switch or disconnect, lack of remote attack VFX sync, and silent error handling.
   - Add Pause/Main Menu access during gameplay and responsive mobile HUD layout.
5. Package a standalone portable Windows `.exe` (Electron) and standalone signed Android `.apk` (Capacitor + Gradle), verify both, push source to GitHub, and publish `v1.0.0` release with both binaries attached.
