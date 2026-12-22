// The storyteller: build-up, peak, recovery. It telegraphs everything days ahead and never punishes a town that is already down.
import { GOODS } from '../data/goods.js';
import { K } from './tuning.js';
import { rand, randInt, pick } from './rng.js';
import { season, pop, take, totals, log, turning, count, center, has } from './core.js';
import { removeWick } from './night.js';

export const CRISES = {
  gale: { name: 'Gale', icon: 'gale', from: 4, when: 'dusk', warn: 'The vanes are twitching. A gale is coming: open flames will go out.', counter: 'Windbreaks, storm lanterns, glow lamps.' },
  deeptide: { name: 'Deep Tide', icon: 'tide', from: 7, when: 'dawn', warn: 'The wells are gurgling. A deep tide is coming: the night will climb higher.', counter: 'More light, higher walls, high ground.' },
  blight: { name: 'Mothblight', icon: 'moth', from: 9, when: 'dawn', warn: 'Grey moths on the windowsills. They will come for the stores.', counter: 'Moth lures and soap.' },
  cold: { name: 'Cold Snap', icon: 'cold', from: 8, when: 'dawn', warn: 'Breath is fogging. A cold snap is coming: fuel and food will matter.', counter: 'Fuel stock, chimneys, preserves.' },
  pox: { name: 'Wick-pox', icon: 'pox', from: 13, when: 'dawn', warn: 'Someone is coughing sparks. The pox is in the valley.', counter: 'Soap in store, or an infirmary with tincture.' },
};

function plan(S, after) {
  const se = season(S);
  const kinds = Object.keys(CRISES).filter(k => S.day + 2 >= CRISES[k].from && (k !== 'cold' || se >= 1) && k !== after);
  if (!kinds.length) return null;
  const w = kinds.map(k => 1 / (1 + (S.dir.seen[k] || 0) * 0.7) * (k === 'cold' && se === 3 ? 1.6 : 1));
  let r = rand(S) * w.reduce((a, b) => a + b, 0), kind = kinds[0];
  for (let i = 0; i < kinds.length; i++) if ((r -= w[i]) <= 0) { kind = kinds[i]; break; }
  // threat budget: grows with time, eases off a struggling town
  let sev = Math.min(1.35, 0.55 + S.day / 75) * S.opts.pressure;
  if (S.despair > 30 || pop(S) < 4 + S.day / 8 || S.day - (S.flags.lastDeath || -9) < 3) sev *= 0.65;
  return { kind, sev: Math.round(sev * 100) / 100, gap: S.opts.mutators.includes('restless') ? 1 + randInt(S, 2) : 2 + randInt(S, 2) };
}

export function directorDawn(S) {
  const D = S.dir;
  if (D.active && (D.active.until ?? D.active.day) < S.day) D.active = null;
  if (D.offer && D.offer.day < S.day) D.offer = null;
  if (S.day < 3) return;
  while (D.queue.length < 2) {
    const last = D.queue[D.queue.length - 1];
    const p = plan(S, last?.kind || D.active?.kind);
    if (!p) break;
    const base = last ? last.day : Math.max(S.day, D.quietUntil);
    D.queue.push({ kind: p.kind, sev: p.sev, day: base + p.gap + (S.dawn.stage || Object.keys(S.dawn.have).length ? -1 : 0) });
  }
  const n = D.queue[0];
  if (n && n.day - S.day <= 2 && !n.warned) { n.warned = true; log(S, 'forecast', CRISES[n.kind].warn, 2); }
  // a visitor now and then: greed with a price
  if (!D.offer && S.day >= 6 && rand(S) < 0.16) {
    totals(S);
    const t = S.x.total;
    const surplus = Object.keys(t).filter(g => t[g] >= 25 && g !== 'water').sort((a, b) => t[b] - t[a]);
    const wants = ['plank', 'candle', 'rope', 'brick', 'preserve', 'honey', 'paper', 'glass', 'copper', 'gear', 'sunshard', 'silk', 'soap', 'mead', 'nectar', 'lens', 'jelly'].filter(g => S.stats.produced[g] !== undefined || g === 'candle' || g === 'plank');
    if (surplus.length) {
      const give = pick(S, surplus.slice(0, 4)), get = pick(S, wants.filter(g => g !== give));
      const rare = (g) => GOODS[g].raw ? 1 : ['plank', 'mash', 'ash'].includes(g) ? 1.5 : ['gear', 'lens', 'sunshard', 'silk'].includes(g) ? 7 : 3;
      const n2 = Math.max(2, Math.round(24 / rare(give)) );
      D.offer = { day: S.day, give: { [give]: n2 }, get: { [get]: Math.max(1, Math.round((n2 * rare(give) * 1.15) / rare(get))) } };
      log(S, 'visitor', 'A pedlar with a shuttered lamp has stopped by, offering a trade.', 1);
    }
  }
}

