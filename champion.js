import { escape, badge } from './schedule-view.js';
import { matchIcon } from './match-icons.js';

const COLORS = ['#eebc51', '#f7d98b', '#1856c1', '#83b4ff', '#ffffff', '#e2564a', '#3fb68b'];

// Juara season yang sudah diumumkan panitia. Ganti teamId setiap season baru.
export const SEASON_CHAMPION = { teamId: 'gajah-mada', season: 'MSL 2026 · Season 1' };

const SPOTLIGHT_CONFETTI = 42;

export function championRecord(team) {
  const net = `${team.net > 0 ? '+' : ''}${team.net}`;
  return [
    { value: `${team.wins}–${team.losses}`, label: team.losses === 0 ? 'Tak terkalahkan' : 'Match W–L' },
    { value: String(team.points), label: 'Match point' },
    { value: `${team.gameWins}–${team.gameLosses}`, label: 'Game W–L' },
    { value: net, label: 'Net game' }
  ];
}

// Section besar di beranda: logo, nama team, rekor, dan roster juara.
export function renderChampionSpotlight(section, team, season = SEASON_CHAMPION.season) {
  if (!section || !team) return;
  const confetti = Array.from({ length: SPOTLIGHT_CONFETTI }, (_, i) => {
    const color = COLORS[i % COLORS.length];
    return `<i style="--x:${(i * 37) % 100}%;--c:${color};--d:${-((i * 7) % 11)}s;--t:${7 + (i % 5)}s;--s:${.7 + (i % 4) * .2};--sway:${i % 2 ? '' : '-'}${18 + (i % 3) * 10}px"></i>`;
  }).join('');
  const players = team.players.map((username, i) => `<li style="--i:${i}">
      <span class="spotlight-number">${String(i + 1).padStart(2, '0')}</span>
      <div><strong>${escape(team.playerNames?.[i] || username)}</strong><span class="spotlight-username">${escape(username)}</span></div>
      ${team.playerRoles?.[i] ? `<span class="spotlight-role">${escape(team.playerRoles[i])}</span>` : ''}
    </li>`).join('');
  section.innerHTML = `<div class="spotlight-rays" aria-hidden="true"></div>
    <div class="spotlight-bunting" aria-hidden="true"></div>
    <div class="spotlight-confetti" aria-hidden="true">${confetti}</div>
    <div class="wrap spotlight-inner">
      <div class="spotlight-head">
        <div class="spotlight-logo">${badge(team)}<span class="spotlight-crown" aria-hidden="true">${matchIcon('trophy')}</span></div>
        <div class="spotlight-copy">
          <span class="spotlight-eyebrow">${matchIcon('trophy')} JUARA ${escape(season.toUpperCase())}</span>
          <p class="spotlight-kicker">Selamat kepada sang juara</p>
          <h2 id="spotlight-title">${escape(team.name)}<span>!</span></h2>
          <p class="spotlight-lead">${team.losses === 0 ? `Menyapu bersih ${team.wins} match tanpa kekalahan dan` : 'Konsisten sepanjang regular season dan'} resmi menjadi juara pertama MLBB SESI League.</p>
          <dl class="spotlight-stats">${championRecord(team).map(s => `<div><dt>${escape(s.label)}</dt><dd>${escape(s.value)}</dd></div>`).join('')}</dl>
        </div>
      </div>
      <div class="spotlight-roster-head"><span>THE CHAMPIONS</span><b>${team.players.length} pemain</b></div>
      <ul class="spotlight-roster" aria-label="Roster juara ${escape(team.name)}">${players}</ul>
    </div>`;
  section.hidden = false;
}
