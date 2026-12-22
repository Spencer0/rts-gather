// The balance suite: every player profile across many seeds, in parallel.
//   node bots/run.mjs [--seeds 8] [--hours 9] [--profiles competent,turtle] [--out bots/report.json]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { PROFILES, makeBot } from './bot.js';
import { newGame, step, K } from '../src/sim/sim.js';
import { BUILDINGS } from '../src/data/buildings.js';
import { TECH_IDS } from '../src/data/techs.js';

export function run(profile, seed, maxHours) {
  const S = newGame(seed);
  const bot = makeBot(S, profile, seed * 31 + 5);
  const max = (maxHours * 3600) / K.dt;
  const m = { profile, seed, maxGap: 0, maxGapAt: 0, serious: false, minHeart: 100, maxDespair: 0, peakPop: 0, idleGap: 0, bottleneck: 0, bottleneckGood: '', negative: 0, crash: null };
  const used = new Set();
  let lastSig = -1, lastAt = 0, lastChoice = '', choiceAt = 0, starve = '', starveAt = 0, deaths10 = [];
  try {
    for (let i = 0; i < max && !S.lost && !S.won; i++) {
      step(S);
      if (i % 5 === 0) bot();
      if (i % 25 !== 0) continue;
      for (const b of S.buildings) used.add(b.b);
      // something new: a lesson, a discovery, a new kind of building, a crisis, a first good
      const sig = Object.keys(S.tech).length + Object.keys(S.found).length + S.stats.crises + used.size + Object.keys(S.stats.produced).length + S.dawn.stage + (S.flags.evn || 0);
      if (sig !== lastSig) { if (S.t - lastAt > m.maxGap) m.maxGap = S.t - lastAt, m.maxGapAt = lastAt; lastAt = S.t; lastSig = sig; }
      // a meaningful decision is open while anything is affordable to build or a question can be picked
      const choice = Object.values(BUILDINGS).some(b => (!b.tech || S.tech[b.tech]) && Object.entries(b.cost).every(([g, n]) => (S.x.total[g] || 0) >= n)) ? 'open' : 'none';
      if (choice === 'open') choiceAt = S.t; else m.idleGap = Math.max(m.idleGap, S.t - choiceAt);
      lastChoice = choice;
      // the binding constraint: the good most workshops are waiting for
      const lack = {};
      for (const b of S.buildings) if (b.workers && b.status.startsWith('Starved') && b.lack) lack[b.lack] = (lack[b.lack] || 0) + 1;
      const top = Object.keys(lack).sort((a, b) => lack[b] - lack[a])[0] || '';
      if (top !== starve) starve = top, starveAt = S.t;
      else if (top && S.t - starveAt > m.bottleneck) m.bottleneck = S.t - starveAt, m.bottleneckGood = top;
      for (const g in S.x.total) if (S.x.total[g] < -1e-3) m.negative++;
      m.minHeart = Math.min(m.minHeart, S.heart); m.maxDespair = Math.max(m.maxDespair, S.despair);
      const pop = S.wicks.length; m.peakPop = Math.max(m.peakPop, pop);
      deaths10.push(S.stats.deaths); if (deaths10.length > 120) deaths10.shift();
      if (S.heart < 70 || S.despair > 40 || S.stats.deaths - deaths10[0] >= 3 || S.flare > 0) m.serious = true;
    }
  } catch (e) { m.crash = String(e.stack || e); }
  Object.assign(m, { won: !!S.won, ending: S.won?.ending || null, lost: S.lost?.how || null, hours: +(S.t / 3600).toFixed(2), day: S.day, techs: Object.keys(S.tech).length, found: Object.keys(S.found).length, deaths: S.stats.deaths, crises: S.stats.crises, stage: S.dawn.stage, research: S.research, used: [...used], tech: Object.keys(S.tech) });
  return m;
}

if (!isMainThread) {
  for (const [p, s] of workerData.jobs) parentPort.postMessage(run(p, s, workerData.hours));
} else if (process.argv[1].endsWith('run.mjs')) {
  const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
  const seeds = Number(arg('seeds', 8)), hours = Number(arg('hours', 9)), out = arg('out', 'bots/report.json');
  const profiles = arg('profiles', Object.keys(PROFILES).join(',')).split(',');
  const jobs = [];
  for (let s = 1; s <= seeds; s++) for (const p of profiles) jobs.push([p, s * 101 + 3]);
  const n = Math.min(cpus().length, jobs.length), results = [];
  await Promise.all(Array.from({ length: n }, (_, w) => new Promise((res, rej) => {
    const wk = new Worker(new URL(import.meta.url), { workerData: { jobs: jobs.filter((_, i) => i % n === w), hours } });
    wk.on('message', (m) => { results.push(m); console.log(`${m.profile.padEnd(10)} seed ${String(m.seed).padStart(4)} ${m.won ? 'WON ' + m.ending : m.lost ? 'LOST ' + m.lost : 'open'} ${m.hours}h day ${m.day} techs ${m.techs} found ${m.found} deaths ${m.deaths} stage ${m.stage} gap ${Math.round(m.maxGap)}s bottleneck ${Math.round(m.bottleneck)}s ${m.bottleneckGood}${m.crash ? ' CRASH ' + m.crash : ''}`); });
    wk.on('error', rej); wk.on('exit', res);
  })));
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
  console.log('\nprofile    runs  win%  lost  median-h(wins)  serious%  gap-med  gap-max  bottleneck-max  deaths-med');
  const summary = {};
  for (const p of profiles) {
    const r = results.filter(x => x.profile === p), w = r.filter(x => x.won);
    const row = summary[p] = { runs: r.length, win: Math.round((w.length / r.length) * 100), lost: r.filter(x => x.lost).length, hours: med(w.map(x => x.hours)), serious: Math.round((w.filter(x => x.serious).length / (w.length || 1)) * 100), gapMed: Math.round(med(r.map(x => x.maxGap))), gapMax: Math.round(Math.max(...r.map(x => x.maxGap))), bottleneck: Math.round(Math.max(...r.map(x => x.bottleneck))), deaths: med(r.map(x => x.deaths)) };
    console.log(p.padEnd(10), [row.runs, row.win, row.lost, row.hours, row.serious, row.gapMed, row.gapMax, row.bottleneck, row.deaths].map(v => String(v).padStart(7)).join(' '));
  }
  const winners = results.filter(x => x.won);
  const never = (list, key) => list.filter(id => !winners.some(r => r[key].includes(id)));
  const always = (list, key) => list.filter(id => winners.length && winners.every(r => r[key].includes(id)));
  const coverage = { buildingsNever: never(Object.keys(BUILDINGS), 'used'), techNever: never(TECH_IDS, 'tech'), buildingsAlways: always(Object.keys(BUILDINGS), 'used'), techAlways: always(TECH_IDS, 'tech') };
  console.log('\nnever used in a winning run — buildings:', coverage.buildingsNever.join(' ') || 'none', '| techs:', coverage.techNever.join(' ') || 'none');
  console.log('in every winning run — buildings:', coverage.buildingsAlways.length, '| techs:', coverage.techAlways.length);
  console.log('crashes', results.filter(x => x.crash).length, '· negative-stock samples', results.reduce((a, x) => a + x.negative, 0));
  writeFileSync(out, JSON.stringify({ date: new Date().toISOString(), seeds, hours, summary, coverage, runs: results.map(({ used, tech, ...x }) => x) }, null, 1));
}
