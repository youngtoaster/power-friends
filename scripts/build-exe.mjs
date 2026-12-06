import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
const version = pkg.version;
const outDir = path.resolve('dist-native/windows');
const expectedExe = path.join(outDir, `POWER-FRIENDS-v${version}-Windows.exe`);

console.log(`Building standalone Windows portable EXE (v${version})...`);
const env = {
  ...process.env,
  CSC_IDENTITY_AUTO_DISCOVERY: 'false',
};

const cmd = process.platform === 'win32'
  ? 'npx.cmd electron-builder --windows portable --x64'
  : 'npx electron-builder --windows portable --x64';

execSync(cmd, { stdio: 'inherit', env });

if (!fs.existsSync(expectedExe)) {
  throw new Error(`Expected EXE not found at ${expectedExe}`);
}

const sizeMb = (fs.statSync(expectedExe).size / (1024 * 1024)).toFixed(2);
console.log(`Built Windows EXE: ${expectedExe} (${sizeMb} MB)`);
