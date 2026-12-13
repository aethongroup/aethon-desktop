/* The API base for the IDENT web tree.
 *
 * Empty means "this origin", and that is the supported deployment: the tree ships _worker.js, which forwards
 * the console's API paths to the Worker, so the page and its API are one origin and the session cookie is an
 * ordinary first-party cookie. A browser cannot redeem a code or read a workflow from an origin it is not
 * allowed to talk to, so the value that actually works is the one that keeps them together.
 *
 * Set it to another origin to run these same bytes against a different Worker without rebuilding the tree -
 * a staging deployment, or a Worker that has learned CORS. The page reads it before the app runs and sends
 * every root-relative request there instead (ident-web/build.mjs holds the script that does it).
 *
 * A ?api=<origin> query overrides this file for one load and is remembered in localStorage, which is how a
 * published tree gets pointed at something else without a deploy.
 *
 * Today's limit, stated where someone will read it: the console Worker sends no CORS headers and sets its
 * cookie SameSite=Lax, so a remote base is only usable against a Worker that allows the origin. Pointing the
 * zip at production from somewhere else loads the page and cannot sign in - which is the failure this whole
 * tree exists to avoid, so do not read a filled-in value here as permission to skip _worker.js.
 */
window.IDENT_API_BASE = "";
