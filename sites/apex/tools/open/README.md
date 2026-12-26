# Measuring how the home page opens

Throw-away tools behind the home-open run's numbers; not part of the build or the checks.

- `serve-h1.mjs <dist> <port> [liveDir]` HTTP/1.1, gzip; pair with a CDP throttle (1.6 Mbit/s, 150 ms).
- `serve-h2.mjs <dist> <port> <kB/s> <ms>` HTTP/2 over TLS, shaped, honouring Chrome's `priority: u=N, i` header (RFC 9218) as a CDN does.
  Needs `cert/k.pem` and `cert/c.pem` next to it: `openssl req -x509 -newkey rsa:2048 -nodes -keyout cert/k.pem -out cert/c.pem -subj /CN=localhost -days 2`.
  `LIVE=<dir>` picks the feed (a directory laid out as `/live/v1/`); a feed with an open incident loads the kraken.
- `filmstrip.mjs` frames every 0.5 s at 4x CPU, 390 wide, 3x, and writes the request list (start, priority, bytes).
- `strip.py` lays frames on a contact sheet; `--blind` hides the labels.
- `requests.mjs` prints one run's requests as a table.
