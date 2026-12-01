// A USB console cable on Windows, with no new npm dependency. Windows shows the cable as a COM port (COM3, COM8...).
//   listPorts()          the COM ports with their friendly names ("USB Serial Port (COM3)"), from PowerShell
//   open({ port, baud }) a stream to the port: on('data'), on('close'), write(), end()
//
// How open() works: TowerDesk starts a small PowerShell child that opens System.IO.Ports.SerialPort (8 data bits,
// no parity, 1 stop bit, no flow control) and copies bytes both ways, raw: what TowerDesk writes to the child's stdin
// goes to the port, what the port sends comes out on the child's stdout. Control messages ("READY", "ERR ...") go on
// stderr only, so the data stays binary-safe. The child reads stdin without blocking the port (ReadAsync) and stops,
// closing the port, as soon as stdin closes: when TowerDesk calls end(), and also if TowerDesk itself stops.
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const { BAUDS } = require('../../public/ciscosetup-model.js');

const COM_RE = /^COM\d{1,3}$/;
let spawner = (args) => spawn('powershell.exe', args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });

function psArgs(script) {
  return ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')];
}

const LIST_SCRIPT = [
  "$ErrorActionPreference = 'SilentlyContinue'",
  '$names = @([System.IO.Ports.SerialPort]::GetPortNames())',
  "$pnp = @(Get-CimInstance Win32_PnPEntity | Where-Object { $_.Name -match '\\(COM\\d+\\)' } | ForEach-Object { [string]$_.Name })",
  'ConvertTo-Json -Compress -InputObject @{ names = $names; pnp = $pnp }'
].join('\n');

// The JSON PowerShell printed -> [{ port: 'COM3', name: 'USB Serial Port (COM3)' }], sorted by number.
function parseList(json) {
  let j = {};
  try { j = JSON.parse(String(json || '').trim() || '{}') || {}; } catch (e) { j = {}; }
  const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []).map(String);
  const ports = {};
  arr(j.names).forEach((n) => { n = n.trim().toUpperCase(); if (COM_RE.test(n)) ports[n] = ports[n] || ''; });
  arr(j.pnp).forEach((f) => { const m = f.match(/\((COM\d{1,3})\)/i); if (m) ports[m[1].toUpperCase()] = f.trim().slice(0, 120); });
  return Object.keys(ports).sort((a, b) => Number(a.slice(3)) - Number(b.slice(3))).map((p) => ({ port: p, name: ports[p] || p }));
}

function listPorts() {
  if (process.platform !== 'win32') return Promise.resolve([]);
  return new Promise((resolve) => {
    let out = '';
    let child;
    try { child = spawner(psArgs(LIST_SCRIPT)); } catch (e) { return resolve([]); }
    const timer = setTimeout(() => { try { child.kill(); } catch (e) { /* gone */ } }, 15000);
    child.stdout.on('data', (d) => { out += d; });
    child.on('error', () => { clearTimeout(timer); resolve([]); });
    child.on('close', () => { clearTimeout(timer); resolve(parseList(out)); });
    child.stdin.end();
  });
}

