/* The one place the translation route is chosen.

   Two routes sit behind the same worker and they are not interchangeable in cost. The instruct route
   (llama-3.3-70b) needs a second call for a backcheck and is roughly fifteen times the neurons per short
   string; the plain route (m2m100) is what the mainstream locales have been filled with all along. A fill
   that inherits instruct by not choosing it is how an account spends 76,400 neurons against a 10,000 free
   day, so the default lives here and nowhere else: m2m is what a caller gets when it says nothing.

   Instruct stays available for the two jobs it is actually good at - a cell m2m answered nothing for, and
   deliberately warming a cache - and it has to be asked for by name.

   The neuron figures are the account lane's, from the ledger, and are here to make the choice legible at
   the point of the choice. The measurement that replaces them is i18n_route_measure.mjs run on the same
   cells down both routes; when that number exists it belongs in this table. */
export const BASE = 'https://datum-tr.aethongroup.workers.dev';

export const ROUTES = {
  m2m: {
    key: 'm2m',
    endpoint: '/translate',
    model: 'm2m100',
    neuronsPerCall: 0.33,
    label: 'datum-tr /translate m2m100',
  },
  instruct: {
    key: 'instruct',
    endpoint: '/translate-instruct',
    model: 'llama',
    neuronsPerCall: 4.8,
    label: 'datum-tr /translate-instruct llama-3.3-70b',
  },
};

export const DEFAULT_ROUTE = 'm2m';

/* `translate` is the word the older callers use for the m2m route, and it keeps working so a runbook that
   says --route translate does not silently become something else. Anything else unknown is a stop, not a
   fallback: a route nobody recognises must not quietly become the expensive one or the cheap one. */
export function resolveRoute(flag) {
  /* `auto` IS A REQUEST, NOT A MISSING ONE. The fill workflow's route input defaults to the literal string "auto"
     and passes it as --route auto, so a dispatch that changed nothing died here with 'unknown route "auto"' before
     printing its plan. Auto means "choose per locale", which is not one of the two routes this table holds, so it
     is answered here as its own key and the fill reads it. */
  if (flag === 'auto') return { key: 'auto', label: 'auto - m2m where m2m100 has the language, instruct where it does not' };
  const key = flag === 'translate' ? 'm2m' : (flag || DEFAULT_ROUTE);
  const r = ROUTES[key];
  if (!r) {
    console.error(`FAIL: unknown route "${flag}": use m2m (the default) or instruct (reserved for cells m2m fails and for cache warming); nothing was run`);
    process.exit(2);
  }
  return r;
}
