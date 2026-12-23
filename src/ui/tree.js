// The Study: one tab per branch, read left to right, plus a tab for the queue. Mixed into UI.
import { GOODS } from '../data/goods.js';
import { TECHS, TECH_IDS, BRANCHES, EXCL_NAMES } from '../data/techs.js';
import { BUILDINGS } from '../data/buildings.js';
import { BIOMES } from '../sim/map.js';
import { K } from '../sim/tuning.js';
import { techAvailable, queueable, DISC } from '../sim/core.js';
import { goodIcon } from './icons.js';
import { el } from './dom.js';

const NW = 196, NH = 74, GAP = 14, GUT = 76, DUMMY = 10, PAD = 24;
const icon = (g) => el('img', { src: goodIcon(g), alt: GOODS[g].name, class: 'ico' });
const where = (t) => 'a waystone in the ' + DISC[t.relic].biome;

// Columns by depth; long links get stand-in slots so no line ever runs behind a box.
export function layout(branch, maxRows) {
  const ids = TECH_IDS.filter(i => TECHS[i].branch === branch);
  const mine = new Set(ids), col = {};
  const kids = (id) => ids.filter(o => TECHS[o].req.includes(id));
  const depth = (id) => col[id] ?? (col[id] = Math.max(TECHS[id].tier - 1, ...TECHS[id].req.filter(r => mine.has(r)).map(r => depth(r) + 1), 0));
  ids.forEach(depth);
  const desc = (id) => kids(id).reduce((a, k) => a + 1 + desc(k), 0);
  const push = (id, to) => { if (col[id] >= to) return; col[id] = to; kids(id).forEach(k => push(k, to + 1)); };
  for (let c = 0; c <= Math.max(...Object.values(col)); c++) {
    const here = ids.filter(i => col[i] === c).sort((a, b) => desc(a) - desc(b) || TECHS[b].tier - TECHS[a].tier);
    while (here.length > maxRows) push(here.shift(), c + 1);
  }
  const used = [...new Set(Object.values(col))].sort((a, b) => a - b);
  for (const id of ids) col[id] = used.indexOf(col[id]);
  const cols = used.map(() => []);
  for (const id of ids) cols[col[id]].push({ id, h: NH, in: [], out: [] });
  const item = new Map(cols.flat().map(n => [n.id, n])), edges = [];
  for (const id of ids) for (const r of TECHS[id].req) {
    if (!mine.has(r)) continue;
    let prev = item.get(r);
    const chain = [prev];
    for (let c = col[r] + 1; c < col[id]; c++) { const d = { id: null, h: DUMMY, in: [], out: [] }; cols[c].push(d); prev.out.push(d); d.in.push(prev); prev = d; chain.push(d); }
    const last = item.get(id); prev.out.push(last); last.in.push(prev); chain.push(last);
    edges.push({ from: r, to: id, chain });
  }
  // fewer crossings: order each column by where its neighbours sit
  const at = () => cols.forEach(c => c.forEach((n, i) => (n.i = i, n.n = c.length)));
  at();
  for (let pass = 0; pass < 8; pass++) {
    const fwd = pass % 2 === 0;
    for (const c of fwd ? cols : [...cols].reverse()) {
      const key = (n) => { const l = fwd ? n.in : n.out; return l.length ? l.reduce((a, o) => a + o.i / o.n, 0) / l.length : n.i / n.n; };
      c.sort((a, b) => key(a) - key(b)); at();
    }
  }
  const stack = (c) => c.reduce((a, n) => a + n.h + GAP, -GAP);
  const height = Math.max(...cols.map(stack));
  for (const c of cols) { let y = 0; for (const n of c) n.y = y, y += n.h + GAP; }
  // pull linked boxes level with each other without reordering them
  for (let pass = 0; pass < 6; pass++) {
    for (const c of pass % 2 ? [...cols].reverse() : cols) {
      for (const n of c) { const l = pass % 2 ? n.out : n.in; if (l.length) n.y = l.reduce((a, o) => a + o.y + o.h / 2, 0) / l.length - n.h / 2; }
      let floor = 0;
      for (const n of c) n.y = Math.max(n.y, floor), floor = n.y + n.h + GAP;
      let ceil = height;
      for (let k = c.length - 1; k >= 0; k--) c[k].y = Math.min(c[k].y, ceil - c[k].h), ceil = c[k].y - GAP;
    }
  }
  cols.forEach((c, i) => c.forEach(n => n.x = PAD + i * (NW + GUT)));
  return { cols, edges, width: PAD * 2 + cols.length * (NW + GUT) - GUT, height };
}