export function strike(S, c) {
  const sev = c.sev;
  S.dir.seen[c.kind] = (S.dir.seen[c.kind] || 0) + 1;
  S.stats.crises++;
  S.dir.quietUntil = S.day + 1;
  totals(S);
  const people = S.wicks.filter(w => !w.auto);
  if (c.kind === 'gale') {
    S.wind = 1;
    let out = 0;
    const breaks = S.buildings.filter(b => b.b === 'windbreak' && b.done);
    const sheltered = (b) => breaks.some(o => Math.hypot(o.x - b.x, o.y - b.y) <= o.def.windbreak);
    for (const b of S.buildings) {
      if (!b.done || sheltered(b)) continue;
      if (b.def.light?.fuel && !b.def.light.glow && !S.tech.stormLanterns && rand(S) < 0.45 * sev) { b.fueled = false; out++; }
      else if (b.def.kind !== 'infra' && !b.def.light?.fuel && b.b !== 'hearth' && !b.def.capstone && b.def.kind !== 'store' && rand(S) < 0.09 * sev) b.damage = 0.6;
    }
    S.x.lightDirty = true;
    log(S, 'crisis', out ? 'The gale! ' + out + ' flames are out.' : 'The gale howls, and your flames hold.', out ? 3 : 1);
    if (out > 2) turning(S, 'A gale put out ' + out + ' lamps.');
  } else if (c.kind === 'blight') {
    let lostAll = 0;
    const lures = S.buildings.filter(b => b.b === 'mothlure' && b.done);
    for (const b of S.buildings) {
      if (b.def.kind !== 'store' || !b.done) continue;
      if (lures.some(o => Math.hypot(o.x - b.x, o.y - b.y) <= o.def.lure)) continue;
      let f = 0.45 * sev;
      if ((S.x.total.soap || 0) >= 1) { take(S, 'soap', 1); f *= 0.35; }
      for (const g of ['berry', 'mash', 'cake', 'preserve', 'candle', 'wax', 'cloth', 'silk', 'paper', 'honey', 'sail', 'glowcap']) {
        if (!b.inv[g]) continue;
        const lost = Math.min(b.inv[g], b.inv[g] * f);
        b.inv[g] -= lost; lostAll += lost;
      }
    }
    log(S, 'crisis', lostAll > 1 ? 'Mothblight ate ' + Math.round(lostAll) + ' goods from the stores.' : 'The moths found nothing worth eating.', lostAll > 1 ? 3 : 1);
    if (lostAll > 40) turning(S, 'Moths ate ' + Math.round(lostAll) + ' goods.');
  } else if (c.kind === 'pox') {
    const soapNeed = Math.ceil(people.length / 4);
    let f = 0.45 * sev;
    if ((S.x.total.soap || 0) >= soapNeed) { take(S, 'soap', soapNeed); f = 0.06; }
    let n = 0;
    for (const w of people) if (rand(S) < f) { w.sick = 90; n++; }
    log(S, 'crisis', n ? 'Wick-pox: ' + n + ' are guttering with fever.' : 'Scrubbed hands. The pox passed by.', n ? 3 : 1);
  } else if (c.kind === 'cold') {
    S.dir.active.until = S.day + 1;
    log(S, 'crisis', 'The cold snap is here. Homes burn fuel fast.', 3);
  } else if (c.kind === 'deeptide') {
    log(S, 'crisis', 'Tonight the night comes deep.', 3);
  }
}

export function directorTick(S, dt, phase) {
  const D = S.dir;
  const n = D.queue[0];
  if (!n || n.day > S.day) return;
  const c = CRISES[n.kind];
  if (n.day < S.day || (c.when === 'dawn' ? phase >= 8 : phase >= K.duskStart + 10)) {
    D.queue.shift();
    n.day = S.day;
    D.active = n;
    strike(S, n);
  }
}
