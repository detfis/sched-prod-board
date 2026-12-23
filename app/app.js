import { fetchIncidents, ack } from './api.js';

const board = document.querySelector('[data-testid="board"]');
const list = document.querySelector('[data-testid="incident-list"]');
const loader = document.querySelector('[data-testid="loader"]');
const confirmDialog = document.querySelector('[data-testid="confirm"]');
const confirmIdEl = confirmDialog.querySelector('[data-role="confirm-id"]');
const confirmSummaryEl = confirmDialog.querySelector('[data-role="confirm-summary"]');

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const ackedIds = new Set();
const ackingIds = new Set();
const incidentById = new Map();
const rowById = new Map();
let pendingConfirmId = null;
let emptyEl = null;
let refreshing = false;

function formatLocalTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return timeFormatter.format(date);
}

function openConfirm(incidentId) {
  if (ackedIds.has(incidentId) || ackingIds.has(incidentId)) return;
  const incident = incidentById.get(incidentId);
  if (!incident) return;
  pendingConfirmId = incidentId;
  confirmIdEl.textContent = incident.id;
  confirmSummaryEl.textContent = `${incident.severity} · ${incident.service} · ${incident.region} · ${incident.summary}`;
  if (!confirmDialog.open) confirmDialog.showModal();
}

async function performAck(incidentId) {
  if (ackedIds.has(incidentId) || ackingIds.has(incidentId)) return;
  ackingIds.add(incidentId);
  syncRowAction(incidentId);
  try {
    await ack(incidentId);
    ackedIds.add(incidentId);
  } finally {
    ackingIds.delete(incidentId);
    syncRowAction(incidentId);
  }
}

confirmDialog.addEventListener('close', () => {
  const choice = confirmDialog.returnValue;
  confirmDialog.returnValue = '';
  const targetId = pendingConfirmId;
  pendingConfirmId = null;
  if (choice === 'ack' && targetId) {
    void performAck(targetId);
  }
});

function syncRowAction(incidentId) {
  const li = rowById.get(incidentId);
  if (!li) return;
  const slot = li.querySelector('.action-slot');
  if (!slot) return;

  if (ackedIds.has(incidentId)) {
    if (!slot.querySelector('[data-testid="acked"]')) {
      const badge = document.createElement('span');
      badge.dataset.testid = 'acked';
      badge.className = 'acked';
      badge.textContent = 'Acked';
      slot.replaceChildren(badge);
    }
    return;
  }

  let btn = slot.querySelector('[data-testid="ack"]');
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.testid = 'ack';
    btn.className = 'ack-btn';
    btn.textContent = 'Ack';
    btn.addEventListener('click', () => openConfirm(incidentId));
    slot.replaceChildren(btn);
  }
  btn.disabled = ackingIds.has(incidentId);
}

function buildRow(incident) {
  const li = document.createElement('li');
  li.dataset.testid = 'incident-row';
  li.dataset.id = incident.id;
  li.className = `row ${incident.severity}`;

  const idSpan = document.createElement('span');
  idSpan.className = 'id';
  idSpan.textContent = incident.id;

  const sevSpan = document.createElement('span');
  sevSpan.className = 'sev';
  sevSpan.textContent = incident.severity;

  const whatSpan = document.createElement('span');
  whatSpan.className = 'what';
  whatSpan.textContent = `${incident.service} · ${incident.region} · ${incident.summary}`;

  const timeEl = document.createElement('time');
  timeEl.dateTime = incident.openedAt;
  timeEl.textContent = formatLocalTime(incident.openedAt);

  const slot = document.createElement('span');
  slot.className = 'action-slot';

  li.append(idSpan, sevSpan, whatSpan, timeEl, slot);
  rowById.set(incident.id, li);
  syncRowAction(incident.id);
  return li;
}

function render(incidents) {
  if (incidents.length === 0) {
    if (!emptyEl) {
      emptyEl = document.createElement('p');
      emptyEl.dataset.testid = 'empty';
      emptyEl.className = 'empty';
      emptyEl.textContent = 'No incidents.';
      board.insertBefore(emptyEl, list);
    }
    return;
  }

  if (emptyEl) {
    emptyEl.remove();
    emptyEl = null;
  }

  for (let i = 0; i < incidents.length; i += 1) {
    const incident = incidents[i];
    incidentById.set(incident.id, incident);
    const existing = rowById.get(incident.id);
    if (!existing) {
      const li = buildRow(incident);
      list.insertBefore(li, list.children[i] ?? null);
    } else {
      syncRowAction(incident.id);
    }
  }
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const page = await fetchIncidents();
    if (loader?.isConnected) loader.remove();
    render(page.incidents);
  } catch (err) {
    console.error('Failed to refresh incidents', err);
  } finally {
    refreshing = false;
  }
}

await refresh();
setInterval(refresh, 2000);
