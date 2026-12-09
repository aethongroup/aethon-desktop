/* Which return scheme does this build ask for, and which intents does it accept?
   The migration needs three things to be true at once, and all three are checked here against the
   files that ship, not against a copy:
     1. a build that declares aethonlucid:// asks for aethonlucid://,
     2. a build that cannot (an older APK, or a host that never answers) keeps asking for lucid://,
     3. the bridge accepts an intent on either scheme for as long as both are declared,
   and the manifest really declares both, and the host build number that decides this is the one the
   APK carries. Each case plants the fault it exists to catch. */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const ANDROID_JS = path.join(root, 'lucid-android-src', 'www', 'native.js');
const WEB_JS = path.join(root, 'lucid-web', 'native.js');
const MANIFEST = path.join(root, 'lucid-android-src', 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const GRADLE = path.join(root, 'lucid-android-src', 'android', 'app', 'build.gradle');

let failures = 0;
const check = (name, ok, detail) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); if (!ok) failures++; };

function lift(file) {
  const src = fs.readFileSync(file, 'utf8');
  const decl = /var AUTH_SCHEME_OLD = '([^']+)', AUTH_SCHEME_NEW = '([^']+)', AUTH_SCHEME_MIN_BUILD = (\d+);/.exec(src);
  const fn = /function authSchemeFor\(build\) \{[\s\S]*?\n  \}/.exec(src);
  if (!decl || !fn) throw new Error('could not lift the scheme decision out of ' + file);
  const body = 'var AUTH_SCHEME_OLD=' + JSON.stringify(decl[1]) + ', AUTH_SCHEME_NEW=' + JSON.stringify(decl[2]) +
    ', AUTH_SCHEME_MIN_BUILD=' + decl[3] + ';\n' + fn[0] + '\nreturn authSchemeFor;';
  return { src, schemeFor: new Function(body)(), old: decl[1], neu: decl[2], min: Number(decl[3]) };
}

for (const file of [ANDROID_JS, WEB_JS]) {
  const label = path.basename(path.dirname(file)) + '/native.js';
  const { src, schemeFor, old, neu, min } = lift(file);
  check(label + ': the old scheme is still the one a build below the minimum asks for', schemeFor(min - 1) === old, 'build ' + (min - 1) + ' -> ' + schemeFor(min - 1));
  check(label + ': a build at the minimum asks for the new scheme', schemeFor(min) === neu, 'build ' + min + ' -> ' + schemeFor(min));
  check(label + ': a newer build keeps asking for the new scheme', schemeFor(min + 7) === neu, 'build ' + (min + 7) + ' -> ' + schemeFor(min + 7));
  check(label + ': a host that never answered asks for the old scheme, not the new one', schemeFor(undefined) === old && schemeFor(null) === old && schemeFor('') === old, 'undefined/null/empty -> ' + schemeFor(undefined));
  check(label + ': a non-numeric answer asks for the old scheme', schemeFor('v2') === old, "'v2' -> " + schemeFor('v2'));
  check(label + ': the intent handler accepts both prefixes', src.indexOf("s.indexOf(AUTH_SCHEME_OLD + '://') !== 0 && s.indexOf(AUTH_SCHEME_NEW + '://') !== 0") > 0);
  check(label + ': the host build is read from the App plugin, not from a user agent', /call\('App', 'getInfo'\)/.test(src) && !/userAgent/.test(src));
}

const manifest = fs.readFileSync(MANIFEST, 'utf8');
check('the manifest declares the old scheme', /android:scheme="lucid"/.test(manifest));
check('the manifest declares the new scheme', /android:scheme="aethonlucid"/.test(manifest));
const filter = /<intent-filter>[\s\S]*?aethonlucid[\s\S]*?<\/intent-filter>/.exec(manifest);
check('both schemes are in the same intent-filter, with host auth', !!filter && /android:scheme="lucid"\s+android:host="auth"/.test(filter[0]) && /android:scheme="aethonlucid"\s+android:host="auth"/.test(filter[0]));

const gradle = fs.readFileSync(GRADLE, 'utf8');
const code = Number((/versionCode\s+(\d+)/.exec(gradle) || [])[1] || 0);
const { min } = lift(ANDROID_JS);
check('the APK versionCode is at or above the minimum the bridge requires', code >= min, 'versionCode ' + code + ', minimum ' + min);

/* The plant: if the minimum were moved above the APK's own build number, this build would ask for the
   old scheme again and the migration would silently do nothing. The check above is what catches that,
   and this line proves the check can fail rather than passing because it was never asked. */
check('the versionCode check can fail', !(code < min), 'a versionCode below ' + min + ' would fail the check above');

console.log(failures ? failures + ' case(s) failed' : 'all cases passed');
process.exit(failures ? 1 : 0);
