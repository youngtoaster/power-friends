import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const arg = process.argv[2] || 'patch';
const pkgPath = path.resolve('package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

function bumpSemver(current, mode) {
  if (mode === '--current') return current;
  if (/^\d+\.\d+\.\d+$/.test(mode)) return mode;
  const [maj, min, pat] = current.split('.').map(Number);
  if (mode === 'major') return `${maj + 1}.0.0`;
  if (mode === 'minor') return `${maj}.${min + 1}.0`;
  return `${maj}.${min}.${pat + 1}`;
}

const nextVersion = bumpSemver(pkg.version, arg);
if (nextVersion !== pkg.version) {
  pkg.version = nextVersion;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
  console.log(`Updated package.json version to ${nextVersion}`);
}

const gradlePath = path.resolve('android/app/build.gradle');
if (fs.existsSync(gradlePath)) {
  const parts = nextVersion.split('.').map(Number);
  const versionCode = parts[0] * 10000 + parts[1] * 100 + parts[2];
  let gradle = fs.readFileSync(gradlePath, 'utf8');
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${nextVersion}"`);
  fs.writeFileSync(gradlePath, gradle);
  console.log(`Updated Android versionCode=${versionCode}, versionName=${nextVersion}`);
}

const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const npxBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';

execSync(`${npmBin} run build`, { stdio: 'inherit' });
execSync(`${npmBin} run build:exe`, { stdio: 'inherit' });
execSync(`${npxBin} cap sync android`, { stdio: 'inherit' });
execSync(`${npmBin} run build:apk`, { stdio: 'inherit' });

const exePath = path.resolve(`dist-native/windows/POWER-FRIENDS-v${nextVersion}-Windows.exe`);
const apkPath = path.resolve(`dist-native/android/POWER-FRIENDS-v${nextVersion}-Android.apk`);
const tag = `v${nextVersion}`;

execSync('git add -A', { stdio: 'inherit' });
try {
  execSync(`git commit -m "Release ${tag}"`, { stdio: 'inherit' });
} catch {
  console.log('Nothing new to commit before tagging.');
}

execSync(`git tag -f ${tag}`, { stdio: 'inherit' });
execSync(`git push origin main`, { stdio: 'inherit' });
execSync(`git push -f origin ${tag}`, { stdio: 'inherit' });

const notes = [
  `POWER FRIENDS ${tag} — Standalone Release`,
  '',
  'Includes all 3D models, textures, fonts, audio, and built-in touch/gamepad/keyboard controls offline:',
  `- **Windows Standalone**: \`POWER-FRIENDS-v${nextVersion}-Windows.exe\` (portable single-file executable, double-click to play)`,
  `- **Android Standalone**: \`POWER-FRIENDS-v${nextVersion}-Android.apk\` (installable APK, no internet required for Solo or 2P Split-Screen)`,
].join('\n');

const notesFile = path.resolve('dist-native/RELEASE_NOTES.md');
fs.writeFileSync(notesFile, notes);

try {
  execSync(`gh release view ${tag}`, { stdio: 'ignore' });
  execSync(`gh release upload ${tag} "${exePath}" "${apkPath}" --clobber`, { stdio: 'inherit' });
} catch {
  execSync(`gh release create ${tag} "${exePath}" "${apkPath}" --title "POWER FRIENDS ${tag}" --notes-file "${notesFile}"`, {
    stdio: 'inherit',
  });
}

console.log(`Successfully published GitHub Release ${tag} with Windows EXE and Android APK.`);
