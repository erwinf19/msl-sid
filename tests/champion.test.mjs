import test from 'node:test';
import assert from 'node:assert/strict';
import { championRecord, SEASON_CHAMPION } from '../champion.js';

test('season champion points at an existing team id', () => {
  assert.equal(SEASON_CHAMPION.teamId, 'gajah-mada');
});

test('championRecord highlights an unbeaten run', () => {
  const record = championRecord({ wins: 7, losses: 0, points: 7, gameWins: 14, gameLosses: 2, net: 12 });
  assert.deepEqual(record.map(s => s.value), ['7–0', '7', '14–2', '+12']);
  assert.equal(record[0].label, 'Tak terkalahkan');
});

test('championRecord falls back to W–L label after a loss', () => {
  const record = championRecord({ wins: 6, losses: 1, points: 6, gameWins: 12, gameLosses: 5, net: 7 });
  assert.equal(record[0].label, 'Match W–L');
});
