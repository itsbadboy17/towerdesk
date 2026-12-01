# Speed check Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "Speed check" page that measures GGC, FNA, Akamai, Cloudflare and international speed through an unshared PPPoE test session, from the laptop (A) or from the owner's main MikroTik (B), and says whether the provider side is fine.

**Architecture:** One pure model shared by page, server and tests (`public/speedcheck-model.js`: default paths, maths, verdicts, RouterOS command lists). One server module (`src/speedcheck.js`: settings and history storage, laptop measurement with Node `https`, router run over the existing MikroTik API session). Thin routes in `server.js`, one page.

**Tech Stack:** Node 18+, Express 4, plain ES5 browser scripts, existing `src/transports/mikrotik.js` (Session), `src/storage.js` (encrypt/decrypt), `src/provision.js` (`settings().allowWrite`). No new dependency.

**Spec:** `docs/superpowers/specs/2026-11-16-speed-check-design.md`

## Global Constraints

- Offline except when the owner presses Start; no CDN, no telemetry.
- Router writes only when `provision.settings().allowWrite === true`; preview the exact commands first.
- Everything added on a router carries the comment `TowerDesk speed check` and is removed in every outcome, and at the start of the next run.
- The PPPoE test password is stored with `storage.encrypt`, never logged, never returned by any API, masked in previews.
- Per path: about 8 s of downloading, 4 parallel connections (laptop) / 2-4 parallel fetches (router), first 1 s ignored, one path at a time.
- History: last 50 runs in `data/speedcheck.json` (via `src/paths` dataDir).
- English and Arabic (RTL), light and dark, phone width; numbers rounded (Mb/s to 1 decimal under 10, whole above).
- ES5 in `public/*.js`; `esc()` for HTML; plain-language comments; AGENTS.md rules.

## Review Focus

- A path that downloaded from an unexpected place (e.g. "Akamai" served from abroad, or a local cache when testing "International"): verdict must be "path not confirmed", never "provider fault".
- The laptop is NOT on PPPoE (normal office network): the result must carry a clear warning that it includes the whole network.
- A router run interrupted halfway (PPPoE never comes up, API drops, TowerDesk restarts): nothing may be left on the router; next run cleans leftovers first.
- A test file that is small or ends before 8 s, or a server that refuses: report what was measured (or "could not download") instead of a wrong speed.
- RouterOS 6 vs 7 command differences (routing tables): wrong version must not leave half-applied rules.

---

### Task 1: The pure model

**Files:**
- Create: `public/speedcheck-model.js` (UMD like `public/macreach-model.js`)
- Test: `test/speedcheck.js`; add `node test/speedcheck.js` to the `npm test` chain in `package.json` before `test/lab.js`

**Interfaces:**
- Produces: `DEFAULT_PATHS` (array of `{ key, name, url, expectedMbps:null, addressList:'' }` for ggc, fna, akamai, cloudflare, intl), `validatePaths(paths) -> { ok, errors, clean }`, `mbps(bytes, ms) -> number`, `roundMbps(n) -> number`, `verdict(paths, results) -> { rows:[{key, name, mbps, expected, state:'ok'|'low'|'below-others'|'unconfirmed'|'failed', note}], overall:'provider-ok'|'provider-low'|'unclear', sentence }`, `reportText(run, lang) -> string`, `routerScript({ version:6|7, port, user, passwordMask, hosts }) -> [{cmd, why}]`, `cleanupScript(version) -> [cmd]`, `COMMENT = 'TowerDesk speed check'`.

- [ ] **Step 1: Write the failing tests** in `test/speedcheck.js` (same `check()` style as `test/macreach.js`):
  - `mbps(15e6/8*8, 8000)` is 15; `roundMbps(1.84)` is 1.8, `roundMbps(14.6)` is 15.
  - `validatePaths` rejects a non-http(s) URL, a URL with spaces or quotes, expected speed <= 0 or > 10000, address-list names outside `[A-Za-z0-9._-]{1,40}`; accepts the defaults.
  - `verdict`: with expected 15 and measured 14.6 → `ok`; measured 6 → `low` and overall `provider-low`; no expected speeds, four paths ~15 and one 4 → that one `below-others`; a result marked `confirmed:false` → `unconfirmed` and overall never `provider-low` because of it; a failed download → `failed`.
  - `routerScript` v7 contains, in order: pppoe-client add (comment, `add-default-route=no`, password shown as `••••••••`), routing table add, route with `routing-table=td-speed`, address-list entries for each host, mangle `chain=output dst-address-list=td-speed action=mark-routing new-routing-mark=td-speed`, srcnat masquerade `out-interface=td-speed`; v6 uses `routing-mark=td-speed` and no routing-table command. Every line carries the comment.
  - `cleanupScript(7)` removes `[find comment="TowerDesk speed check"]` from pppoe-client, ip route, mangle, nat, address-list and routing table, in that reverse order.
  - `reportText` contains each path's name and speed and the overall sentence, never a password.
- [ ] **Step 2: Run** `node test/speedcheck.js` → FAIL (module missing).
- [ ] **Step 3: Implement** the functions above in `public/speedcheck-model.js`. Default URLs: GGC `https://redirector.gvt1.com/edgedl/chrome/install/GoogleChromeStandaloneEnterprise64.msi`, FNA a large public `*.fbcdn.net` file (owner/provider to confirm), Akamai a large Akamai-served download (to confirm), Cloudflare `https://speed.cloudflare.com/__down?bytes=200000000`, International `https://proof.ovh.net/files/100Mb.dat`. Below-others rule: a path under 50% of the median of the others.
- [ ] **Step 4: Run** `node test/speedcheck.js` → PASS.
- [ ] **Step 5: Commit** `public/speedcheck-model.js test/speedcheck.js package.json`.

