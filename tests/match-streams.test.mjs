import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { tournament as baseTournament } from '../tournament-data.js';
import { applyPublishedTeams } from '../published-teams.js';
import { applyMatchStreams, loadMatchStreams, getStreamUrl, MATCH_STREAMS_PATH } from '../match-streams.js';
import { renderMatchCard } from '../schedule-view.js';
import { matchBroadcast, weekBroadcast } from '../match-actions.js';
import { getCalendarInvite, MATCH_INVITE_EMAIL } from '../match-calendar.js';
import { preparePlayers } from '../draft.js';
import { applyMatchResults } from '../match-results.js';
import { getLoanTeams, lockMatchLineup, emptyLineups, getPlayerRewards } from '../match-lineups.js';

const config = JSON.parse(await readFile(new URL('../assets/match-streams.json', import.meta.url),'utf8'));
const published = JSON.parse(await readFile(new URL('../assets/draft-team-msl.json', import.meta.url),'utf8'));
const tournament = applyPublishedTeams(baseTournament, published);

test('official team IDs and names are consistent in standings, results and stream JSON', async () => {
  const results=JSON.parse(await readFile(new URL('../assets/match-results.json',import.meta.url),'utf8'));
  assert.deepEqual(tournament.teams.map(t=>t.id),published.teams.map(t=>t.name.toLowerCase().replace(/\s+/g,'-')));
  for (const entry of config.matches) {
    const result=results.matches.find(m=>m.id===entry.id);
    assert.deepEqual([entry.teamA,entry.teamB,entry.date,entry.week],[result.teamA,result.teamB,result.date,result.week]);
  }
  const {getStandings}=await import('../league.js');
  const scored=structuredClone(tournament);scored.matches[0].score=[2,1];
  const rows=getStandings(scored);
  const airlangga=rows.find(t=>t.id==='airlangga'),gajahMada=rows.find(t=>t.id==='gajah-mada');
  assert.deepEqual([airlangga.name,airlangga.wins,gajahMada.name,gajahMada.losses],['Airlangga',1,'Gajah Mada',1]);
  assert.equal(published.locked,true);
  assert.deepEqual(scored.teams.map(t=>t.players),tournament.teams.map(t=>t.players));
});

test('all 28 stream entries identify the correct match, and links follow IDs rather than row order', () => {
  assert.equal(config.matches.length,28);
  assert.equal(new Set(config.matches.map(match => match.id)).size,28);
  for (const entry of config.matches) {
    const match=tournament.matches.find(m=>m.id===entry.id);
    assert.equal(entry.teamA,tournament.teams.find(t=>t.id===match.a).name);
    assert.equal(entry.teamB,tournament.teams.find(t=>t.id===match.b).name);
  }
  const source = structuredClone(config);
  source.matches[0].streamUrl = 'https://www.youtube.com/watch?v=match-one';
  source.matches[1].streamUrl = 'https://www.youtube.com/watch?v=match-two';
  source.matches.reverse();
  const data = applyMatchStreams(tournament,source);
  assert.equal(data.matches[0].streamUrl,'https://www.youtube.com/watch?v=match-one');
  assert.equal(data.matches[1].streamUrl,'https://www.youtube.com/watch?v=match-two');
  assert.ok(data.matches.slice(2).every(match => match.streamUrl === ''));
  assert.equal(tournament.matches[0].streamUrl,undefined);
  assert.deepEqual(data.teams,tournament.teams);
  assert.deepEqual(data.matches.map(({streamUrl,...match}) => match),tournament.matches);
});

test('unknown or duplicate matches, invalid schedules and unsafe stream URLs are rejected', () => {
  for (const value of ['javascript:alert(1)','data:text/html,hello','/relative-url','https://user:password@example.com/','not a URL']) assert.equal(getStreamUrl(value),null);
  assert.equal(getStreamUrl('  https://youtu.be/abc  '),'https://youtu.be/abc');
  for (const change of [
    source => { source.matches[0].id = 'm999'; },
    source => { source.matches.push(source.matches[0]); },
    source => { source.matches[0].date = '2026-02-30'; },
    source => { source.matches[0].date = '2026-13-01'; },
    source => { source.matches[0].date = '14/10/2026'; },
    source => { source.matches[0].date = null; },
    source => { source.matches[0].time = '12:45'; },
    source => { source.matches[0].time = '16:45 WIB'; },
    source => { source.matches[0].time = null; },
    source => { source.matches[0].teamA = 'Wrong team'; },
    source => { [source.matches[0].teamA,source.matches[0].teamB] = [source.matches[0].teamB,source.matches[0].teamA]; },
    source => { source.matches[0].streamUrl = 'javascript:alert(1)'; },
    source => { source.matches[0].streamUrl = 123; }
  ]) {
    const source=structuredClone(config); change(source);
    assert.throws(()=>applyMatchStreams(tournament,source));
  }
});

