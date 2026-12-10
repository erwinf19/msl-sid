import { escape, badge } from './schedule-view.js';
import { matchIcon } from './match-icons.js';

const SEEN_KEY = 'msl-champion-seen';
const COLORS = ['#eebc51', '#f7d98b', '#1856c1', '#83b4ff', '#ffffff', '#e2564a', '#3fb68b'];

export function championSummary(team) {
  const net = `${team.net > 0 ? '+' : ''}${team.net}`;
  const record = team.losses === 0 ? `Tak terkalahkan dengan ${team.wins} kemenangan beruntun` : `${team.wins} menang, ${team.losses} kalah`;
  return `${record} · ${team.points} poin · net game ${net}`;
}

// Lightweight canvas confetti: two side cannons, then a gentle rain.
function launchConfetti(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let width = 0, height = 0, frame = 0, raf = 0, stopped = false;
  const resize = () => {
    width = canvas.clientWidth; height = canvas.clientHeight;
    canvas.width = width * dpr; canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);
  const pieces = [];
  const spawn = (x, y, angle, spread, speed, count) => {
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - .5) * spread, v = speed * (.55 + Math.random() * .6);
      pieces.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 6 + Math.random() * 6, h: 8 + Math.random() * 10, rot: Math.random() * Math.PI, vr: (Math.random() - .5) * .35, tilt: Math.random() * Math.PI, vt: .05 + Math.random() * .1, color: COLORS[Math.floor(Math.random() * COLORS.length)], round: Math.random() < .25, life: 0 });
    }
  };
  const burst = () => {
    spawn(0, height * .75, -Math.PI / 3, .9, 17, 90);
    spawn(width, height * .75, -Math.PI * 2 / 3, .9, 17, 90);
  };
  burst();
  const tick = () => {
    if (stopped) return;
    frame++;
    if (frame === 45) burst();
    if (frame < 300 && frame % 4 === 0) spawn(Math.random() * width, -20, Math.PI / 2, .6, 3, 3);
    ctx.clearRect(0, 0, width, height);
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      p.life++; p.vx *= .985; p.vy = p.vy * .985 + .32; p.x += p.vx + Math.sin(p.life * .05) * .6; p.y += p.vy; p.rot += p.vr; p.tilt += p.vt;
      if (p.y > height + 40) { pieces.splice(i, 1); continue; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.tilt)), p.w, p.h * Math.abs(Math.cos(p.tilt)));
      ctx.restore();
    }
    if (pieces.length || frame < 300) raf = requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, width, height);
  };
  raf = requestAnimationFrame(tick);
  return () => { stopped = true; cancelAnimationFrame(raf); window.removeEventListener('resize', resize); ctx.clearRect(0, 0, width, height); };
}

// Shown once per browser session for each champion.
export function showChampionCelebration(team, storage = sessionStorage) {
  if (!team) return;
  try { if (storage.getItem(SEEN_KEY) === team.id) return; storage.setItem(SEEN_KEY, team.id); } catch { /* Storage may be blocked; still celebrate. */ }
  const dialog = document.createElement('dialog');
  dialog.className = 'champion-dialog';
  dialog.setAttribute('aria-labelledby', 'champion-title');
  dialog.setAttribute('aria-describedby', 'champion-summary');
  dialog.innerHTML = `<canvas class="champion-confetti" aria-hidden="true"></canvas><div class="champion-card">
    <button class="dialog-close champion-close" type="button" data-champion-close aria-label="Tutup ucapan juara">${matchIcon('close')}</button>
    <span class="champion-eyebrow">${matchIcon('trophy')} JUARA MLBB SESI LEAGUE 2026</span>
    <div class="champion-logo">${badge(team)}</div>
    <p class="champion-congrats">Selamat,</p>
    <h2 id="champion-title">${escape(team.name)}<span>!</span></h2>
    <p class="champion-summary" id="champion-summary">${escape(championSummary(team))}.</p>
    ${team.players?.length ? `<ul class="champion-roster" aria-label="Roster ${escape(team.name)}">${team.players.map(name => `<li>${escape(name)}</li>`).join('')}</ul>` : ''}
    <p class="champion-note">Terima kasih untuk seluruh Muvers yang sudah bertanding. Sampai jumpa di season berikutnya!</p>
    <div class="champion-actions"><a class="button" href="#klasemen" data-champion-close>Lihat klasemen <span aria-hidden="true">↗</span></a></div>
  </div>`;
  document.body.append(dialog);
  let stopConfetti = () => {};
  dialog.addEventListener('click', event => {
    if (event.target.closest('[data-champion-close]') || !event.target.closest('.champion-card')) dialog.close();
  });
  dialog.addEventListener('close', () => {
    stopConfetti();
    document.body.classList.remove('match-modal-open');
    dialog.remove();
  });
  document.body.classList.add('match-modal-open');
  dialog.showModal();
  dialog.querySelector('.champion-actions a').focus({ preventScroll: true });
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) stopConfetti = launchConfetti(dialog.querySelector('.champion-confetti'));
}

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
