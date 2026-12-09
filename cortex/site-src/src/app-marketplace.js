import { store } from './store.js';
import { getActiveDeveloperAccount } from './developer-identity.js';
import { listDeveloperProjects, validateAppManifest } from './developer-platform.js';
import { installPackage, listInstalledPackages, uninstallPackage } from './package-manager.js';

const KEY = 'appMarketplace';
const MAX_LISTINGS = 200;
const MAX_REVIEWS = 500;
const read = () => { const v = store.get(KEY, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
const write = v => store.set(KEY, v);
const clean = (v, n = 160) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const validId = id => typeof id === 'string' && /^[a-z][a-z0-9-]{1,47}$/.test(id);
function event(s, action, id, detail = '') { s.events = [...(s.events || []), { at: Date.now(), action, id, detail: clean(detail, 120) }].slice(-150); }
export function submitMarketplaceListing(projectId, details = {}) {
  const project = listDeveloperProjects().find(p => p.manifest.id === projectId);
  if (!project) return { ok: false, reason: 'project-not-found' };
  const check = validateAppManifest(project.manifest); if (!check.ok) return check;
  const s = read(); s.submissions ||= [];
  if (s.submissions.some(x => x.id === projectId && ['pending', 'approved'].includes(x.status))) return { ok: false, reason: 'already-submitted' };
  if (s.submissions.length >= MAX_LISTINGS) return { ok: false, reason: 'submission-limit' };
  const publisher = getActiveDeveloperAccount();
  if (publisher && project.publisherId && publisher.id !== project.publisherId) return { ok: false, reason: 'project-owned-by-another-publisher' };
  const item = { id: projectId, publisherId: publisher?.id || project.publisherId || null, publisherName: publisher?.displayName || 'Local publisher', manifest: { ...project.manifest }, description: clean(details.description || project.manifest.name, 500), category: clean(details.category || 'Utilities', 40), submittedAt: Date.now(), status: 'pending', reviewNote: '' };
  s.submissions.push(item); event(s, 'submit', projectId); write(s); return { ok: true, submission: { ...item } };
}
export function reviewMarketplaceListing(id, decision, note = '') {
  if (!validId(id) || !['approve', 'reject'].includes(decision)) return { ok: false, reason: 'invalid-review' };
  const s = read(); const item = (s.submissions || []).find(x => x.id === id && x.status === 'pending');
  if (!item) return { ok: false, reason: 'pending-submission-not-found' };
  item.status = decision === 'approve' ? 'approved' : 'rejected'; item.reviewedAt = Date.now(); item.reviewNote = clean(note, 240);
  event(s, decision, id, item.reviewNote); write(s); return { ok: true, listing: { ...item } };
}
export function listMarketplaceListings() { return (read().submissions || []).filter(x => x.status === 'approved').map(x => ({ ...x, manifest: { ...x.manifest } })); }
export function listMarketplaceSubmissions() { return [...(read().submissions || [])].map(x => ({ ...x, manifest: { ...x.manifest } })).reverse(); }
export function installMarketplaceListing(id) {
  const item = listMarketplaceListings().find(x => x.id === id); if (!item) return { ok: false, reason: 'listing-not-found' };
  return installPackage({ id: item.id, name: item.manifest.name, version: item.manifest.version, channel: 'stable', source: 'marketplace' });
}
export function uninstallMarketplaceListing(id) {
  const item = listMarketplaceListings().find(x => x.id === id); if (!item) return { ok: false, reason: 'listing-not-found' };
  return uninstallPackage(id);
}
export function rateMarketplaceListing(id, rating, comment = '') {
  if (!validId(id) || !Number.isInteger(rating) || rating < 1 || rating > 5 || !listMarketplaceListings().some(x => x.id === id)) return { ok: false, reason: 'invalid-review' };
  const s = read(); s.reviews ||= [];
  if (s.reviews.length >= MAX_REVIEWS) s.reviews.shift();
  s.reviews.push({ id, rating, comment: clean(comment, 300), at: Date.now() }); event(s, 'rate', id, `${rating}/5`); write(s); return { ok: true };
}
export function getMarketplaceRating(id) {
  const items = (read().reviews || []).filter(x => x.id === id); return { count: items.length, average: items.length ? Math.round(items.reduce((n, x) => n + x.rating, 0) / items.length * 10) / 10 : null };
}
export function getMarketplaceDiagnostics() { const s = read(); return { submissions: (s.submissions || []).length, published: (s.submissions || []).filter(x => x.status === 'approved').length, pending: (s.submissions || []).filter(x => x.status === 'pending').length, reviews: (s.reviews || []).length, events: (s.events || []).length }; }
