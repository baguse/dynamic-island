#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const shouldCommit = args.includes('--commit');
const targetArg = args.find((a) => !a.startsWith('-'));

const pkgPath = path.join(root, 'package.json');
const tauriConfPath = path.join(root, 'src-tauri', 'tauri.conf.json');
const cargoTomlPath = path.join(root, 'src-tauri', 'Cargo.toml');
const cargoLockPath = path.join(root, 'src-tauri', 'Cargo.lock');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const currentVersion = pkg.version;

function computeNextVersion(curr, arg) {
  if (!arg) {
    console.error(`Current version: ${curr}`);
    console.error('Usage: npm run version:bump -- <x.y.z | patch | minor | major> [--commit]');
    process.exit(1);
  }
  if (/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(arg)) {
    return arg;
  }
  const match = curr.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) {
    console.error(`Cannot parse current version "${curr}"`);
    process.exit(1);
  }
  let [, maj, min, pat] = match.map(Number);
  if (arg === 'patch') pat += 1;
  else if (arg === 'minor') {
    min += 1;
    pat = 0;
  } else if (arg === 'major') {
    maj += 1;
    min = 0;
    pat = 0;
  } else {
    console.error(`Invalid version argument "${arg}". Expected x.y.z, patch, minor, or major.`);
    process.exit(1);
  }
  return `${maj}.${min}.${pat}`;
}

const nextVersion = computeNextVersion(currentVersion, targetArg);

// 1. package.json
pkg.version = nextVersion;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');

// 2. src-tauri/tauri.conf.json
const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, 'utf8'));
tauriConf.version = nextVersion;
fs.writeFileSync(tauriConfPath, JSON.stringify(tauriConf, null, 2) + '\n');

// 3. src-tauri/Cargo.toml
const cargoToml = fs.readFileSync(cargoTomlPath, 'utf8');
const updatedCargoToml = cargoToml.replace(
  /(\[package\][\s\S]*?\nversion\s*=\s*")[^"]+(")/,
  `$1${nextVersion}$2`
);
fs.writeFileSync(cargoTomlPath, updatedCargoToml);

// 4. src-tauri/Cargo.lock
if (fs.existsSync(cargoLockPath)) {
  const cargoLock = fs.readFileSync(cargoLockPath, 'utf8');
  const updatedCargoLock = cargoLock.replace(
    /(\[\[package\]\]\r?\nname\s*=\s*"dynamic-island"\r?\nversion\s*=\s*")[^"]+(")/,
    `$1${nextVersion}$2`
  );
  fs.writeFileSync(cargoLockPath, updatedCargoLock);
}

console.log(`Version updated: ${currentVersion} -> ${nextVersion}`);
console.log('Updated: package.json, src-tauri/tauri.conf.json, src-tauri/Cargo.toml, src-tauri/Cargo.lock');

if (shouldCommit) {
  execSync(
    `git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml src-tauri/Cargo.lock && git commit -m "chore(release): bump version to ${nextVersion}"`,
    { cwd: root, stdio: 'inherit' }
  );
}
