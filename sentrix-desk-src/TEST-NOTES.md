# Test notes

Evidence that belongs with the tests rather than with the changelog.

## 2026-12-15 - the one reset in the abuse suite
`tests/robust.py` fires 33,122 hostile or malformed requests as six kinds of caller. One of them ends with
`ConnectionResetError` on the client, on a body-bearing request to `/`, once per run, and it survives three
runs and the two fixes that came before it (draining an unread body in `send()`, and a `clientError` handler
that answers 400 or 408).

Measured with instrumentation rather than inferred:
- `server.on('connection')` counted, and the request handler logged the socket it served: **33,603 connections
  accepted, 33,602 requests handled**. Exactly one connection is accepted and serves no request, which matches
  the single reset one for one.
- On that connection the server received **zero bytes**: the close-time record is
  `noRequest port=undefined bytes=0 hadError=false destroyed=true`. No `data` event fired on it, no request
  reached the handler, and the `clientError` handler never fired either, so it is not a parse error being
  dropped.

So the socket is accepted and abandoned before a single byte of the request arrives. No server code runs for
it, and no server code can be at fault. What is left is the harness's own client (urllib opening a connection
and abandoning it under the 200 KB body, then reporting the reset) or the kernel; telling those apart needs a
packet capture or a client-side trace, which has not been done.

Not a claim that the server is perfect: it is a claim that this particular reset is not the server's.
