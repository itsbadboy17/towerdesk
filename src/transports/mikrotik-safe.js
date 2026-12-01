// A RouterOS terminal session in SAFE MODE, over SSH. Used for changes that could cut a router off (the speed check's
// temporary PPPoE test session). In safe mode RouterOS remembers every change; if this session is lost (the router
// stops answering, the cable is pulled, TowerDesk stops), RouterOS undoes all of them by itself. TowerDesk never
// commits: when the work is done it leaves with Ctrl+D, which also undoes everything. So nothing done here can stay on
// the router by accident.
// Reuses the SSH shell and prompt reader of the MAC-Telnet driver.
const { openRelayShell, Expect, MacError } = require('./mikrotik-mac');
const { ERROR_RE } = require('../../public/macreach-model.js');

// Normal prompt "[admin@Core] > "; in safe mode RouterOS shows "[admin@Core] <SAFE> " (no ">"; checked on 6.49).
const PROMPT = /\]\s*(<SAFE>|>)\s*$/;
const SAFE_PROMPT = /\]\s*<SAFE>\s*$/;
// After a command: the prompt on a NEW line. While echoing what is typed RouterOS redraws the line (with \r), so the
// prompt also shows up mid-echo; only the one after \n means the command has finished.
const DONE = /\n[^\n]*\]\s*(<SAFE>|>)\s*$/;

// "/interface/pppoe-client/add name=x" -> "/interface pppoe-client add name=x" (the form RouterOS 6 and 7 both accept).
function cliLine(line) {
  const sp = line.indexOf(' ');
  const head = sp < 0 ? line : line.slice(0, sp), rest = sp < 0 ? '' : line.slice(sp);
  return '/' + head.replace(/^\//, '').split('/').join(' ') + rest;
}

async function openSafe({ host, port = 22, username, password, waitMs = 15000, openShell }) {
  const shell = await (openShell || openRelayShell)({ host, port, username, password });
  const ex = new Expect(shell, [password]);
  let lost = false;
  shell.on('close', () => { lost = true; });
  try {
    await ex.waitFor(PROMPT, waitMs);
    ex.buf = ''; shell.write('\u0018'); // Ctrl+X: take safe mode
    const r = await ex.waitFor([SAFE_PROMPT, /safe mode.*(taken|already)/i, PROMPT], waitMs);
    if (r.index === 2) throw new MacError('safe', 'The router did not go into safe mode (another session may hold it). Nothing was changed.');
  } catch (e) { try { shell.end(); } catch (x) { /* closed */ } throw e instanceof MacError ? e : new MacError('safe', 'Could not open safe mode on the router.'); }
  return {
    get lost() { return lost || ex.closed; },
    // Run one command; throws with the router's message when it refuses (passwords masked).
    async run(line, mask) {
      if (lost || ex.closed) throw new MacError('lost', 'The router stopped answering.');
      ex.send(cliLine(line));
      const out = await ex.waitFor(DONE, waitMs).catch(() => { throw new MacError('lost', 'The router stopped answering.'); });
      if (ERROR_RE.test(out.text)) throw new MacError('command', 'The router refused: ' + (mask || line).slice(0, 120) + ' (' + ex.mask(out.text.replace(/\s+/g, ' ').trim()).slice(0, 120) + ')');
      return out.text;
    },
    // Leave with Ctrl+D: in safe mode this undoes every change made in this session and logs out.
    async undo() {
      if (lost || ex.closed) return { undone: 'by-router' };
      ex.buf = ''; shell.write('\u0004');
      await ex.waitFor([/closed|bye|logout|undo/i, PROMPT], 8000).catch(() => {});
      try { shell.end(); } catch (e) { /* closed */ }
      return { undone: 'ctrl-d' };
    }
  };
}

module.exports = { openSafe, cliLine, PROMPT, SAFE_PROMPT, DONE };
