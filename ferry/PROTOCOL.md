# FERRY wire protocol, v1

One protocol, three surfaces. The Node engine (`engine/node`) serves the desktop app and any
machine that runs FERRY from a terminal; the Java engine (`engine/java`) serves the Android app.
Both speak the bytes below, and both serve the identical page from `page/`. The page is the
product on all three surfaces, so it never learns which engine answered it.

Everything is plain HTTP/1.1 on the local link. No TLS (there is no certificate authority on a
hotspot with no internet, and a browser would refuse a self-signed one), no accounts, no cookies,
no state outside the data directory. The trust boundary is the hotspot itself: whoever is on the
network can open the page. `docs/privacy.en.html` says so in the product.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | the page (`page/index.html`) |
| GET | `/ferry.css`, `/ferry.js`, `/i18n/<loc>.json` | page assets, same origin, cached |
| GET | `/api/info` | device identity, addresses, counters, version |
| POST | `/api/upload/init` | open an upload, returns an id and the offset already held |
| PUT | `/api/upload/<id>?offset=<n>` | append raw bytes at `<n>` |
| GET | `/api/upload/<id>` | how many bytes are held (resume probe) |
| POST | `/api/upload/<id>/done` | close the upload, stream-hash it, move it to the inbox |
| DELETE | `/api/upload/<id>` | cancel: delete the partial file and its record |
| GET | `/api/inbox` | files this device received |
| GET | `/api/inbox/<name>` | download an inbox file (Range supported) |
| GET | `/api/share` | files this device is offering (chosen on the phone itself) |
| GET | `/api/share/<name>` | download a shared file (Range supported) |
| POST | `/api/share/clear` | stop offering everything |
| GET | `/api/health` | liveness for the app's own checks |

There is deliberately no endpoint that adds a file to `share/`. A page open on the network must
not be able to name an arbitrary path on the device that serves it. Files are offered by the
native side: the Android share sheet and its picker write into `share/`, and the desktop window
has its own picker. The page can only list and read what the device already chose to offer.

## Upload: init

`POST /api/upload/init` with JSON:

```json
{"name":"holiday.mp4","rel":"clips/2024/holiday.mp4","size":2147483648,"lastModified":1733900000000}
```

`rel` is the path inside a dropped folder and may be empty. `name` is always the basename. The
response carries the id, and the offset the engine already holds for this exact file:

```json
{"id":"u_7f3c1a9b2e","offset":0,"size":2147483648}
```

The offset is non-zero only when a previous attempt with the same name, size and lastModified was
interrupted. That is what makes a 2 GB transfer restartable without asking the person to start
over: the page asks, the engine answers with what it already has, and the page sends the rest.

## Upload: append

`PUT /api/upload/<id>?offset=<n>` with the raw bytes as the body. `Content-Length` is required and
must be the exact body length. The engine writes at `<n>`, so a retried chunk lands in the same
place instead of duplicating. It answers with the total held:

```json
{"received":67108864,"size":2147483648}
```

A `409` means the offset does not match what the engine holds; the page re-reads `GET
/api/upload/<id>` and continues from there. Chunks are 8 MiB in the shipped page: big enough that
per-request overhead disappears on a 40 Mbit hotspot, small enough that a cancel costs at most one
chunk of resending.

## Upload: done

`POST /api/upload/<id>/done` streams the finished file once to compute SHA-256 in constant memory
and moves it into the inbox, keeping `rel` as a subdirectory:

```json
{"name":"holiday.mp4","rel":"clips/2024/holiday.mp4","size":2147483648,"sha256":"…"}
```

The digest is a receipt, not a gate: the file is already on disk when it is computed, and the page
shows it so two devices can compare. A mismatch on size is a `400` and the partial stays for a
retry.

## Download

`GET /api/inbox/<name>` and `GET /api/share/<name>` stream from disk with `Content-Length`,
`Accept-Ranges: bytes` and an `ETag` of `size-mtime`. `Range: bytes=a-b` answers `206` with the
requested window, so a browser that loses the link at 1.8 GB of 2 GB can ask for the tail instead
of the whole file. Nothing is ever buffered whole: the engine copies through a 64 KiB pipe.

## Version

`/api/info` returns `{"version":"v92be51a", …}`. That id is the first eight hex characters of the
SHA-256 of the product's own source tree (page, engines, native shells, locale packs), computed by
`tools/stamp-build.mjs`. Nothing hand-bumps it: the id changes when the content changes, and two
builds with the same id are the same build.
