import { fetchIncidents, ack } from './api.js';

const board = document.querySelector('[data-testid="board"]');
const list = document.querySelector('[data-testid="incident-list"]');
const loader = document.querySelector('[data-testid="loader"]');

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
let currentIncidents = [];
let emptyEl = null;
let refreshing = false;

function formatLocalTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return timeFormatter.format(date);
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

  li.append(idSpan, sevSpan, whatSpan, timeEl);

  if (ackedIds.has(incident.id)) {
    const badge = document.createElement('span');
    badge.dataset.testid = 'acked';
    badge.className = 'acked';
    badge.textContent = 'Acked';
    li.append(badge);
  } else {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.testid = 'ack';
    btn.className = 'ack-btn';
    btn.textContent = 'Ack';
    btn.disabled = ackingIds.has(incident.id);
    btn.addEventListener('click', async () => {
      if (ackedIds.has(incident.id) || ackingIds.has(incident.id)) return;
      ackingIds.add(incident.id);
      btn.disabled = true;
      try {
        await ack(incident.id);
        ackedIds.add(incident.id);
      } finally {
        ackingIds.delete(incident.id);
        render(currentIncidents);
      }
    });
    li.append(btn);
  }

  return li;
}

function render(incidents) {
  currentIncidents = incidents;
  if (incidents.length === 0) {
    list.replaceChildren();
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

  list.replaceChildren(...incidents.map(buildRow));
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
