const test = require('node:test');
const assert = require('node:assert');
const { shape } = require('../server');

test('groups TV rows by event, dedupes channels, joins competition details', () => {
  const rows = [
    { idEvent: '1', strSport: 'Soccer', strEvent: 'A vs B', strChannel: 'Sky Sports Main Event', strCountry: 'United Kingdom', strTimeStamp: '2026-12-06 15:00:00' },
    { idEvent: '1', strSport: 'Soccer', strEvent: 'A vs B', strChannel: 'Sky Sports Main Event', strCountry: 'United Kingdom', strTimeStamp: '2026-12-06 15:00:00' },
    { idEvent: '1', strSport: 'Soccer', strEvent: 'A vs B', strChannel: 'ESPN US', strCountry: 'United States', strTimeStamp: '2026-12-06 15:00:00' },
    { idEvent: '2', strSport: 'Rugby', strEvent: 'C vs D', strChannel: 'TNT Sports 1', strCountry: 'United Kingdom', strTimeStamp: '2026-12-06 12:00:00' },
  ];
  const details = new Map([['1', { strLeague: 'English Premier League', strHomeTeam: 'A', strAwayTeam: 'B', strTimestamp: '2026-12-06T15:00:00+00:00' }]]);
  const out = shape(rows, details);
  assert.deepStrictEqual(out.map(e => e.id), ['2', '1']);
  assert.strictEqual(out[1].league, 'English Premier League');
  assert.strictEqual(out[1].ts, '2026-12-06T15:00:00Z');
  assert.strictEqual(out[0].ts, '2026-12-06T12:00:00Z');
  assert.strictEqual(out[1].chans.length, 2);
});
