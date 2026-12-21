import { getAll } from '../lib/db.js';
import { buildPropertiesZip, downloadBlob } from '../lib/export.js';
import { getSettings, DAY } from '../lib/shared.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '–');

const [props, daily, exports, settings] = await Promise.all([getAll('properties'), getAll('daily'), getAll('exports'), getSettings()]);
const stats = new Map();
for (const d of daily) {
  const s = stats.get(d.propertyId) ?? { days: 0, min: d.date, max: d.date, backups: 0 };
  s.days++; if (d.date < s.min) s.min = d.date; if (d.date > s.max) s.max = d.date;
  stats.set(d.propertyId, s);
}
for (const e of exports) if (stats.has(e.propertyId)) stats.get(e.propertyId).backups++;

// Remember what's unchecked, so properties added later default to selected.
const KEY = 'propsUnselected';
const unselected = new Set(JSON.parse(localStorage.getItem(KEY) || '[]'));
const rows = props.filter((p) => p.lastExportAt).sort((a, b) => a.label.localeCompare(b.label));
document.querySelector('#props').innerHTML = `<thead><tr><th><input type="checkbox" id="sel-all" aria-label="Select all"></th><th>Property</th><th>Type</th><th class="num">Days saved</th><th>Data range</th><th class="num">Backups</th><th>Last backup</th><th>Status</th></tr></thead><tbody>` +
  (rows.map((p) => {
    const s = stats.get(p.id) ?? { days: 0, backups: 0 };
    const due = Date.parse(p.lastExportAt) + settings.intervalDays * DAY <= Date.now();
    return `<tr data-id="${esc(p.id)}" tabindex="0">
      <td><input type="checkbox" data-sel="${esc(p.id)}" ${unselected.has(p.id) ? '' : 'checked'} aria-label="Select ${esc(p.label)}"></td><td>${esc(p.label)}</td><td>${p.id.startsWith('sc-domain:') ? 'Domain' : 'URL prefix'}</td>
      <td class="num">${s.days}</td><td>${s.days ? `${day(s.min)} → ${day(s.max)}` : '–'}</td><td class="num">${s.backups}</td>
      <td>${new Date(p.lastExportAt).toLocaleDateString()}</td>
      <td>${due ? '<span class="tag tag--accent">Due</span>' : '<span class="tag">Saved</span>'}</td></tr>`;
  }).join('') || '<tr><td colspan="8">No properties backed up yet.</td></tr>') + '</tbody>';

const open = (tr) => tr?.dataset.id && (location.href = `dashboard.html?property=${encodeURIComponent(tr.dataset.id)}`);
document.querySelector('#props').addEventListener('click', (e) => e.target.closest('input') || open(e.target.closest('tr')));
document.querySelector('#props').addEventListener('keydown', (e) => e.key === 'Enter' && !e.target.closest('input') && open(e.target.closest('tr')));

const boxes = () => [...document.querySelectorAll('[data-sel]')];
const selAll = document.querySelector('#sel-all');
const sync = () => {
  localStorage.setItem(KEY, JSON.stringify(boxes().filter((c) => !c.checked).map((c) => c.dataset.sel)));
  selAll.checked = boxes().every((c) => c.checked);
};
document.querySelector('#props').addEventListener('change', (e) => { if (e.target.dataset.sel) sync(); });
sync();
selAll.addEventListener('change', (e) => { boxes().forEach((c) => (c.checked = e.target.checked)); sync(); });
document.querySelector('#dl-zip').addEventListener('click', async () => {
  const ids = boxes().filter((c) => c.checked).map((c) => c.dataset.sel);
  const flash = document.querySelector('#flash');
  flash.hidden = ids.length > 0; flash.classList.add('is-error'); flash.textContent = 'Select at least one property.';
  if (ids.length) downloadBlob(`crawlvault-${new Date().toISOString().slice(0, 10)}.zip`, await buildPropertiesZip(ids));
});
