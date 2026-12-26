#!/usr/bin/env node
// Input is the checked live Al-Room handout (or its byte-identical tracked source), not
// the historical short handout. This refuses a different layout instead of rebuilding it.
import { readFileSync,writeFileSync } from 'node:fs';
const [src,dest] = process.argv.slice(2);
if (!src || !dest || src===dest) throw new Error('Usage: node patch-alroom-build-status.mjs source.html candidate.html');
let page = readFileSync(src,'utf8');
function once(before,after) {
  if (page.split(before).length !== 2) throw new Error('Expected exactly one Al-Room render anchor; no output was written');
  page=page.replace(before,after);
}
if (!page.includes('var mine = os && plats[os] && plats[os].state')) throw new Error('This is the old handout, which does not read all Mac rows from the feed');
once("      var rows = document.getElementById('rows');",`      var rows = document.getElementById('rows');
      function addBuildStatus(li,platform,published) {
        var note = document.createElement('small');
        note.className = 'build-status';
        note.hidden = true;
        note.dataset.datumBuildProduct = 'alhayat-room';
        note.dataset.datumBuildPlatform = platform;
        note.dataset.datumBuildPublished = published || '';
        li.appendChild(note);
      }`);
once("          if (o !== 'mac' && o !== 'mac-intel') return;\n          mv.textContent = t.noMacRow;\n          mli.appendChild(mn); mli.appendChild(mv); rows.appendChild(mli);",`          mv.textContent = t.noMacRow;
          mli.appendChild(mn); mli.appendChild(mv);
          addBuildStatus(mli,o,'');
          rows.appendChild(mli);`);
once('a.appendChild(nm); a.appendChild(meta); li.appendChild(a); rows.appendChild(li);',`a.appendChild(nm); a.appendChild(meta); li.appendChild(a);
        addBuildStatus(li,o,r.version);
        rows.appendChild(li);`);
once('</style>',`.build-status:not([hidden]){display:block;padding:2px 2px 8px;color:var(--txt-70);font-size:12.5px;line-height:1.65}\n</style>`);
once('</body>',`<script defer src="https://aethon-dl.aethongroup.workers.dev/build-status.js?v=1"></script>\n</body>`);
writeFileSync(dest,page);
