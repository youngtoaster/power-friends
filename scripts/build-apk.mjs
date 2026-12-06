import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
const version = pkg.version;
const isWindows = process.platform === 'win32';
const androidDir = path.resolve('android');

if (!fs.existsSync(androidDir)) {
  throw new Error('Android project not initialized yet. Run: npx cap add android');
}

const env = { ...process.env };
if (isWindows && !env.ANDROID_HOME && !env.ANDROID_SDK_ROOT) {
  const defaultSdk = path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
  if (fs.existsSync(defaultSdk)) {
    env.ANDROID_HOME = defaultSdk;
    env.ANDROID_SDK_ROOT = defaultSdk;
  }
}

console.log(`Building standalone Android APK (v${version})...`);
const gradleCmd = isWindows ? 'gradlew.bat assembleRelease --no-daemon' : './gradlew assembleRelease --no-daemon';
execSync(gradleCmd, { cwd: androidDir, stdio: 'inherit', env });

const releaseApk = path.join(androidDir, 'app/build/outputs/apk/release/app-release.apk');
const debugApk = path.join(androidDir, 'app/build/outputs/apk/debug/app-debug.apk');
const srcApk = fs.existsSync(releaseApk) ? releaseApk : debugApk;

if (!fs.existsSync(srcApk)) {
  throw new Error('Compiled APK not found after Gradle build.');
}

const outDir = path.resolve('dist-native/android');
fs.mkdirSync(outDir, { recursive: true });
const destApk = path.join(outDir, `POWER-FRIENDS-v${version}-Android.apk`);
fs.copyFileSync(srcApk, destApk);

const sizeMb = (fs.statSync(destApk).size / (1024 * 1024)).toFixed(2);
console.log(`Built Android APK: ${destApk} (${sizeMb} MB)`);
