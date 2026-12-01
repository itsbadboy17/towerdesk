// Keeps Windows from going to sleep while something long is running (the hourly speed check).
// A small PowerShell child asks Windows (SetThreadExecutionState: ES_CONTINUOUS | ES_SYSTEM_REQUIRED) to stay awake
// and holds that until it ends. It reads its stdin, so if TowerDesk stops for any reason the pipe closes and the
// child ends with it: the PC can sleep again. The screen may still turn off; only sleep is held off.
// Closing a laptop lid follows the lid setting in Windows, which this cannot override.
const { spawn } = require('child_process');

const SCRIPT = [
  "$sig = '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f);'",
  "$k = Add-Type -MemberDefinition $sig -Name TdAwake -Namespace TowerDesk -PassThru",
  '[void]$k::SetThreadExecutionState([uint32]2147483649)', // 0x80000001
  "Write-Output 'awake'",
  '[void][Console]::In.ReadToEnd()'
].join('; ');

let child = null;
let spawnFn = (cmd, args, o) => spawn(cmd, args, o);

function hold(on) {
  if (process.platform !== 'win32' && spawnFn === spawn) return { holding: false, reason: 'not windows' };
  if (on && !child) {
    try {
      child = spawnFn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', SCRIPT], { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true });
      child.on('exit', () => { child = null; });
      child.on('error', () => { child = null; });
    } catch (e) { child = null; }
  } else if (!on && child) {
    try { child.stdin.end(); } catch (e) { /* gone */ }
    try { child.kill(); } catch (e) { /* gone */ }
    child = null;
  }
  return { holding: !!child };
}
function holding() { return !!child; }

module.exports = { hold, holding, _use: (fn) => { spawnFn = fn; } };
