/* The release-list reader, against lists that lie.
 *
 * A reader that walks every page is still a reader that trusts the page count, so these cases are the
 * count itself misbehaving: a list that ends early, a header that promises more pages than it serves, a
 * list that ends exactly on a page boundary (where an extra fetch is the difference between reading and
 * guessing), and a host that answers a full page forever and never names a last one - which must make the
 * reader refuse rather than stop at its own backstop and call what it saw the whole list.
 */
import { readRepoReleases, readRepoReleasesUntil, BACKSTOP_PAGES } from './release-list.mjs';

const PER = 100;
const rel = (i) => ({ tag_name: `v1.0.${i}`, draft: false, assets: [] });
const full = (n, from = 0) => Array.from({ length: n }, (_, i) => rel(from + i));
const linkHeader = (last) => `<https://api.github.com/repos/x/y/releases?per_page=${PER}&page=${last}>; rel="last"`;

function stub(pages, { linkFor = () => '' } = {}) {
  const calls = [];
  const fetchImpl = async (url) => {
    const page = Number(/[?&]page=(\d+)/.exec(url)[1]);
    calls.push(page);
    const body = pages[page - 1] ?? [];
    return {
      ok: true,
      status: 200,
      headers: { get: (h) => (h.toLowerCase() === 'link' ? linkFor(page) : '') },
      json: async () => body,
      text: async () => ''
    };
  };
  return { fetchImpl, calls };
}

let bad = 0;
const check = (name, cond, detail) => {
  if (cond) console.log(`PASS ${name}`);
  else { bad++; console.log(`FAIL ${name}${detail ? ' - ' + detail : ''}`); }
};

/* 1. THE HONEST LIST: the header names three pages and all three are read. */
{
  const { fetchImpl, calls } = stub([full(PER), full(PER), full(5, 200)], { linkFor: (p) => (p === 1 ? linkHeader(3) : '') });
  const out = await readRepoReleases('aethongroup/aethon-desktop', { fetchImpl });
  check('a list the API says is three pages long is read to three', out.length === 205 && calls.length === 3, `got ${out.length} over ${calls.length} call(s)`);
}

/* 2. IT ENDS EARLY: the header promises three pages, the list stops at one. The reader must stop with what
      it has and not fetch a page it was told about but that carries nothing. */
{
  const { fetchImpl, calls } = stub([full(PER), []], { linkFor: (p) => (p === 1 ? linkHeader(3) : '') });
  const out = await readRepoReleases('aethongroup/aethon-desktop', { fetchImpl });
  check('a list that ends before the page count promised stops there', out.length === PER && calls.length === 2, `got ${out.length} over ${calls.length} call(s)`);
}

/* 3. EXACTLY ON THE BOUNDARY: two full pages, header says two. A third fetch would be a reader that does
      not believe the count it was given; the answer must be right without it. */
{
  const { fetchImpl, calls } = stub([full(PER), full(PER, 100), full(1, 999)], { linkFor: (p) => (p === 1 ? linkHeader(2) : '') });
  const out = await readRepoReleases('aethongroup/aethon-desktop', { fetchImpl });
  check('a list that ends on a page boundary is not read past it', out.length === 200 && calls.length === 2 && !calls.includes(3), `got ${out.length} over ${calls.length} call(s): ${calls.join(',')}`);
}

/* 4. A SINGLE SHORT PAGE WITH NO HEADER: the ordinary case, one call. */
{
  const { fetchImpl, calls } = stub([full(30)]);
  const out = await readRepoReleases('aethongroup/aethon-desktop', { fetchImpl });
  check('a short page with no header is the whole list', out.length === 30 && calls.length === 1, `got ${out.length} over ${calls.length} call(s)`);
}

