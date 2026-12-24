# Necronomicon Development Rules

- Pure Blood workspace (`workspace.blood` with members `core`, `net`, `app`).
- `core` has `caps: []` — zero I/O, zero network, zero FFI.
- `net` uses `pkg/http` (`http.Client`) — never shell out to `curl`. Never set a duplicate `User-Agent` header (`pkg/http` emits `User-Agent: blood`). Always send `Accept-Encoding: identity`.
- `app` holds CLI, atomic filesystem persistence (`std.sys.Fs`), and stdio MCP server (`std.sys.Stdio`).
- Offline tests use `http.Client.Stub`, `std.sys.MemFs`, and `std.sys.Stdio.Capture`.
- `core/site.blood` renders the website; `site/` holds only its styles, fonts and scripts (`scene.js` paints the hero with WebGL2, `swarm.js` moves the insects and handles input). Escape all third-party text with `html_escape`, and keep Discord authors and message text out of public files.
- Never log or embed API tokens in errors or outputs.
- On the front page, `library.js` runs the search and the three views, `search.js` ranks what it finds, `pages.js` turns the pages of cards, `card.js` shows the GitHub cover beside a book, and `wall.js` slides the most loved pictures. `cover_url` in `core/site.blood` and `coverOf` in `card.js` must build the same address.
- Verify with:
  - `blood check`
  - `blood test`
  - `blood lint`
  - `blood build app.main -o out/necronomicon`
  - `node --test tests/*.test.mjs` (the website's search)
