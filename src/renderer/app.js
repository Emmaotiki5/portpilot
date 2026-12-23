'use strict';

const api = window.portPilot;
const state = {
  ports: [],
  category: 'all',
  selected: null,
  timer: null,
};

function $(id) { return document.getElementById(id); }

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('toastStack').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function categoryBadge(cat) {
  const labels = { dev: 'Dev & Web', database: 'Database', system: 'System', other: 'App' };
  return `<span class="badge badge-${esc(cat)}">${labels[cat] || 'App'}</span>`;
}

async function refresh() {
  try {
    const ports = await api.listPorts();
    state.ports = ports;
    updateStats();
    renderTable();
    $('statusBar').textContent = `Updated ${new Date().toLocaleTimeString()} • ${ports.length} listening port${ports.length === 1 ? '' : 's'}`;
  } catch (err) {
    $('statusBar').textContent = `Error scanning ports: ${err.message}`;
    toast(err.message, 'err');
  }
}

function updateStats() {
  const p = state.ports;
  const devCount = p.filter((x) => x.category === 'dev').length;
  const dbCount = p.filter((x) => x.category === 'database').length;
  const seenPids = new Set();
  let totalMem = 0;
  for (const item of p) {
    if (!seenPids.has(item.pid)) {
      seenPids.add(item.pid);
      totalMem += item.memoryMB || 0;
    }
  }
  $('statTotal').textContent = String(p.length);
  $('statDev').textContent = String(devCount);
  $('statDb').textContent = String(dbCount);
  $('statMem').textContent = totalMem >= 1024 ? `${(totalMem / 1024).toFixed(1)} GB` : `${Math.round(totalMem)} MB`;
}

function renderTable() {
  const q = $('searchInput').value.trim().toLowerCase();
  const rows = state.ports.filter((p) => {
    if (state.category === 'dev' && p.category !== 'dev') return false;
    if (state.category === 'database' && p.category !== 'database') return false;
    if (state.category === 'non-system' && p.isSystem) return false;
    if (q) {
      return (
        String(p.port).includes(q) ||
        String(p.pid).includes(q) ||
        (p.processName || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const tbody = $('portsTbody');
  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">No matching listening ports.</td></tr>';
    return;
  }

  tbody.innerHTML = rows
    .map(
      (p) => `
      <tr data-key="${p.port}:${p.pid}">
        <td class="port-num">:${p.port}</td>
        <td><strong>${esc(p.processName)}</strong></td>
        <td class="mono">${p.pid}</td>
        <td>${categoryBadge(p.category)}</td>
        <td class="mono">${esc(p.addresses.join(', '))}</td>
        <td class="mono">${p.memoryMB} MB</td>
        <td class="col-actions">
          <div class="actions-cell">
            <button class="btn btn-ghost btn-xs" data-open="${esc(p.url)}" title="Open in browser">Open</button>
            <button class="btn btn-ghost btn-xs" data-copy="${esc(p.url)}" title="Copy URL">Copy</button>
            <button class="btn btn-danger btn-xs" data-kill="${p.pid}" data-name="${esc(p.processName)}" data-port="${p.port}" ${p.isSystem ? 'disabled title="System process"' : ''}>Kill</button>
          </div>
        </td>
      </tr>`
    )
    .join('');

  tbody.querySelectorAll('tr[data-key]').forEach((tr) => {
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      const [port, pid] = tr.dataset.key.split(':').map(Number);
      const item = state.ports.find((x) => x.port === port && x.pid === pid);
      if (item) openDrawer(item);
    });
  });

  tbody.querySelectorAll('[data-open]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api.openUrl(btn.dataset.open);
    });
  });
  tbody.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api.copyText(btn.dataset.copy);
      toast(`Copied ${btn.dataset.copy}`, 'ok');
    });
  });
  tbody.querySelectorAll('[data-kill]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await handleKill(Number(btn.dataset.kill), btn.dataset.name, Number(btn.dataset.port));
    });
  });
}

async function handleKill(pid, name, port) {
  if (!confirm(`Stop process "${name}" (PID ${pid}) listening on port ${port}?`)) return;
  try {
    await api.killProcess(pid);
    toast(`Stopped ${name} (PID ${pid})`, 'ok');
    $('detailDrawer').classList.add('hidden');
    setTimeout(refresh, 350);
  } catch (err) {
    toast(err.message, 'err');
  }
}

function openDrawer(item) {
  state.selected = item;
  $('drawerTitle').textContent = `Port :${item.port} — ${item.processName}`;
  $('drawerBody').innerHTML = `
    <dl class="kv">
      <dt>URL</dt><dd class="mono">${esc(item.url)}</dd>
      <dt>Process</dt><dd>${esc(item.processName)}</dd>
      <dt>PID</dt><dd class="mono">${item.pid}</dd>
      <dt>Category</dt><dd>${categoryBadge(item.category)}</dd>
      <dt>Addresses</dt><dd class="mono">${esc(item.addresses.join(', '))}</dd>
      <dt>Memory</dt><dd class="mono">${item.memoryMB} MB</dd>
      <dt>Executable</dt><dd class="mono">${esc(item.path || 'Protected / unavailable')}</dd>
    </dl>
  `;
  $('drawerFooter').innerHTML = `
    <button class="btn btn-primary" style="flex:1" id="dOpenBtn">Open in Browser</button>
    <button class="btn btn-danger" id="dKillBtn" ${item.isSystem ? 'disabled' : ''}>Kill PID</button>
  `;
  $('dOpenBtn').addEventListener('click', () => api.openUrl(item.url));
  $('dKillBtn').addEventListener('click', () => handleKill(item.pid, item.processName, item.port));
  $('detailDrawer').classList.remove('hidden');
}

function setAutoRefresh(ms) {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
  const interval = Number(ms);
  if (interval > 0) {
    state.timer = setInterval(refresh, interval);
  }
}

function init() {
  $('refreshBtn').addEventListener('click', refresh);
  $('searchInput').addEventListener('input', renderTable);
  $('autoRefreshSelect').addEventListener('change', (e) => setAutoRefresh(e.target.value));
  $('closeDrawerBtn').addEventListener('click', () => $('detailDrawer').classList.add('hidden'));

  $('categoryPills').querySelectorAll('.pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('categoryPills').querySelectorAll('.pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.category = btn.dataset.cat;
      renderTable();
    });
  });

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      $('searchInput').focus();
      $('searchInput').select();
    } else if (e.key === 'Escape') {
      $('detailDrawer').classList.add('hidden');
    }
  });

  refresh();
  setAutoRefresh($('autoRefreshSelect').value);
}

document.addEventListener('DOMContentLoaded', init);
