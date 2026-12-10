// Package the island as a Windows app: win32-x64 unpacked, then set its icon
// and version resource with resedit (pure JS, so no Wine is needed).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const packager = require('@electron/packager').packager;
const yazl = require('yazl');
const { NtExecutable, NtExecutableResource, Resource, Data } = require('resedit');

const root = process.cwd();
const out = path.join(root, 'dist');
const exeName = 'LUCID Island';
const version = require(path.join(root, 'package.json')).version;

const icon = path.join(root, 'assets', 'icon.ico');
if (!fs.existsSync(icon)) throw new Error('missing assets/icon.ico');

const paths = await packager({
  dir: root,
  out,
  name: exeName,
  platform: 'win32',
  arch: 'x64',
  overwrite: true,
  prune: true,
  asar: true,
  appVersion: version,
  buildVersion: version,
  win32metadata: {
    CompanyName: 'LUCID',
    FileDescription: 'LUCID Island',
    ProductName: 'LUCID Island',
    OriginalFilename: `${exeName}.exe`,
  },
  ignore: [/^\/dist/, /^\/tools\/shots/, /^\/\.git/],
});

const appDir = paths[0];
const exePath = path.join(appDir, `${exeName}.exe`);
console.log('packaged:', appDir);

// The desk agent ships beside the app in resources/agent, because the shell spawns
// it from there. One agent, one pipe: the island does not carry a second copy of
// the timer and the media session, it asks this one. A build that cannot find it
// fails here rather than shipping a shell that spawns nothing.
const agentSrc = path.join(root, '..', 'lucid-desk-agent-src');
if (!fs.existsSync(path.join(agentSrc, 'src', 'index.js'))) {
  throw new Error(`missing ${agentSrc}/src/index.js - the island spawns its agent from resources/agent and cannot ship without it`);
}
const agentDest = path.join(appDir, 'resources', 'agent');
fs.cpSync(agentSrc, agentDest, {
  recursive: true,
  filter: (src) => {
    const rel = path.relative(agentSrc, src).split(path.sep).join('/');
    if (rel === 'test' || rel.startsWith('test/')) return false;
    if (rel === '.github' || rel.startsWith('.github/')) return false;
    if (rel.endsWith('.md')) return false;
    return true;
  },
});
if (!fs.existsSync(path.join(agentDest, 'src', 'index.js'))) throw new Error('resources/agent/src/index.js is missing after the copy');
console.log('agent:', agentDest);

// icon + version resource
const exe = NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
const res = NtExecutableResource.from(exe);
const iconFile = Data.IconFile.from(fs.readFileSync(icon));
Resource.IconGroupEntry.replaceIconsForResource(
  res.entries, 1, 1033, iconFile.icons.map((i) => i.data),
);
const vis = Resource.VersionInfo.fromEntries(res.entries);
if (vis.length) {
  const vi = vis[0];
  vi.setStringValues({ lang: 1033, codepage: 1200 }, {
    CompanyName: 'LUCID',
    FileDescription: 'LUCID Island',
    ProductName: 'LUCID Island',
    OriginalFilename: `${exeName}.exe`,
    FileVersion: version,
    ProductVersion: version,
    LegalCopyright: 'LUCID',
  });
  vi.setFileVersion(...version.split('.').map(Number), 0);
  vi.setProductVersion(...version.split('.').map(Number), 0);
  vi.outputToResourceEntries(res.entries);
}
res.outputResource(exe);
fs.writeFileSync(exePath, Buffer.from(exe.generate()));
console.log('icon + version written:', exePath);

// Portable zip, written in JS so the script runs on the platform it targets.
// `zip` only exists on Unix, and this build has to run on a Windows runner and
// on a machine with no Unix tools at all.
//
// The archive is rooted at the app's own contents, not at the folder, so
// unzipping it puts "LUCID Island.exe" at the top level where a person can
// double-click it. The folder name lives in the archive's file name instead.
function zipDirectory(dir, outFile) {
  return new Promise((resolve, reject) => {
    const zip = new yazl.ZipFile();
    const walk = (current, prefix) => {
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) walk(full, rel);
        else zip.addFile(full, rel);
      }
    };
    walk(dir, '');
    zip.outputStream
      .pipe(fs.createWriteStream(outFile))
      .on('close', resolve)
      .on('error', reject);
    zip.end();
  });
}

const zipPath = path.join(out, `LUCID-Island-${version}-win-x64.zip`);
await zipDirectory(appDir, zipPath);
const zipMb = (fs.statSync(zipPath).size / 1048576).toFixed(0);
console.log('zip written:', zipPath, `${zipMb} MB, exe at archive root`);
