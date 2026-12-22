import { play } from './bot.js';
const [profile = 'competent', seed = 3, hours = 7] = process.argv.slice(2);
const t0 = Date.now();
const { S, metrics } = play(profile, +seed, +hours, (S) => {
  if (S.day % 4 !== 2) return;
  const t = S.x.total;
  console.log(`d${S.day} pop ${S.wicks.length}/${S.buildings.reduce((a, b) => a + (b.done && b.def.housing || 0), 0)} tech ${Object.keys(S.tech).length} bld ${S.buildings.length} res ${S.research} [${Object.keys(S.rstore[S.research] || {}).join()}] mood ${S.mood | 0} desp ${S.despair | 0} heart ${S.heart | 0} deaths ${S.stats.deaths} | tim ${t.timber | 0} plk ${t.plank | 0} stn ${t.stone | 0} brk ${t.brick | 0} rope ${t.rope | 0} wax ${t.wax | 0} mash ${t.mash | 0} berry ${t.berry | 0} cndl ${t.candle | 0} stage ${S.dawn.stage}`);
});
console.log(S.won || S.lost, 'hours', (S.t / 3600).toFixed(2), 'wall', ((Date.now() - t0) / 1000).toFixed(1) + 's', 'found', Object.keys(S.found).length, 'maxGap', metrics.maxGap | 0);