### Task 2: Settings and history storage

**Files:**
- Create: `src/speedcheck.js` (storage part)
- Test: `test/speedcheck.js`

**Interfaces:**
- Consumes: `model.validatePaths`, `storage.encrypt/decrypt`, `dataDir()`.
- Produces: `getSettings() -> { paths, hasAccount, accountUser, routerId, port, mode }` (never the password), `setSettings(input) -> { ok, errors }` (password kept when blank), `history() -> runs[]` (newest first, max 50), `addRun(run)`, `_account() -> { user, password }` (server-side only).

- [ ] **Step 1: Failing tests:** settings round-trip; password never in `getSettings()` JSON or `data/speedcheck.json` in clear; blank password keeps the old one; 51 runs keep 50.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS. **Step 5: Commit.**

### Task 3: Laptop measurement (A)

**Files:**
- Modify: `src/speedcheck.js`
- Test: `test/speedcheck.js` (local fake server: `http.createServer` sending data paced to ~16 Mb/s)

**Interfaces:**
- Produces: `measureUrl(url, { seconds=8, streams=4, warmupMs=1000 }) -> Promise<{ ok, bytes, ms, mbps, ip, host, rdns, error }>`; `pppoeActive() -> Promise<{ active, name }>` (Windows: the interface carrying the default route is a PPP adapter, via `Get-NetRoute -DestinationPrefix 0.0.0.0/0` + `Get-NetAdapter`; other OS: `false` with name ''); `runLaptop(paths) -> run`.

- [ ] **Step 1: Failing tests:** measured speed of the fake 16 Mb/s server is 14-18; a server that closes after 1 MB gives `ok:true` with the real bytes and no inflated speed; a refused port gives `ok:false` with a plain error; `ip` is the address actually connected to (socket.remoteAddress).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** with `https`/`http.get`, `agent: new Agent({ keepAlive:false })`, cache-busting query `td=<random>` for the international path, timer stops all streams at `seconds`. Path proof: `confirmed` true when the path has no address-list (unknown, shown as "not checked") or the IP is in that list (Task 5). **Step 4: Run** → PASS. **Step 5: Commit.**

### Task 4: Router run (B)

**Files:**
- Modify: `src/speedcheck.js`
- Test: `test/speedcheck.js` (fake MikroTik session recording `run()` calls; reuse the fake-session idea from `test/macreach.js`)

**Interfaces:**
- Consumes: `devices.get/connectionOptions`, `mikrotik.Session.open`, `provision.settings().allowWrite`, `model.routerScript/cleanupScript`.
- Produces: `planRouter() -> { ok, router, version, commands }` (read-only preview), `runRouter() -> run`.

- [ ] **Step 1: Failing tests:** writing off → refused before any write; preview masks the password; run order = cleanup leftovers → add script → wait until `td-speed` is running (max 20 s) → fetch each path (2-4 in parallel, `/tool/fetch url=… keep-result=no` with `as-value`-style API, read `downloaded`/`duration`) → cleanup; cleanup runs when the PPPoE never comes up and when a fetch throws; version read from `/system/resource/print` decides v6/v7.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS. **Step 5: Commit.**

### Task 5: Path proof

**Files:** Modify `src/speedcheck.js`; Test `test/speedcheck.js`

**Interfaces:** Produces `proveIps(routerId, checks:[{ ip, addressList }]) -> { [ip]: true|false|null }` (reads `/ip/firewall/address-list/print` once; null when the router cannot be read).

- [ ] Steps 1-5 as above: tests for an IP inside a list (exact and CIDR), outside, router unreachable → null; wired into both runs.

### Task 6: API

**Files:** Modify `server.js` (next to the provision routes), `src/auth.js` (`/api/speedcheck/settings` is admin-only like `/api/provision/settings`)

**Interfaces:** `GET /api/speedcheck` (settings without secrets + history + pppoeActive), `POST /api/speedcheck/settings`, `POST /api/speedcheck/run/laptop`, `GET /api/speedcheck/plan/router`, `POST /api/speedcheck/run/router`. Runs are refused while another run is in progress (409).

- [ ] Tests in `test/speedcheck.js` against the module functions; route smoke test that no response contains the password. Commit.

### Task 7: The page

**Files:** Create `public/speedcheck.html`, `public/speedcheck-page.js`; Modify `public/app.js` (nav link "Speed check" under Network, icon), `public/i18n.js` (Arabic strings), `public/quick-search.js`.

- [ ] Mode switch (Laptop / Router), Start button, live progress per path, results table (path, measured, expected, verdict, source), overall verdict sentence, Copy text / WhatsApp buttons (reuse `window.TowerDesk.messages.waShare`), history list, settings panel (paths, expected speeds, test account, router + port). Router mode shows the command preview and needs the write switch.
- [ ] Browser check: English and Arabic, light and dark, 375 px, both modes (router mode against the lab). Commit.

### Task 8: Lab and real-line check

- [ ] Lab: on the GNS3 Gateway CHR add a PPPoE server with a 15M profile (lab only), serve a test file from the PC, run router mode from Master → about 15 Mb/s; check `print where comment="TowerDesk speed check"` is empty afterwards on Master. Document in `lab/README.md`.
- [ ] Real run in laptop mode on this PC for all five defaults; record which hosts answered and from where; note in `PROGRESS.md` which defaults still need confirming on an Iraqi tower line.
