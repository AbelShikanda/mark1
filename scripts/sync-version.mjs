#!/usr/bin/env node
/**
 * Keep app version metadata in sync with the version computed by
 * semantic-release. Invoked from .releaserc.json via @semantic-release/exec:
 *
 *   node scripts/sync-version.mjs 1.2.3
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const version = (process.argv[2] || '').trim();
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error(`sync-version: expected a semantic version, received "${version}"`);
  process.exit(1);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function writeJson(file, value) {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function syncPackage(relativeDir) {
  const packageFile = path.join(root, relativeDir, 'package.json');
  if (!existsSync(packageFile)) return;
  const pkg = readJson(packageFile);
  pkg.version = version;
  writeJson(packageFile, pkg);

  const lockFile = path.join(root, relativeDir, 'package-lock.json');
  if (!existsSync(lockFile)) return;
  try {
    const lock = readJson(lockFile);
    if (typeof lock.version === 'string') lock.version = version;
    if (lock.packages && typeof lock.packages[''] === 'object' && lock.packages[''] !== null) {
      lock.packages[''].version = version;
    }
    writeJson(lockFile, lock);
  } catch (error) {
    console.warn(`sync-version: could not update ${path.relative(root, lockFile)}: ${error.message}`);
  }
}

syncPackage('');
syncPackage('frontend');

const backendVersion = path.join(root, 'backend', 'VERSION');
writeFileSync(backendVersion, `${version}\n`, 'utf8');

console.log(`sync-version: set app version to ${version}`);