test('match cards show a pending state without a link and safe watch buttons for scheduled and completed matches', () => {
  const match={...tournament.matches[0]};
  for (const value of [undefined,'','javascript:alert(1)']) {
    match.streamUrl=value;
    const card=renderMatchCard(tournament,match);
    assert.match(card,/data-stream-state="pending"/);
    assert.match(card,/Belum tersedia/);
    assert.doesNotMatch(card,/<a class="stream-button"/);
  }
  match.streamUrl='https://www.youtube.com/watch?v=123&feature=share';
  const card=renderMatchCard(tournament,match);
  assert.match(card,/href="https:\/\/www.youtube.com\/watch\?v=123&amp;feature=share"/);
  assert.match(card,/target="_blank" rel="noopener noreferrer"/);
  assert.match(card,/Tonton Live/);
  assert.match(card,/data-match-id="m1"/);
  match.score=[2,0];
  const completed=renderMatchCard(tournament,match);
  assert.match(completed,/Tonton Siaran/);
  assert.match(completed,/match-rewards/);
});

test('unavailable stream or schedule data keeps the baseline visible with an explicit warning', async t => {
  const loaded=await loadMatchStreams(tournament, async (path,options) => {
    assert.equal(path,MATCH_STREAMS_PATH);
    assert.equal(options.cache,'no-store');
    return {ok:true,json:async()=>config};
  });
  assert.ok(loaded.matches.every(match=>match.streamUrl === ''));
  t.mock.method(console,'warn',()=>{});
  for(const fetcher of [async()=>({ok:false}),async()=>{throw new Error('offline');}]) {
    const fallback=await loadMatchStreams(tournament,fetcher);
    assert.deepEqual(fallback.matches,tournament.matches);
    assert.match(fallback.scheduleNotice,/Jadwal cadangan/);
    assert.equal(tournament.scheduleNotice,undefined);
  }
});

test('legacy JSON keeps default times; external overrides follow match IDs and preserve teams and scores', async () => {
  const legacy=structuredClone(config);
  legacy.matches.forEach(entry=>{delete entry.time;});
  assert.ok(applyMatchStreams(tournament,legacy).matches.every(match=>match.time==='12:15'));
  const results=JSON.parse(await readFile(new URL('../assets/match-results.json',import.meta.url),'utf8'));
  results.matches[0].score=[2,1];
  const scored=applyMatchResults(tournament,results),before=structuredClone(scored);
  const updated=structuredClone(config);
  updated.matches[0].date='2026-10-09';
  updated.matches[0].time='16:45';
  updated.matches.reverse();
  const data=applyMatchStreams(scored,updated);
  assert.equal(data.matches[0].date,'2026-10-09');
  assert.equal(data.matches[0].time,'16:45');
  assert.equal(data.matches[1].time,'12:15');
  assert.deepEqual(data.matches[0].score,[2,1]);
  assert.deepEqual(data.teams,scored.teams);
  assert.deepEqual(scored,before);
  const partial=applyMatchStreams(scored,{matches:[updated.matches.find(match=>match.id==='m1')]});
  assert.equal(partial.matches[0].time,'16:45');
  assert.equal(partial.matches[1].date,scored.matches[1].date);
});

test('external times reach cards, match and weekly broadcasts, Calendar, and reward history', async () => {
  const updated=structuredClone(config);
  updated.matches[0].date='2026-10-09';
  updated.matches[0].time='16:45';
  const data=applyMatchStreams(tournament,updated),match=data.matches[0];
  const players=preparePlayers(JSON.parse(await readFile(new URL('../assets/player-msl.json',import.meta.url),'utf8')));
  data.lineupConfig=lockMatchLineup(data,emptyLineups(),match.id,
    data.teams.find(team=>team.id===match.a).playerIds.slice(0,5),
    data.teams.find(team=>team.id===match.b).playerIds.slice(0,5));
  assert.match(renderMatchCard(data,match),/16:45 WIB/);
  for(const broadcast of [matchBroadcast(data,match,'https://msl-sesi.netlify.app'),weekBroadcast(data,1,'https://msl-sesi.netlify.app')]) {
    assert.match(broadcast,/16:45 WIB/);
    assert.match(broadcast,/9 Oktober 2026/);
  }
  const invite=getCalendarInvite(data,match,players),url=new URL(invite.url);
  assert.equal(url.searchParams.get('dates'),'20261009T094500Z/20261009T103000Z');
  assert.match(url.searchParams.get('details'),/16:45 WIB/);
  assert.ok(invite.guests.includes(MATCH_INVITE_EMAIL));
  match.score=[2,1];
  const reward=getPlayerRewards(data,players,data.lineupConfig);
  const history=reward.rows.find(row=>row.id===data.lineupConfig.matches[0].playerIdsA[0]).history[0];
  assert.equal(history.time,'16:45');
  assert.equal(history.date,'2026-10-09');
  for (const page of ['app.js','schedule.js','player-reward.js']) {
    assert.match(await readFile(new URL(`../${page}`,import.meta.url),'utf8'),/loadMatchStreams\(await loadMatchResults/);
  }
});

test('borrowing availability follows the external date and time of other matches', () => {
  const updated=structuredClone(config);
  updated.matches[1].date=updated.matches[0].date;
  updated.matches[1].time='12:15';
  let data=applyMatchStreams(tournament,updated);
  assert.ok(!getLoanTeams(data,data.matches[0]).some(team=>team.name==='Kalingga'));
  updated.matches[1].time='16:45';
  data=applyMatchStreams(tournament,updated);
  assert.ok(getLoanTeams(data,data.matches[0]).some(team=>team.name==='Kalingga'));
});
