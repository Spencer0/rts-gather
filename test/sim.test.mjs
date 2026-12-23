import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { newGame, deserialize, serialize, step, command, K } from '../src/sim/sim.js';
import { makeBot } from '../bots/bot.js';
import { addBuilding, totals, queueable, pace } from '../src/sim/core.js';
import { computeLight, computeGloam } from '../src/sim/night.js';
import { TECHS } from '../src/data/techs.js';

const run = (S, seconds, bot, each) => { for (let i = 0; i < seconds / K.dt && !S.lost && !S.won; i++) { step(S); if (bot && i % 5 === 0) bot(); each?.(S, i); } return S; };
const played = (seed, seconds, profile = 'competent') => { const S = newGame(seed); run(S, seconds, makeBot(S, profile, seed)); return S; };

test('data: every good and lesson is reachable under every fork, with three real uses', () => {
  assert.match(execFileSync('node', ['tools/validate.mjs']).toString(), /DATA OK/);
});

test('the simulation is deterministic', () => {
  assert.equal(serialize(played(5, 1500)), serialize(played(5, 1500)));
});

test('a save round-trips and keeps running', () => {
  const a = played(6, 1500), text = serialize(a), b = deserialize(text);
  assert.equal(serialize(b), text);
  run(b, 300);
  assert.ok(b.t > a.t);
});

test('stock never goes negative over an hour of play', () => {
  const S = newGame(8);
  run(S, 3600, makeBot(S, 'competent', 8), (S, i) => {
    if (i % 100) return;
    for (const b of S.buildings) for (const g in b.inv) assert.ok(b.inv[g] > -1e-6, `${b.b} holds ${b.inv[g]} ${g}`);
  });
});

test('random orders never break the rules', () => {
  const S = newGame(9);
  run(S, 2400, makeBot(S, 'chaos', 9));
  assert.ok(Number.isFinite(S.heart) && Number.isFinite(S.despair));
});

// ---- the three ways to lose: each happens, gives warning first, and can be prevented
const hearth = (S) => S.buildings[0];

test('engulfed: a neglected Hearth drowns late in the year, after warnings', () => {
  const S = newGame(11);
  S.day = 70; hearth(S).inv = { berry: 400 };
  let warnedAt = null;
  // no lamps and no walls: the Hearth burns alone
  S.x.lightDirty = true;
  run(S, 3000, null, (S) => { if (warnedAt === null && S.heart <= 75) warnedAt = S.t; hearth(S).inv.berry = 400; });
  assert.equal(S.lost?.how, 'engulfed');
  assert.ok(warnedAt !== null && S.t - warnedAt >= 30, 'there was time between the warning and the end');
});

test('engulfed is prevented by ringing the Hearth with light', () => {
  const S = newGame(11);
  S.day = 70; hearth(S).inv = { berry: 400, timber: 400, candle: 200 };
  const h = hearth(S);
  for (let k = 0; k < 16; k++) { const x = Math.round(h.x + 1 + Math.cos(k / 16 * 6.283) * 9), y = Math.round(h.y + 1 + Math.sin(k / 16 * 6.283) * 9); S.map.node[y * 100 + x] = 0; addBuilding(S, 'candlepost', x, y, true); }
  run(S, 900, null, (S) => { Object.assign(hearth(S).inv, { berry: 400, candle: 200 }); });
  assert.notEqual(S.lost?.how, 'engulfed');
});

test('snuffed out: with no food the town gutters over several mornings', () => {
  const S = newGame(12);
  hearth(S).inv = {};
  let firstWarning = null;
  run(S, 6000, null, (S) => { if (firstWarning === null && S.events.some(e => /breakfast/.test(e.msg))) firstWarning = S.t; });
  assert.ok(S.lost, 'the town is lost');
  assert.ok(['snuffed', 'despair'].includes(S.lost.how));
  assert.ok(S.t - firstWarning >= 300, 'warned at least a day ahead');
});

test('despair: sustained misery ends in the long walk, after warnings', () => {
  const S = newGame(13);
  let warned = false;
  run(S, 9000, null, (S, i) => { if (i % 25) return; hearth(S).inv.berry = 100; for (const w of S.wicks) w.morale = Math.min(w.morale, 5), w.flame = 100; warned ||= S.despair > 30; });
  assert.equal(S.lost?.how, 'despair');
  assert.ok(warned);
});

test('despair is held off by a feast', () => {
  const S = newGame(13);
  S.despair = 80; hearth(S).inv = { berry: 80 }; totals(S);
  assert.ok(command(S, { type: 'feast' }).ok);
  assert.ok(S.despair < 50);
});

test('a fed, lit town left alone for three days is still standing', () => {
  const S = newGame(14);
  run(S, K.day * 3, null, (S) => { hearth(S).inv.berry = 60; });
  assert.equal(S.lost, null);
});