// The relay script. port and baud are checked before they are placed in it.
function relayScript(port, baud) {
  if (!COM_RE.test(port)) throw new Error('Choose a COM port from the list.');
  if (BAUDS.indexOf(baud) < 0) throw new Error('Choose a speed from the list.');
  return [
    "$ErrorActionPreference = 'Stop'",
    '$err = [Console]::Error',
    "$p = New-Object System.IO.Ports.SerialPort '" + port + "', " + baud + ', ([System.IO.Ports.Parity]::None), 8, ([System.IO.Ports.StopBits]::One)',
    '$p.Handshake = [System.IO.Ports.Handshake]::None',
    '$p.DtrEnable = $true; $p.RtsEnable = $true; $p.WriteTimeout = 3000',
    "try { $p.Open() } catch { $err.WriteLine('ERR ' + $_.Exception.Message); $err.Flush(); exit 2 }",
    "$err.WriteLine('READY'); $err.Flush()",
    '$in = [Console]::OpenStandardInput(); $out = [Console]::OpenStandardOutput()',
    '$ib = New-Object byte[] 4096; $ob = New-Object byte[] 4096',
    '$t = $in.ReadAsync($ib, 0, $ib.Length)',
    'try {',
    '  while ($true) {',
    '    $busy = $false',
    '    if ($t.IsCompleted) {',
    '      $n = $t.Result',
    '      if ($n -le 0) { break }',
    '      $p.Write($ib, 0, $n); $busy = $true',
    '      $t = $in.ReadAsync($ib, 0, $ib.Length)',
    '    }',
    '    $k = $p.BytesToRead',
    '    if ($k -gt 0) { $n = $p.Read($ob, 0, [Math]::Min($k, $ob.Length)); if ($n -gt 0) { $out.Write($ob, 0, $n); $out.Flush() }; $busy = $true }',
    '    if (-not $busy) { Start-Sleep -Milliseconds 15 }',
    '  }',
    "} catch { $err.WriteLine('ERR ' + $_.Exception.Message); $err.Flush() } finally { try { $p.Close() } catch { } }"
  ].join('\n');
}

function friendly(msg, port) {
  msg = String(msg || '');
  if (/denied|in use|being used/i.test(msg)) return 'The COM port is in use by another program (PuTTY or another TowerDesk window?). Close it and try again.';
  if (/does not exist|not exist|could not find|cannot find/i.test(msg)) return 'The COM port is not there any more. Unplug the cable, plug it in again, then refresh the list.';
  if (/baud|parameter/i.test(msg)) return 'The cable does not accept that speed. Try 9600.';
  return 'TowerDesk could not open the COM port.';
}

// -> Promise of a stream. The stream emits 'data' (Buffer) and 'close' once; write() and end() never throw.
function open({ port, baud }) {
  port = String(port || '').toUpperCase();
  baud = Number(baud) || 9600;
  return new Promise((resolve, reject) => {
    let script;
    try { script = relayScript(port, baud); } catch (e) { return reject(e); }
    if (process.platform !== 'win32' && spawner.isDefault) return reject(new Error('A console cable works only on Windows.'));
    let child;
    try { child = spawner(psArgs(script)); } catch (e) { return reject(new Error('TowerDesk could not start Windows PowerShell.')); }
    const s = new EventEmitter();
    let ready = false, closed = false, errText = '';
    const timer = setTimeout(() => { if (!ready) { try { child.kill(); } catch (e) { /* gone */ } reject(new Error('Windows did not open the COM port in time.')); } }, 15000);
    s.write = (d) => { if (closed) return false; try { return child.stdin.write(d); } catch (e) { return false; } };
    s.end = () => {
      if (closed) return;
      try { child.stdin.end(); } catch (e) { /* gone */ }
      setTimeout(() => { if (!closed) try { child.kill(); } catch (e) { /* gone */ } }, 3000);
    };
    s.destroy = s.end;
    s.port = port; s.baud = baud;
    child.stdout.on('data', (d) => s.emit('data', d));
    child.stderr.on('data', (d) => {
      errText += String(d);
      if (!ready && /READY/.test(errText)) { ready = true; clearTimeout(timer); resolve(s); }
      if (errText.length > 4000) errText = errText.slice(-2000);
    });
    child.stdin.on('error', () => { /* the child went away; 'close' follows */ });
    child.on('error', () => { if (!ready) { clearTimeout(timer); reject(new Error('TowerDesk could not start Windows PowerShell.')); } });
    child.on('close', () => {
      closed = true;
      clearTimeout(timer);
      if (!ready) { const m = errText.match(/ERR (.*)/); return reject(new Error(friendly(m ? m[1] : '', port))); }
      const m = errText.match(/ERR (.*)/);
      s.lastError = m ? friendly(m[1], port) : '';
      s.emit('close');
    });
  });
}

spawner.isDefault = true;
module.exports = { listPorts, open, parseList, relayScript, BAUDS, COM_RE, _use: (fn) => { spawner = fn; } };
