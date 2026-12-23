// Why is timber short? Samples the woodcutters, the trees and the free hands through one bot game.
import { play } from '../bots/bot.js';
const [profile = 'competent', seed = '104', hours = '5'] = process.argv.slice(2);
let last = 0, prev = 0;
play(profile, +seed, +hours, (S) => {
  if (S.t - last < 1500) return; last = S.t;
  const huts = S.buildings.filter(b => b.b === 'woodcot');
  const st = {}; for (const h of huts) { const k = h.status + (h.workers ? '' : ' [empty]'); st[k] = (st[k] || 0) + 1; }
  let trees = 0, wood = 0; for (let i = 0; i < 10000; i++) if (S.map.node[i] === 1) { trees++; wood += S.map.amt[i]; }
  const made = S.stats.produced.timber || 0;
  console.log(`d${S.day} timber ${S.x.total.timber | 0} made/25min ${(made - prev) | 0} trees ${trees} wood ${wood | 0} huts ${huts.length} ${JSON.stringify(st)} pop ${S.wicks.length} free ${S.wicks.filter(w => !w.job).length} ragged ${S.wicks.filter(w => !w.auto && S.day - w.visited > 1).length} fleeing ${S.wicks.filter(w => w.task?.k === 'flee').length}`);
  prev = made;
});
