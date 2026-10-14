import { getDataSource, loadDataJSON } from './data-sources.js';
export const MATCH_STREAMS_PATH = getDataSource('matchStreams');
export const MATCH_TIMES = ['12:15', '16:45'];

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}

export function getStreamUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function applyMatchStreams(data, config) {
  if (!config || !Array.isArray(config.matches)) throw new Error('Format match-streams.json tidak valid.');
  const matches = new Map(data.matches.map(match => [match.id, match]));
  const teams = new Map(data.teams.map(team => [team.id, team]));
  const streams = new Map();
  for (const entry of config.matches) {
    const match = matches.get(entry?.id);
    if (!match || streams.has(entry.id)) throw new Error('ID pertandingan streaming tidak dikenal atau duplikat.');
    if (typeof entry.streamUrl !== 'string' || (entry.streamUrl.trim() && !getStreamUrl(entry.streamUrl))) throw new Error(`Link streaming ${entry.id} harus berupa URL HTTP/HTTPS lengkap atau kosong.`);
    if (entry.date !== undefined && !validDate(entry.date)) throw new Error(`Tanggal ${entry.id} harus berupa tanggal valid YYYY-MM-DD.`);
    if (entry.time !== undefined && !MATCH_TIMES.includes(entry.time)) throw new Error(`Jam ${entry.id} harus 12:15 atau 16:45 WIB.`);
    for (const [field, expected] of [['week',match.week],['teamA',teams.get(match.a).name],['teamB',teams.get(match.b).name]]) {
      if (entry[field] !== undefined && entry[field] !== expected) throw new Error(`Identitas pertandingan ${entry.id} tidak sesuai pada ${field}.`);
    }
    streams.set(entry.id, {
      streamUrl: getStreamUrl(entry.streamUrl) || '',
      date: entry.date ?? match.date,
      time: entry.time ?? match.time
    });
  }
  const next = structuredClone(data);
  next.matches.forEach(match => { Object.assign(match, streams.get(match.id) || {streamUrl:''}); });
  return next;
}

export async function loadMatchStreams(data, fetcher = fetch) {
  try {
    return applyMatchStreams(data, await loadDataJSON('matchStreams', fetcher));
  } catch (error) {
    // Keep the baseline visible, but explicitly label it when the live schedule fails.
    console.warn('Jadwal dan link streaming belum tersedia:', error);
    return {...data, scheduleNotice:'Jadwal terbaru belum dapat dimuat. Jadwal cadangan ditampilkan; konfirmasi tanggal dan jam kepada panitia.'};
  }
}
