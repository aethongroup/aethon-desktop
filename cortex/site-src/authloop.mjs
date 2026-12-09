import puppeteer from 'puppeteer-core';
import {readFileSync} from 'fs';
import {execSync} from 'child_process';
const wait = ms => new Promise(r => setTimeout(r, ms));
let b;
for (let i = 0; i < 40; i++) { try { b = await puppeteer.connect({browserURL: 'http://127.0.0.1:9338', defaultViewport: null}); break; } catch (e) { await wait(500); } }
if (!b) { console.log('CDP connect failed'); process.exit(1); }
const pages = await b.pages();
const p = pages.find(x => x.url().includes('omniverse'));
const started = p.evaluate(() => window.aethonDesktop.beginAuth());
await wait(2500);
const log = readFileSync('/tmp/elauthloop.log', 'utf8');
const m = log.match(/auth-open (\S+)/);
if (!m) { console.log('NO_OPEN_URL in log'); process.exit(3); }
const openUrl = m[1];
const ret = decodeURIComponent(new URL(openUrl).searchParams.get('return') || '');
const code = 'a'.repeat(64);
execSync(`curl -s -o /dev/null "http://127.0.0.1:${new URL(ret).port}/auth?code=${code}"`);
const got = await started;
const t = Date.now();
const fin = await p.evaluate(c => window.AethonAuth.finish(c), got);
console.log('LOOP ' + JSON.stringify({openUrl, returnUrl: ret, scheme: new URL(ret).protocol, host: new URL(ret).hostname, codeReceived: got === code, finish: fin, finishMs: Date.now() - t}));
await b.disconnect();
