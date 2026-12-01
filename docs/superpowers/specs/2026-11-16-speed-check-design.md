# Speed check: design

Date: 2026-11-16. Status: waiting for the owner's approval. Approach chosen by the owner: build A (laptop) and B (router) together.

## Why

When a customer complains ("TikTok is slow", "YouTube buffers"), the tower owner has to know whose problem it is. Today he calls his provider, and the provider's support tells him to plug a laptop into his line, dial a separate PPPoE test account (so nobody else shares it), open YouTube and watch Task Manager. If the test account reaches the speed it is given on that path (for example 15 Mb/s on GGC), the provider and its caches are fine, and the fault is in the owner's own network or at the customer (sector, radio, phone). If it does not, the owner has proof for the provider.

The speed check does that same test from TowerDesk, for every path at once: GGC (Google/YouTube cache), FNA (Facebook/Instagram cache), Akamai (TikTok and others), Cloudflare, and international (not cached in Iraq).

## Goals

- One button: measure each path through a dedicated, unshared PPPoE test session, and show the speed per path.
- Two ways to run it:
  - **A, laptop:** the PC running TowerDesk is on the PPPoE test connection; TowerDesk downloads directly.
  - **B, router:** TowerDesk has the owner's main MikroTik open a temporary PPPoE test session, download through it, report, and remove everything it added.
- Show where each download really came from (address and name), so a "GGC" test that actually came from abroad is visible, not silently wrong.
- Optional expected speeds per path. The owner usually does not know them; he gets them from the provider when he asks. Without them, the result is still useful: paths are compared with each other (one far below the rest stands out). With them, each path gets a verdict: full speed, or below what the provider should give.
- A plain verdict at the end: "Provider side looks fine: the problem is in your network or at the customer", or "Akamai is below the others / below what your provider should give: call your provider", plus a short text to copy or send by WhatsApp (TowerDesk sends nothing itself).
- Keep each run with date and time (last 50), so the owner can show history.

## Non-goals

- Not a speed test of a customer's own connection or radio.
- Not continuous monitoring or scheduled tests (could come later).
- No speed test servers of our own; TowerDesk only downloads public files.
- TowerDesk does not create PPPoE accounts; the provider gives the test account.

## Anti-goals (would be a failure even if it "works")

- Blaming the provider when the download took the wrong path (for example an "Akamai" file served from abroad). Every result shows its source address; a result whose path cannot be confirmed is marked "path not confirmed", never "provider fault".
- Leaving anything behind on the main router after a router test, or cutting the owner's internet. Router mode adds only items marked "TowerDesk speed check", removes them in every outcome, and cleans up leftovers at the start of the next run.
- Showing the test account's password anywhere.
- Using the owner's whole line so customers notice: each path runs for a few seconds only, one path at a time.

## Constraints

- Offline app: the speed check is the only feature that needs the internet, and only when the owner presses the button.
- Router writes only when the admin "allow writing" switch is on (same switch as Set up a device), with a preview of the exact commands first.
- Passwords stored encrypted (same storage as device logins), never logged or returned.
- English and Arabic, light and dark, phone and desktop (project definition of done).
- No new dependency (Node's own http/https and dns; RouterOS API already in the project).

## Approaches considered

- **A, laptop, measured by TowerDesk itself.** Same as the provider's manual method, nothing written to any router. Needs someone at the line with the laptop dialled in. Measured by Node with several parallel connections (like common speed tests) so one TCP stream does not under-read the limit.
- **B, router, measured by RouterOS `/tool fetch`.** One button from anywhere, no laptop. Writes temporary settings to the main router; RouterOS fetch is a single stream, so on a fast path it can read a little low. Mitigation: run 2 to 4 fetches at once and add them up.
- **C, browser on the owner's phone** (rejected): browsers do not let a page measure downloads from other sites (CORS), so GGC/FNA could not be measured reliably.
- Owner chose: **A and B together**, sharing the same paths, results page and history.

## How it works

### Paths (shared by A and B)
A list the owner can edit (Settings or the Speed check page): name, test file address (URL), expected speed in Mb/s (optional), and an optional address-list name on the main MikroTik that proves the path (for example `GGC`). Defaults shipped, each to be confirmed on a real Iraqi line:
- GGC: a large Google download served through `gvt1.com` (Chrome / Play downloads are served by Google Global Cache nodes).
- FNA: a large public file on `fbcdn.net` (FNA nodes have `fna` in their names).
- Akamai: a large file on an Akamai-served download host.
- Cloudflare: `speed.cloudflare.com/__down?bytes=…`.
- International: a test file abroad (for example `proof.ovh.net`), fetched over HTTPS with a random query so no cache can answer.

### Measuring (A)
For each path: resolve the address, download for about 8 seconds with 4 parallel connections, ignore the first second (ramp-up), report Mb/s, the bytes, the source address and its reverse name. Detects whether the PC's internet currently goes through a PPPoE connection and warns if it does not ("You are not on the PPPoE test connection: the result includes your whole network").

### Measuring (B)
On the main MikroTik chosen by the owner (a device in TowerDesk with the MikroTik API), with writing on and after a preview:
1. Add a PPPoE client on the port facing the provider, with the test account, not adding a default route.
2. Send only the test downloads through it (a routing table and rules that match the test files' addresses), never customer traffic.
3. Run `/tool fetch` per path (2 to 4 at once, about 8 seconds), read bytes and time, add them up.
4. Remove everything carrying the comment "TowerDesk speed check", whatever happened.
RouterOS 6 and 7 differ in routing commands; both are supported.

### Path proof
If an address-list name is set for a path and TowerDesk can read the main MikroTik, the source address is checked against that list ("in list GGC on Gateway"). Otherwise the reverse name is shown and the owner judges.

### Results
Per path: measured Mb/s, expected (if set), verdict, source. Overall verdict sentence and copy/WhatsApp text. History of the last 50 runs.

## What the owner decided

- The feature is for the tower owner, not for the provider's support.
- The test uses a separate PPPoE test account so the line is not shared.
- Expected speeds are optional; the owner gets them from the provider.
- Build both A and B.

## Left to the builder (my calls, open to correction)

- Page name "Speed check", in the Network menu; history on the same page.
- 8 seconds and 4 connections per path; one path at a time.
- Default test URLs as above, editable.
- B is limited to one main MikroTik chosen on the page.

## What needs the owner later

- Confirming on his real line which default URLs actually land on GGC, FNA and Akamai (the provider's support, the user, can help).
- The test account's username and password, and the expected speeds, from the provider.

## Testing

- Unit tests: speed maths, verdicts, path-proof matching, RouterOS command builder (v6 and v7), cleanup commands, password never in output.
- A: a local fake download server (known speed) to check the measurement; a real run on this PC's internet for all five paths.
- B: the GNS3 lab: a PPPoE server with a 15 Mb/s profile on a lab router, the "main" router dials it, test files served from the PC; check the result is about 15 and that nothing is left on the router.