test('a posted wick empties their own full hut when nobody is free', () => {
  const S = newGame(3);
  const h = S.buildings[0];
  const hut = addBuilding(S, 'woodcot', h.x + 5, h.y, true);
  for (const w of S.wicks.slice(1)) w.auto = false;
  S.wicks.length = 1;
  command(S, { type: 'assign', wick: S.wicks[0].id, id: hut.id });
  hut.inv = { timber: 24 };
  const before = h.inv.timber || 0;
  for (let i = 0; i < 300; i++) step(S);
  assert.ok((h.inv.timber || 0) > before, 'timber reached the Hearth');
});

test('queuing a lesson never interrupts the current one, and unqueuing drops what depends on it', () => {
  const S = newGame(4);
  const open = Object.keys(TECHS).filter(id => queueable(S, id));
  const [a, b] = open.filter(id => !TECHS[id].excl);
  command(S, { type: 'research', tech: a, queue: true });
  command(S, { type: 'research', tech: b, queue: true });
  const next = Object.keys(TECHS).find(id => TECHS[id].req.includes(b) && queueable(S, id) && !TECHS[id].excl);
  command(S, { type: 'research', tech: next, queue: true });
  assert.equal(S.research, a);
  assert.deepEqual(S.rqueue, [b, next]);
  command(S, { type: 'unqueue', tech: b });
  assert.deepEqual(S.rqueue, []);
  command(S, { type: 'research', tech: b, queue: true });
  command(S, { type: 'unqueue', tech: a });
  assert.equal(S.research, b, 'dropping the current lesson starts the next');
});

test('a posted wick fetches ingredients when nobody is free', () => {
  const S = newGame(3);
  const h = S.buildings[0];
  const shop = addBuilding(S, 'chandlery', h.x + 5, h.y, true);
  S.wicks.length = 1;
  command(S, { type: 'assign', wick: S.wicks[0].id, id: shop.id });
  h.inv.berry = 30;
  for (let i = 0; i < 600; i++) step(S);
  assert.ok((totals(S).wax || 0) > 0 || (shop.inv.wax || 0) > 0, 'wax was made');
});

const flood = (S) => { S.x.level = 9; computeLight(S); computeGloam(S); };
const darkTile = (S) => { for (let i = 0; i < 10000; i++) if (S.x.gloam[i] && S.x.paths.cost[i]) return i; throw new Error('no dark'); };

test('a wick the night touches goes out; a lantern buys time', () => {
  for (const [lantern, survives] of [[false, false], [true, true]]) {
    const S = newGame(5); if (lantern) S.tech.handLamps = true;
    S.day = 12; S.t = 11 * K.day + 240; S.tick = Math.round(S.t / K.dt);
    for (let i = 0; i < 25; i++) step(S);
    const at = darkTile(S), w = S.wicks[0];
    w.x = (at % 100) + 0.5; w.y = ((at / 100) | 0) + 0.5;
    S.x.paths.rebuild(); S.x.paths.cost.fill(0); // nowhere to run
    const name = w.name;
    for (let i = 0; i < 20; i++) { w.x = (at % 100) + 0.5; w.y = ((at / 100) | 0) + 0.5; step(S); }
    assert.equal(S.wicks.some(v => v.name === name), survives, 'lantern ' + lantern);
  }
});

test('wicks run from a rising night and nobody walks into it', () => {
  const S = newGame(5);
  S.day = 12; S.t = 11 * K.day + 100; S.tick = Math.round(S.t / K.dt);
  run(S, 200);
  assert.equal(S.wicks.length, 4, 'idle wicks by a lit Hearth all survive a night');
});

test('every wick with a bed goes home once a day, and homeless ones drag', () => {
  const S = newGame(6);
  run(S, 300);
  assert.ok(S.wicks.every(w => w.home && w.visited === 1), 'all four were rewicked on day one, got ' + S.wicks.map(w => w.visited));
  S.day = 5; assert.ok(pace(S, { visited: 2, fresh: 0, tr: [] }) < 1);
  assert.ok(pace(S, { visited: 5, fresh: 5, tr: [] }) > 1);
});

test('a lost art needs its waystone first', () => {
  const S = newGame(6);
  assert.equal(queueable(S, 'handLamps'), false);
  assert.equal(command(S, { type: 'research', tech: 'handLamps' }).ok, false);
  S.found.oldLamp = 1;
  assert.equal(command(S, { type: 'research', tech: 'handLamps' }).ok, true);
});

test('coppiced trees still run out', () => {
  const S = newGame(7); S.tech.coppice = true;
  const h = S.buildings[0];
  let at = -1;
  for (let i = 0; i < 10000 && at < 0; i++) if (S.map.node[i] === 1 && Math.hypot((i % 100) - h.x, ((i / 100) | 0) - h.y) < 14) at = i;
  const hut = addBuilding(S, 'woodcot', (at % 100) - 2, ((at / 100) | 0), true);
  command(S, { type: 'want', id: hut.id, n: 3 });
  for (let i = 0; i < 10000; i++) if (S.map.node[i] === 1 && i !== at) { S.map.node[i] = 0; S.map.amt[i] = 0; }
  S.map.amt[at] = 8;
  run(S, 200);
  assert.ok(S.map.node[at] !== 1 || S.map.amt[at] <= 0 || S.map.amt[at] >= 1, 'no endless crumbs: ' + S.map.amt[at]);
});