export const TreeUI = {
  openTech(tab) {
    this.closeTech(); this.doneHint('study');
    this.techOpen = true;
    const S = this.S;
    this.techTab = tab || (S.research ? TECHS[S.research].branch : this.techTab || 'hearth');
    this.techHead = el('span');
    this.techTabs = el('nav');
    this.techBody = el('div', { class: 'body' });
    this.techSide = el('div', { id: 'techinfo', class: 'card' });
    this.tech = el('div', { id: 'tech' }, el('header', {}, el('h2', {}, 'The Study'), this.techTabs, this.techHead, el('button', { onclick: () => this.closeTech() }, 'Close (T)')), el('div', { class: 'main' }, this.techSide, this.techBody));
    this.root.append(this.tech);
    for (const key of [...Object.keys(BRANCHES), 'queue']) this.techTabs.append(el('button', { 'data-tab': key, onclick: () => this.showTab(key) }));
    this.techSel = S.research || TECH_IDS.find(i => TECHS[i].branch === this.techTab && techAvailable(S, i)) || TECH_IDS.find(i => TECHS[i].branch === this.techTab);
    this.showTab(this.techTab);
    this.app.audio.play('note');
  },
  showTab(key) {
    this.techTab = key;
    this.techBody.textContent = ''; this.nodes = {}; this.queueSig = null;
    this.tech.style.setProperty('--branch', BRANCHES[key]?.color || '#ffd77a');
    if (key !== 'queue') {
      this.buildBranch(key);
      if (TECHS[this.techSel]?.branch !== key) this.techSel = TECH_IDS.find(i => TECHS[i].branch === key && techAvailable(this.S, i)) || TECH_IDS.find(i => TECHS[i].branch === key);
    } else this.techSel = this.S.research || this.techSel;
    this.refreshTech();
    this.nodes[this.techSel]?.scrollIntoView({ inline: 'center', block: 'nearest' });
  },
  buildBranch(branch) {
    const room = this.techBody.clientHeight - PAD * 2 - 34;
    const L = layout(branch, Math.max(3, Math.floor((room + GAP) / (NH + GAP))));
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', L.width); svg.setAttribute('height', L.height);
    // each source gets its own vertical lane in the gutter, so two links are never drawn on top of each other
    const lanes = new Map();
    for (const c of L.cols) c.filter(n => n.out.length).forEach((n, i, all) => lanes.set(n, 14 + (i + 0.5) * ((GUT - 28) / all.length)));
    this.links = L.edges.map(e => {
      let d = `M${e.chain[0].x + NW},${e.chain[0].y + e.chain[0].h / 2}`;
      for (let i = 1; i < e.chain.length; i++) {
        const a = e.chain[i - 1], b = e.chain[i];
        d += ` H${a.x + NW + lanes.get(a)} V${b.y + b.h / 2} H${b.x}`;
        if (!b.id) d += ` H${b.x + NW}`;
      }
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d); svg.append(p);
      return { ...e, p };
    });
    const canvas = el('div', { class: 'canvas', style: `width:${L.width}px;height:${L.height}px` });
    canvas.append(svg);
    for (const n of L.cols.flat()) {
      if (!n.id) continue;
      const b = el('button', { class: 'node', 'data-id': n.id, style: `left:${n.x}px;top:${n.y}px;width:${NW}px;height:${NH}px`, onclick: () => this.pickTech(n.id), onpointerenter: () => this.techInfo(n.id), onfocus: () => this.techInfo(n.id) });
      this.nodes[n.id] = b; canvas.append(b);
    }
    // never scroll up and down: shrink to fit if the window is short
    const zoom = Math.min(1, room / L.height);
    canvas.style.zoom = zoom;
    const scroll = el('div', { class: 'scroll' }, canvas);
    scroll.addEventListener('wheel', (e) => { e.preventDefault(); scroll.scrollLeft += e.deltaY + e.deltaX; }, { passive: false });
    let drag = null;
    scroll.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; drag = e.clientX + scroll.scrollLeft; scroll.setPointerCapture(e.pointerId); });
    scroll.addEventListener('pointermove', (e) => { if (drag !== null) scroll.scrollLeft = drag - e.clientX; });
    scroll.addEventListener('pointerup', () => (drag = null));
    this.techBody.append(el('p', { class: 'blurb serif' }, BRANCHES[branch].name + ' — ' + BRANCHES[branch].blurb), scroll);
  },
  // names are known one step ahead; beyond that there are only shapes and rumours
  known(id) { const t = TECHS[id], S = this.S; return S.tech[id] || t.relic || t.capstone || id === 'dawnwell' || t.req.every(r => S.tech[r] || TECHS[r].req.every(q => S.tech[q])); },
  stateOf(id) {
    const S = this.S, t = TECHS[id];
    if (S.tech[id]) return 'done';
    if (t.excl && S.excl[t.excl]) return 'excl';
    if (S.research === id) return 'cur';
    if (t.relic && !S.found[t.relic]) return 'lost';
    if (techAvailable(S, id)) return 'avail';
    return this.known(id) ? 'locked' : 'unknown';
  },
  place(id) { return this.S.research === id ? 1 : this.S.rqueue.includes(id) ? this.S.rqueue.indexOf(id) + 2 : 0; },
  refreshNode(id) {
    const S = this.S, t = TECHS[id], n = this.nodes[id], state = this.stateOf(id), place = this.place(id);
    const short = (g) => (S.x.total[g] || 0) + (S.rstore[id]?.[g] || 0) < t.cost[g];
    const sig = [state, place, state === 'cur' ? Math.round((S.rprog[id] || 0) * 100) : 0, Object.keys(t.cost).filter(short), t.req.filter(r => S.tech[r]).length, id === this.techSel].join();
    if (n.dataset.sig === sig) return;
    n.dataset.sig = sig;
    n.className = 'node ' + state + (t.capstone ? ' capstone' : '') + (t.relic ? ' relic' : '') + (place > 1 ? ' queued' : '') + (id === this.techSel ? ' sel' : '');
    n.textContent = '';
    if (state === 'unknown') { n.append(el('b', {}, '? ? ?')); return; }
    n.append(el('b', {}, (t.relic ? '✦ ' : t.excl ? '⑂ ' : t.capstone ? '★ ' : '') + t.name));
    if (state === 'lost') n.append(el('small', {}, 'Find ' + where(t)));
    else if (state === 'done') n.append(el('small', {}, '✓ learned'));
    else n.append(el('span', { class: 'costs' }, Object.entries(t.cost).map(([g, c]) => el('span', { class: short(g) ? 'short' : '' }, icon(g), String(c)))));
    // prerequisites from other branches are named on the box instead of drawn across tabs
    const outside = t.req.filter(r => TECHS[r].branch !== t.branch);
    if (outside.length) n.append(el('span', { class: 'from' }, outside.map(r => el('i', { class: S.tech[r] ? 'have' : '', style: `border-color:${BRANCHES[TECHS[r].branch].color}`, title: 'Go to ' + TECHS[r].name, onclick: (e) => { e.stopPropagation(); this.jump(r); } }, (S.tech[r] ? '✓ ' : '⇠ ') + TECHS[r].name))));
    if (state === 'cur') n.append(el('span', { class: 'prog', style: `width:${(S.rprog[id] || 0) * 100}%` }));
    if (place) n.append(el('span', { class: 'qn' }, String(place)));
  },
  jump(id) { this.techSel = id; this.showTab(TECHS[id].branch); },
  refreshTech() {
    const S = this.S;
    for (const b of this.techTabs.children) {
      const key = b.dataset.tab, ids = TECH_IDS.filter(i => TECHS[i].branch === key);
      const open = ids.filter(i => techAvailable(S, i)).length;
      const text = key === 'queue' ? 'Queue (' + (S.rqueue.length + (S.research ? 1 : 0)) + ')' : BRANCHES[key].name + ' ' + ids.filter(i => S.tech[i]).length + '/' + ids.length;
      if (b.textContent !== text) b.textContent = text;
      b.className = (key === this.techTab ? 'on' : '') + (S.research && TECHS[S.research].branch === key ? ' studying' : '') + (open ? ' open' : '');
      if (BRANCHES[key]) b.style.borderBottomColor = BRANCHES[key].color;
    }
    this.techHead.textContent = Object.keys(S.tech).length + ' of ' + TECH_IDS.length + ' learned';
    if (this.techTab === 'queue') this.refreshQueue();
    else {
      for (const id in this.nodes) this.refreshNode(id);
      for (const l of this.links) l.p.setAttribute('class', (S.tech[l.from] ? 'met' : '') + (l.to === this.techSel || l.from === this.techSel ? ' lit' : ''));
    }
    this.techInfo(this.techSel);
  },
  refreshQueue() {
    const S = this.S, list = [S.research, ...S.rqueue].filter(Boolean);
    const sig = JSON.stringify([list, Math.round((S.rprog[S.research] || 0) * 100), list.map(id => Object.keys(TECHS[id].cost).map(g => Math.floor((S.x.total[g] || 0) + (S.rstore[id]?.[g] || 0))))]);
    if (sig === this.queueSig) return;
    this.queueSig = sig;
    this.techBody.textContent = '';
    const move = (id, dir) => () => { this.cmd({ type: 'reorder', tech: id, dir }); this.refreshTech(); };
    this.techBody.append(el('p', { class: 'blurb serif' }, 'The order of study, first to last'), el('div', { class: 'queue' }, list.length ? list.map((id, i) => {
      const t = TECHS[id];
      return el('div', { class: 'qrow card' + (id === this.techSel ? ' sel' : ''), 'data-id': id, onpointerenter: () => this.techInfo(id) },
        el('span', { class: 'qn' }, String(i + 1)),
        el('div', { class: 'grow' }, el('b', {}, t.name), el('small', {}, ' ' + BRANCHES[t.branch].name), i === 0 ? el('div', { class: 'meter' }, el('i', { style: `width:${(S.rprog[id] || 0) * 100}%` })) : null),
        el('span', { class: 'costs' }, Object.entries(t.cost).map(([g, c]) => { const have = Math.floor(S.rstore[id]?.[g] || 0); return el('span', { class: have + (S.x.total[g] || 0) < c ? 'short' : '', title: GOODS[g].name }, icon(g), have + '/' + Math.ceil(c * K.researchCost)); })),
        el('button', { title: 'Sooner', disabled: i === 0, onclick: move(id, -1) }, '▲'),
        el('button', { title: 'Later', disabled: i === list.length - 1, onclick: move(id, 1) }, '▼'),
        el('button', { title: 'Remove', onclick: () => { this.cmd({ type: 'unqueue', tech: id }); this.refreshTech(); } }, '✕'));
    }) : el('p', {}, 'Nothing is queued. Click any lesson on a branch tab to add it here.')));
  },
  techInfo(id) {
    if (!id || !this.tech) return;
    this.techSel = id;
    for (const l of this.links || []) l.p.classList.toggle('lit', l.to === id || l.from === id);
    for (const k in this.nodes) this.nodes[k].classList.toggle('sel', k === id);
    const S = this.S, t = TECHS[id], P = this.techSide, state = this.stateOf(id);
    const sig = [id, state, this.place(id), S.research, S.rqueue.join(), Object.keys(t.cost).map(g => S.x.total[g] | 0), this.confirm].join();
    if (sig === P.dataset.sig) return;
    P.dataset.sig = sig; P.textContent = '';
    if (state === 'unknown') { P.append(el('h3', {}, 'A rumour'), el('p', {}, 'Something further along the ' + BRANCHES[t.branch].name + ' road. Learn what leads to it.')); return; }
    P.append(el('h3', {}, t.name), el('p', {}, t.desc));
    if (t.relic) P.append(el('p', { class: 'how' }, S.found[t.relic] ? '✦ A lost art, recovered from ' + DISC[t.relic].name + '.' : '✦ A lost art. Explore to find ' + where(t) + ', then send a Wick to it (select one, right-click the light).'));
    if (t.excl) P.append(el('p', { class: S.excl[t.excl] && !S.tech[id] ? 'short' : '' }, '⑂ ' + EXCL_NAMES[t.excl] + ': choosing this closes ' + TECH_IDS.filter(o => o !== id && TECHS[o].excl === t.excl).map(o => TECHS[o].name).join(', ') + ' for this town.'));
    for (const u of this.unlocksOf(id)) P.append(el('p', {}, u));
    if (S.tech[id]) { P.append(el('p', {}, '✓ Learned')); return; }
    P.append(el('div', { class: 'row' }, 'Needs', Object.entries(t.cost).map(([g, n]) => el('span', { class: (S.x.total[g] || 0) + (S.rstore[id]?.[g] || 0) < n ? 'short' : '' }, icon(g), n + ' ' + GOODS[g].name))));
    for (const [g, n] of Object.entries(t.cost)) if ((S.x.total[g] || 0) + (S.rstore[id]?.[g] || 0) < n) P.append(el('p', { class: 'how' }, GOODS[g].name + ': ' + this.howToGet(g)));
    const missing = t.req.filter(r => !S.tech[r]);
    if (missing.length) P.append(el('p', {}, 'First: ', missing.map(r => el('button', { class: 'link', onclick: () => this.jump(r) }, TECHS[r].name))));
    if (t.anyCap) P.append(el('p', {}, 'And the knowledge of any two capstones (★).'));
    P.append(el('div', { class: 'row' },
      S.research === id ? el('button', { onclick: () => this.pickTech(id) }, 'Stop studying') : S.rqueue.includes(id) ? el('button', { onclick: () => this.pickTech(id) }, 'Remove from queue') : el('button', { disabled: !queueable(S, id), onclick: () => this.pickTech(id) }, S.research ? 'Add to queue' : 'Study this'),
      S.research && S.research !== id ? el('button', { disabled: !techAvailable(S, id), onclick: () => this.pickTech(id, true) }, 'Study now') : null));
    if (this.confirm === id) P.append(el('p', { class: 'short' }, 'This choice cannot be undone. Click again to commit.'));
  },
  // a click queues (or unqueues); only "Study now" interrupts
  pickTech(id, now) {
    const S = this.S, t = TECHS[id];
    this.techSel = id;
    if (!now && this.place(id)) { this.cmd({ type: 'unqueue', tech: id }); this.refreshTech(); return; }
    if (S.research === id) return;
    if (!(now ? techAvailable(S, id) : queueable(S, id))) { this.app.audio.play('deny'); this.techInfo(id); return; }
    if (t.excl && this.confirm !== id) { this.confirm = id; this.app.audio.play('forecast'); this.techInfo(id); return; }
    this.confirm = null;
    this.cmd({ type: 'research', tech: id, queue: !now, keep: now });
    this.refreshTech();
  },
  unlocksOf(id) {
    const NAME = (g) => GOODS[g].name;
    return [...Object.values(BUILDINGS).filter(b => b.tech === id).map(b => 'Builds: ' + b.name), ...Object.values(this.recipes).filter(r => r.tech === id).map(r => BUILDINGS[r.b].name + ': ' + Object.keys(r.in).map(NAME).join(' + ') + ' → ' + Object.keys(r.out).map(NAME).join(' + '))];
  },
};
