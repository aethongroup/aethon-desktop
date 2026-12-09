// Package the island as a Windows app: win32-x64 unpacked, then set its icon
// and version resource with resedit (pure JS, so no Wine is needed).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const packager = require('@electron/packager').packager;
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

// portable zip + installer script beside it
execFileSync('zip', ['-qr', path.join(out, `LUCID-Island-${version}-win-x64.zip`), path.basename(appDir)], { cwd: out });
console.log('zip written');
