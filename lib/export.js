// Builds the "one folder per property" zip of full-range CSVs.
import { get, getAll } from './db.js';
import { zipFiles } from './zip.js';

export async function buildPropertiesZip(ids) {
  const q = (v) => (/[",\n]/.test(v = String(v ?? '')) ? `"${v.replace(/"/g, '""')}"` : v);
  const csv = (head, rows) => [head, ...rows.map((r) => r.map(q).join(','))].join('\n');
  const files = [], used = new Set();
  for (const id of ids) {
    const [prop, daily, exports, breakdowns] = await Promise.all([get('properties', id), getAll('daily', 'propertyId', id), getAll('exports', 'propertyId', id), getAll('breakdowns', 'propertyId', id)]);
    let dir = (prop?.label || id).replace(/[^a-z0-9.-]+/gi, '_'); // folder name must be unique per property
    while (used.has(dir)) dir += '_';
    used.add(dir);
    daily.sort((a, b) => a.date.localeCompare(b.date));
    files.push({ name: `${dir}/daily.csv`, text: csv('date,total_crawl_requests,total_download_bytes,avg_response_ms', daily.map((r) => [r.date, r.requests, r.bytes, r.avgResponseMs])) });
    files.push({ name: `${dir}/breakdowns.csv`, text: csv('captured_at,range_start,range_end,dimension,value,requests,pct', breakdowns.map((b) => { const e = exports.find((x) => x.id === b.exportId); return [b.capturedAt, e?.rangeStart, e?.rangeEnd, b.dimension, b.value, b.requests, b.pct]; })) });
    files.push({ name: `${dir}/backups.csv`, text: csv('captured_at,range_start,range_end,days,source,file', exports.map((e) => [e.capturedAt, e.rangeStart, e.rangeEnd, e.dailyCount, e.source, e.fileName])) });
  }
  return zipFiles(files);
}

export function downloadBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