/* 5. THE PLANTED TRUNCATION: a full page forever, and no header naming a last one. This must refuse, and the
      refusal must name the repository and say the newest release cannot be named - a reader that stopped
      here would report a window as the world, which is the defect this file exists for. */
{
  const { fetchImpl, calls } = stub(Array.from({ length: BACKSTOP_PAGES + 5 }, (_, i) => full(PER, i * PER)));
  let err = null;
  try { await readRepoReleases('aethongroup/aethon-desktop', { fetchImpl }); } catch (e) { err = e; }
  const msg = err ? String(err.message) : '';
  check('an endless list refuses at the backstop', Boolean(err) && calls.length === BACKSTOP_PAGES, `error ${err ? 'raised' : 'NOT raised'} after ${calls.length} call(s)`);
  check('the refusal names the repository and says the newest release cannot be named',
    msg.includes('aethongroup/aethon-desktop') && msg.includes('cannot be named'), msg.slice(0, 160));
}

/* 6. A REFUSED READ IS NOT AN EMPTY LIST: a 500 must throw, never return []. */
{
  const fetchImpl = async () => ({ ok: false, status: 500, headers: { get: () => '' }, text: async () => 'boom', json: async () => [] });
  let err = null;
  try { await readRepoReleases('aethongroup/aethon-desktop', { fetchImpl }); } catch (e) { err = e; }
  check('an HTTP failure throws rather than returning an empty list', Boolean(err) && err.status === 500);
}

/* 7. THE BOUND IS THE DEEPEST FAMILY-NEWEST, NOT THE HEAD OF THE LIST. A wanted tag sits on page two
      while the repository's own newest release is on page one; a reader that answered from the head would
      pass a test that only asked "is this the newest release here" and be wrong for that family. */
{
  const p1 = [rel(999), ...full(PER - 1, 0)];
  const p2 = [rel(200), ...full(PER - 1, 300)];
  const { fetchImpl, calls } = stub([p1, p2, full(PER, 400)], { linkFor: (p) => (p === 1 ? linkHeader(3) : '') });
  const r = await readRepoReleasesUntil('aethongroup/aethon-desktop', { want: ['v1.0.999', 'v1.0.200'], fetchImpl });
  check('a family whose newest release is not the repository\'s newest is still found',
    r.seen.has('v1.0.200') && r.missing.length === 0 && calls.length === 2, `seen ${r.seen.size}, missing ${r.missing.length}, ${calls.length} call(s)`);
}

/* 8. IT STOPS AS SOON AS EVERY FAMILY HAS ANSWERED, even though more pages exist. */
{
  const { fetchImpl, calls } = stub([full(PER), full(PER, 100), full(PER, 200)], { linkFor: (p) => (p === 1 ? linkHeader(3) : '') });
  const r = await readRepoReleasesUntil('aethongroup/aethon-desktop', { want: ['v1.0.0', 'v1.0.150'], fetchImpl });
  check('the read stops when every named family has answered, not at the end of the list',
    calls.length === 2 && r.pages === 2, `stopped after ${calls.length} call(s)`);
}

/* 9. A TAG THAT NEVER APPEARS IS MISSING, NOT ABSENT FROM THE WORLD. The caller must be able to look it up
      by tag; a reader that simply ended would report "no such release" for a release it never saw. */
{
  const { fetchImpl, calls } = stub([full(30)]);
  const r = await readRepoReleasesUntil('aethongroup/aethon-desktop', { want: ['v1.0.0', 'v1.0.999'], fetchImpl });
  check('a tag the pages did not contain comes back as missing, so it can be looked up by tag',
    r.missing.length === 1 && r.missing[0] === 'v1.0.999' && calls.length === 1, `missing ${JSON.stringify(r.missing)}`);
}

/* 10. AND AN ENDLESS LIST WITH A TAG THAT NEVER APPEARS STILL REFUSES AT THE BACKSTOP. */
{
  const { fetchImpl, calls } = stub(Array.from({ length: BACKSTOP_PAGES + 5 }, (_, i) => full(PER, i * PER)));
  let err = null;
  try { await readRepoReleasesUntil('aethongroup/aethon-desktop', { want: ['v9.9.9'], fetchImpl }); } catch (e) { err = e; }
  check('an endless list with an unseen family refuses rather than reporting the tag missing',
    Boolean(err) && /cannot be named/.test(String(err.message)) && calls.length === BACKSTOP_PAGES, err ? `after ${calls.length} call(s)` : 'no error');
}

console.log(bad === 0 ? 'release-list: every case passes' : `release-list: ${bad} case(s) FAILED`);
process.exit(bad === 0 ? 0 : 1);
