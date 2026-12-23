'use strict';

const { spawn } = require('child_process');

const DEV_PORTS = new Set([80, 443, 3000, 3001, 3002, 4000, 4200, 4321, 5000, 5001, 5173, 5174, 5500, 7000, 8000, 8001, 8080, 8081, 8443, 8888, 9000, 9222, 9229]);
const DB_PORTS = new Set([1433, 1521, 3306, 5432, 6379, 9042, 9200, 11211, 27017]);
const SYSTEM_PROCS = new Set(['system', 'idle', 'lsass', 'wininit', 'services', 'svchost', 'spoolsv', 'csrss', 'smss']);

function categorizePort(port, procName, pid) {
  const lower = (procName || '').toLowerCase();
  if (pid <= 4 || SYSTEM_PROCS.has(lower)) return 'system';
  if (DB_PORTS.has(port) || /postgres|mysql|mongo|redis|sqlservr|elastic/i.test(lower)) return 'database';
  if (DEV_PORTS.has(port) || /node|python|uvicorn|vite|next|ruby|go|php|deno|bun|nginx|apache|caddy|iis/i.test(lower)) return 'dev';
  return 'other';
}

function runPowerShell(script, timeoutMs = 15000) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let done = false;

    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, shell: false }
    );

    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        try { child.kill(); } catch (_) {}
        resolve({ code: -1, stdout, stderr: stderr + '\nTimed out' });
      }
    }, timeoutMs);

    child.stdout.on('data', (c) => { stdout += c.toString('utf8'); });
    child.stderr.on('data', (c) => { stderr += c.toString('utf8'); });
    child.on('error', (err) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve({ code: -1, stdout, stderr: err.message });
      }
    });
    child.on('close', (code) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve({ code: code ?? 0, stdout, stderr });
      }
    });
  });
}

async function listPorts() {
  const psScript = [
    '$conns = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Select-Object LocalAddress, LocalPort, OwningProcess',
    '$procs = @{}',
    'Get-Process -ErrorAction SilentlyContinue | ForEach-Object { $procs[[int]$_.Id] = $_ }',
    '$rows = foreach ($c in $conns) {',
    '  $p = $procs[[int]$c.OwningProcess]',
    '  $mem = if ($p) { [math]::Round($p.WorkingSet64 / 1MB, 1) } else { 0 }',
    '  $name = if ($p) { $p.ProcessName } else { "Unknown" }',
    '  $path = try { if ($p -and $p.Path) { $p.Path } else { "" } } catch { "" }',
    '  [PSCustomObject]@{',
    '    localAddress = $c.LocalAddress',
    '    port = [int]$c.LocalPort',
    '    pid = [int]$c.OwningProcess',
    '    processName = $name',
    '    memoryMB = $mem',
    '    path = $path',
    '  }',
    '}',
    '$rows | ConvertTo-Json -Compress -Depth 2',
  ].join('\n');

  const res = await runPowerShell(psScript, 15000);
  if (res.code !== 0 && !res.stdout.trim()) {
    throw new Error(res.stderr.trim() || 'Failed to inspect listening ports.');
  }

  const raw = res.stdout.trim();
  if (!raw) return [];

  let parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) parsed = [parsed];

  // Deduplicate identical port + pid pairs (keep IPv4/loopback preference)
  const byKey = new Map();
  for (const r of parsed) {
    const key = `${r.port}:${r.pid}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        ...r,
        addresses: [r.localAddress],
        category: categorizePort(r.port, r.processName, r.pid),
        isSystem: r.pid <= 4 || SYSTEM_PROCS.has((r.processName || '').toLowerCase()),
        url: `http://localhost:${r.port}`,
      });
    } else if (!existing.addresses.includes(r.localAddress)) {
      existing.addresses.push(r.localAddress);
    }
  }

  const list = Array.from(byKey.values());
  list.sort((a, b) => a.port - b.port);
  return list;
}

async function killProcess(pid) {
  const numPid = Number(pid);
  if (!Number.isInteger(numPid) || numPid <= 4) {
    throw new Error('Refusing to stop critical Windows system process (PID <= 4).');
  }
  const res = await runPowerShell(`Stop-Process -Id ${numPid} -Force -ErrorAction Stop`, 10000);
  if (res.code !== 0) {
    throw new Error(res.stderr.trim() || `Could not terminate PID ${numPid}. Try running PortPilot as Administrator.`);
  }
  return { ok: true, pid: numPid };
}

module.exports = { listPorts, killProcess, categorizePort };
