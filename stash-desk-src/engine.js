'use strict';
/* The download engine on the desktop, expressed where a Node test can read it.

   STASH on Android runs yt-dlp as a child process and reads its output; this is the same contract on a
   laptop. Nothing here starts a process, so every rule below is provable without a download, a network or
   a window: the arguments a job becomes, the template a file is saved under, how one line of progress is
   read, and what an exit code means. The shell (main.js) is the only thing that spawns. */
const path = require('path');

/** The engine binary's name for this platform. */
function engineName(platform) {
  return platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
}

/** Where the engine lives beside the app. Packaged builds put it in resources/engine. */
function enginePath(dir, platform) {
  return path.join(dir, engineName(platform));
}

/**
 * The arguments for one job. The URL is last so a URL that begins with a dash cannot become an option:
 * yt-dlp reads everything after `--` as a target, and a link from a person is a target and never a flag.
 */
function argsFor(url, outDir, extra) {
  const args = ['--newline', '--no-colors', '-o', outTemplate(outDir)];
  if (Array.isArray(extra)) for (const a of extra) if (typeof a === 'string' && a.length > 0) args.push(a);
  args.push('--', String(url));
  return args;
}

/** Every download saves into the folder the person chose, under the title the engine reports. */
function outTemplate(outDir) {
  return path.join(outDir, '%(title)s.%(ext)s');
}

/** The line yt-dlp prints as it works, read into the four numbers a progress bar needs. */
function parseProgress(line) {
  if (typeof line !== 'string') return null;
  const m = line.match(/^\[download\]\s+([\d.]+)%\s+of\s+~?\s*([\d.]+)([KMGT]?i?B)(?:\s+at\s+([\d.]+)([KMGT]?i?B)\/s)?(?:\s+ETA\s+(\S+))?/);
  if (!m) return null;
  const percent = Number(m[1]);
  if (!isFinite(percent)) return null;
  return {
    percent: Math.max(0, Math.min(100, percent)),
    total: Number(m[2]),
    totalUnit: m[3],
    speed: m[4] ? Number(m[4]) : null,
    speedUnit: m[5] || null,
    eta: m[6] || null
  };
}

/**
 * What a finished run means. Three outcomes, never two: a run that saved a file succeeded, a run the
 * engine refused failed for a reason it named, and a run killed before it printed anything is not a
 * verdict at all - it is a job that did not finish, and saying "failed" would hide a cancellation.
 */
function classify(code, signal, sawSaved) {
  if (signal) return 'stopped';
  if (code === 0 && sawSaved) return 'done';
  if (code === 0) return 'empty';
  return 'failed';
}

/** The file a finished run wrote, from the line yt-dlp prints when it is done. */
function parseDestination(line) {
  if (typeof line !== 'string') return '';
  const m = line.match(/^\[(?:download|Merger|ExtractAudio)\]\s+Destination:\s+(.+)$/);
  if (m) return m[1].trim();
  const already = line.match(/^\[download\]\s+(.+?)\s+has already been downloaded$/);
  return already ? already[1].trim() : '';
}

module.exports = { engineName, enginePath, argsFor, outTemplate, parseProgress, classify, parseDestination };
