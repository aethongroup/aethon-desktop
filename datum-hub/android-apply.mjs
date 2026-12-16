// Everything the generated Capacitor project needs to be the hub, applied after `npx cap add android`
// so the scaffold is never committed and can never drift from Capacitor's own template.
//
// Run as: node android-apply.mjs <version>
import fs from 'node:fs';
import path from 'node:path';

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version || '')) {
  console.error(`android-apply: the version has to look like 1.0.0, got '${version}'`);
  process.exit(1);
}

const root = path.resolve('android');
const app = path.join(root, 'app');
const res = path.join(app, 'src', 'main', 'res');
const need = p => { if (!fs.existsSync(p)) { console.error(`android-apply: missing ${p} - was 'npx cap add android' run?`); process.exit(1); } };
need(app);
need(res);

// 1. The mark, at every density Android asks for. No plate behind it, transparent.
const densities = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [density, size] of Object.entries(densities)) {
  const dir = path.join(res, `mipmap-${density}`);
  fs.mkdirSync(dir, { recursive: true });
  const src = path.join('build', 'android-icons', `icon-${size}.png`);
  if (!fs.existsSync(src)) { console.error(`android-apply: missing ${src}`); process.exit(1); }
  fs.copyFileSync(src, path.join(dir, 'ic_launcher.png'));
  fs.copyFileSync(src, path.join(dir, 'ic_launcher_round.png'));
  fs.copyFileSync(src, path.join(dir, 'ic_launcher_foreground.png'));
}
// A 512 icon for stores and share sheets, beside the rest.
fs.mkdirSync(path.join(res, 'mipmap-anydpi-v26'), { recursive: true });
fs.copyFileSync(path.join('build', 'android-icons', 'icon-512.png'), path.join(res, 'icon-512.png'));

// 2. Full screen: no action bar, no status bar drawn over the app, and the app's own colours.
fs.writeFileSync(path.join(res, 'values', 'styles.xml'), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:windowFullscreen">true</item>
        <item name="android:windowDrawsSystemBarBackgrounds">true</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
        <item name="android:windowBackground">@color/datumBackground</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
    </style>
</resources>
`);
fs.writeFileSync(path.join(res, 'values', 'colors.xml'), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="datumBackground">#08090C</color>
    <color name="colorPrimary">#3F5FD8</color>
    <color name="colorPrimaryDark">#08090C</color>
    <color name="colorAccent">#3F5FD8</color>
</resources>
`);

// 3. The version the package carries, read from the same tag as the desktop builds.
const gradlePath = path.join(app, 'build.gradle');
let gradle = fs.readFileSync(gradlePath, 'utf8');
const [maj, min, pat] = version.split('.').map(Number);
const code = maj * 10000 + min * 100 + pat;
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${code}`);
gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${version}"`);
if (!/versionCode\s+\d+/.test(gradle) || !gradle.includes(`versionName "${version}"`)) {
  console.error('android-apply: could not set versionCode/versionName in app/build.gradle');
  process.exit(1);
}
fs.writeFileSync(gradlePath, gradle);

// 4. Signing. The key is the hub's own - a phone will not take a build signed by another app's key,
// and a debug-signed build would poison every later update. The keystore arrives from the signing
// environment and is never in the repository.
fs.writeFileSync(path.join(app, 'signing.gradle'), `android {
    signingConfigs {
        release {
            storeFile file('datum-hub.jks')
            storePassword System.getenv('KEYSTORE_PASSWORD')
            keyAlias System.getenv('KEY_ALIAS')
            keyPassword System.getenv('KEYSTORE_PASSWORD')
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled false
        }
    }
}
`);
if (!gradle.includes("apply from: 'signing.gradle'")) {
  fs.appendFileSync(gradlePath, "\napply from: 'signing.gradle'\n");
}

// 5. Nothing is drawn over the app: the activity keeps the system bars transparent and the layout
// adds its own safe-area padding.
const manifestPath = path.join(app, 'src', 'main', 'AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');
if (!manifest.includes('android.permission.INTERNET')) {
  manifest = manifest.replace('<application', '<uses-permission android:name="android.permission.INTERNET" />\n    <application');
}
fs.writeFileSync(manifestPath, manifest);

console.log(`android-apply: ${version} (versionCode ${code}), icon, full-screen theme and signing config applied`);
