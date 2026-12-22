// The interface arrives because the player caused it to. Nothing here changes the game except through command().
import { GOODS, GOOD_IDS } from '../data/goods.js';
import { BUILDINGS } from '../data/buildings.js';
import { RECIPES } from '../data/recipes.js';
import { TECHS, TECH_IDS, BRANCHES, EXCL_NAMES } from '../data/techs.js';
import { STAGES, TRAITS, ENDINGS, DISCOVERIES, BARKS } from '../data/world.js';
import { N, NODE, NODE_NAMES, NODE_GOOD, idx, T, BIOMES } from '../sim/map.js';
import { K, SEASONS } from '../sim/tuning.js';
import { techAvailable, queueable, unlocked, recipesFor, pop, housing, sum, season, phase, tidePeak, DISC, FUELS } from '../sim/core.js';
import { CRISES } from '../sim/director.js';
import { demands, gatherRate } from '../sim/jobs.js';
import { palette } from '../render/models.js';
import { goodIcon, buildingIcon } from './icons.js';

const $ = (s, el = document) => el.querySelector(s);
export const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const k in attrs) { if (k === 'class') e.className = attrs[k]; else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]); else if (k === 'html') e.innerHTML = attrs[k]; else if (attrs[k] !== undefined && attrs[k] !== false) e.setAttribute(k, attrs[k]); }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
};
const img = (g) => el('img', { src: goodIcon(g), alt: GOODS[g].name, class: 'mini' });
const amount = (g, n) => el('span', {}, img(g), String(n));
const NAME = (g) => GOODS[g].name;
const CATS = ['Gather', 'Make', 'Town', 'Light', 'Land', 'Wonder'];

export class UI {
  constructor(app) {
    this.app = app;
    this.root = $('#ui');
    this.shown = {}; this.last = 0; this.selection = null; this.buildCat = 'Gather';
    this.badges = this.add(el('div', { id: 'badges' })); // first, so world markers sit beneath the interface
    this.res = this.add(el('div', { id: 'res' }));
    this.top = this.add(el('div', { id: 'top' }));
    this.pills = el('div', { class: 'stack' }); this.top.append(this.pills);
    this.dial = el('canvas', { id: 'dial', width: 168, height: 168, class: 'hidden' }); this.top.append(this.dial);
    this.speed = el('div', { id: 'speed', class: 'hidden' });
    for (const [label, v, tip] of [['❚❚', 0, 'Pause (Space). Planning while paused is fine.'], ['▶', 1, 'Normal speed'], ['▶▶', 2, 'Double speed'], ['▶▶▶', 4, 'Four times speed']]) this.speed.append(el('button', { 'data-v': v, title: tip, onclick: () => this.app.setSpeed(v) }, label));
    this.bar = this.add(el('div', { id: 'bar' }));
    const bb = (id, label, key, fn) => { const b = el('button', { class: 'hidden', title: label + ' (' + key + ')', onclick: fn }, label); this.bar.append(b); this[id] = b; };
    bb('bBuild', '⚒ Build', 'B', () => this.toggleBuild()); bb('bTech', '✦ Study', 'T', () => this.toggleTech()); bb('bLedger', '≡ Ledger', 'L', () => this.openLedger()); bb('bTide', '≈ Tide line', 'V', () => { this.app.showTide = !this.app.showTide; this.bTide.classList.toggle('on', this.app.showTide); });
    this.build = this.add(el('div', { id: 'build', class: 'card hidden' }));
    this.panel = this.add(el('div', { id: 'panel', class: 'card hidden' }));
    this.toasts = this.add(el('div', { id: 'toasts' }));
    this.hintBox = this.add(el('div', { id: 'hint', class: 'card hidden' }));
    this.captionBox = this.add(el('div', { id: 'caption', class: 'hidden' }));
    this.mini = this.add(el('div', { id: 'mini', class: 'card hidden' }, el('canvas', { width: 200, height: 200 })));
    this.tooltip = this.add(el('div', { id: 'tooltip', class: 'card hidden' }));
    this.miniImg = null;
    const mc = $('canvas', this.mini);
    const jump = (e) => { const r = mc.getBoundingClientRect(); this.app.renderer.camera.goal.x = ((e.clientX - r.left) / r.width) * N; this.app.renderer.camera.goal.z = ((e.clientY - r.top) / r.height) * N; };
    mc.addEventListener('pointerdown', (e) => { jump(e); mc.setPointerCapture(e.pointerId); mc.onpointermove = jump; });
    mc.addEventListener('pointerup', () => (mc.onpointermove = null));
    this.root.addEventListener('pointerover', (e) => { const t = e.target.closest('[data-tip]'); if (t) this.tip(t.dataset.tip, e); });
    this.root.addEventListener('pointerout', (e) => { if (e.target.closest('[data-tip]')) this.tooltip.classList.add('hidden'); });
    this.root.addEventListener('click', (e) => { if (e.target.closest('button')) this.app.audio.play('click'); });
  }
  add(e) { this.root.append(e); return e; }
  get S() { return this.app.S; }
  cmd(c) { return this.app.cmd(c); }

  reset() {
    this.shown = {}; this.evSeen = 0; this.selection = null; this.chips = {}; this.res.textContent = ''; this.toasts.textContent = ''; this.pills.textContent = ''; this.pillEls = {}; this.badges.textContent = ''; this.badgeEls = new Map();
    for (const e of [this.build, this.panel, this.hintBox, this.mini, this.dial, this.speed, this.bBuild, this.bTech, this.bLedger, this.bTide]) e.classList.add('hidden');
    this.hintQ = []; this.hintsDone = JSON.parse(localStorage.getItem('gloamtide.hints') || '{}');
    this.closeTech(); this.closeModal();
    const S = this.S;
    this.evSeen = S.flags.evn || 0;
  }
  // a new element gets a small moment of ceremony, then settles
  reveal(key, node, quiet) {
    if (this.shown[key]) return false;
    this.shown[key] = true;
    node.classList.remove('hidden');
    if (!quiet) { node.classList.add('arrive'); setTimeout(() => node.classList.remove('arrive'), 700); this.app.audio.play('ceremony', { gap: 0.6 }); }
    return true;
  }
  hint(id, text) {
    if (this.hintsDone[id] || this.hintQ.some(h => h.id === id) || this.hintCur?.id === id) return;
    this.hintQ.push({ id, text });
  }
  doneHint(id) {
    this.hintsDone[id] = 1;
    try { localStorage.setItem('gloamtide.hints', JSON.stringify(this.hintsDone)); } catch { /* storage full: the hint may repeat */ }
    this.hintQ = this.hintQ.filter(h => h.id !== id);
    if (this.hintCur?.id === id) { this.hintCur = null; this.hintBox.classList.add('hidden'); }
  }
  pumpHint() {
    if (this.hintCur && performance.now() - this.hintCur.at > 14000) this.doneHint(this.hintCur.id);
    if (!this.hintCur && this.hintQ.length) {
      const h = this.hintCur = { ...this.hintQ.shift(), at: performance.now() };
      this.hintBox.textContent = '';
      this.hintBox.append(el('span', {}, h.text), el('button', { onclick: () => this.doneHint(h.id), title: 'Dismiss' }, '✓'));
      this.hintBox.classList.remove('hidden');
    }
  }
  caption(text) {
    if (!this.app.settings.captions) return;
    this.captionBox.textContent = '♪ ' + text; this.captionBox.classList.remove('hidden');
    clearTimeout(this.capT); this.capT = setTimeout(() => this.captionBox.classList.add('hidden'), 2200);
  }
  tip(html, e) {
    this.tooltip.innerHTML = html; this.tooltip.classList.remove('hidden');
    const r = this.tooltip.getBoundingClientRect();
    this.tooltip.style.left = Math.min(innerWidth - r.width - 8, e.clientX + 14) + 'px';
    this.tooltip.style.top = Math.min(innerHeight - r.height - 8, e.clientY + 16) + 'px';
  }

  // ---------------------------------------------------------------- frame update
  update(now) {
    this.updateBadges();
    if (now - this.last < 200) return;
    this.last = now;
    const S = this.S;
    if (!S || this.app.titleOpen) return;
    const p = phase(S), dep = S.stats.trips > 0 || S.stats.hand > 0;
    // --- disclosure
    this.hint('start', 'Click a berry bush or a tree. Someone will go.');
    if (S.stats.hand > 0) this.doneHint('start');
    if ((S.stats.produced.timber || 0) >= 6 || S.day > 1) { if (this.reveal('build', this.bBuild)) this.hint('build', 'You have something to build with. A Woodcutter gathers without being asked.'); }
    if (S.flags.placed) { this.doneHint('build'); this.hint('site', 'Free hands carry materials and build. Click a building to set how many work there.'); }
    if (p > 150 || S.day > 1) { if (this.reveal('dial', this.dial)) this.hint('dusk', 'The sun is going down. The night rises from low ground — light holds it back.'); }
    if (S.t > 90) this.reveal('speed', this.speed, false), this.shown.speedAttached || (this.pills.append(this.speed), this.shown.speedAttached = true);
    if (S.buildings.some(b => b.b === 'study' && b.done)) { if (this.reveal('tech', this.bTech)) this.hint('study', 'The Study answers questions. It eats what you make, so choose what to ask.'); }
    if (S.day >= 3 || Object.keys(S.found).length || S.map.pois.some(q => !S.shroud[q.i])) { if (this.reveal('mini', this.mini)) this.toasts.classList.add('up'); }
    const starved = S.buildings.some(b => b.status.startsWith('Starved'));
    if (starved) this.hint('starved', 'A workshop is starved. Click it to trace what it lacks, and where that comes from.');
    if ((starved && S.day >= 2) || S.day >= 5) this.reveal('ledger', this.bLedger);
    if (S.tech.surveying || S.buildings.some(b => b.drowned)) { if (this.reveal('tide', this.bTide)) this.hint('tide', 'The Tide line shows where tonight\'s night will reach.'); }
    if (S.map.pois.some(q => !q.found && !S.shroud[q.i])) this.hint('poi', 'Something old lies out there. Click it to send a Wick.');
    if (S.wicks.some(w => w.st.startsWith('Fleeing'))) this.hint('flee', 'Wicks in the dark gutter. Put light where they work.');

    this.updateResources(dep);
    this.updatePills();
    this.updateDial();
    this.updateToasts();
    this.pumpHint();
    if (this.shown.mini && (this.miniT = (this.miniT || 0) + 1) % 3 === 0) this.drawMini();
    if (!this.build.classList.contains('hidden') && (this.miniT || 0) % 4 === 0) this.refreshBuild();
    if (this.selection) this.renderPanel();
    if (this.techOpen && (this.miniT || 0) % 5 === 0) this.refreshTech();
    for (const b of this.speed.children) b.classList.toggle('on', Number(b.dataset.v) === this.app.speed);
  }

  updateResources(dep) {
    const S = this.S;
    if (!dep) return;
    for (const g of GOOD_IDS) {
      const n = S.x.total[g] || 0;
      let c = this.chips[g];
      if (!c) {
        if (n < 0.9 && !S.stats.produced[g]) continue;
        const num = el('span');
        c = this.chips[g] = { num, node: el('div', { class: 'chip arrive', onclick: () => this.openLedger(g) }, el('img', { src: goodIcon(g), alt: NAME(g) }), num), v: -1 };
        // keep a stable order: raw goods first
        const after = GOOD_IDS.slice(GOOD_IDS.indexOf(g) + 1).find(x => this.chips[x]);
        this.res.insertBefore(c.node, after ? this.chips[after].node : null);
      }
      const v = Math.floor(n);
      if (v !== c.v) {
        if (v > c.v + 0 && c.v >= 0 && !this.app.settings.reduced) { c.node.classList.remove('bump'); void c.node.offsetWidth; c.node.classList.add('bump'); }
        c.v = v; c.num.textContent = v;
      }
      c.node.classList.toggle('low', v < 3);
      c.node.dataset.tip = this.goodTip(g);
    }
    this.res.classList.toggle('dense', this.res.childElementCount > 20);
    if (this.shown.res) return;
    this.shown.res = true; this.app.audio.play('ceremony');
  }
  rates(g) {
    const h = this.app.rateHist;
    if (h.length < 2) return { made: 0, net: 0, series: [] };
    const a = h[0], b = h[h.length - 1], dt = Math.max(1, b.t - a.t);
    return { made: (((b.p[g] || 0) - (a.p[g] || 0)) / dt) * 60, net: (((b.s[g] || 0) - (a.s[g] || 0)) / dt) * 60, series: h.map(x => x.s[g] || 0) };
  }
  goodTip(g) {
    const r = this.rates(g), G = GOODS[g];
    const from = [...new Set([...Object.values(BUILDINGS).filter(b => b.kind === 'gather' && (b.out === g || b.by?.[g]) && unlocked(this.S, b)).map(b => b.name), ...Object.values(RECIPES).filter(x => x.out[g] && unlocked(this.S, BUILDINGS[x.b]) && (!x.tech || this.S.tech[x.tech])).map(x => BUILDINGS[x.b].name)])];
    const to = [...new Set(Object.values(RECIPES).filter(x => x.in[g] && unlocked(this.S, BUILDINGS[x.b])).map(x => BUILDINGS[x.b].name))];
    return `<b>${G.name}</b><br>made ${r.made.toFixed(1)}/min · stock ${r.net >= 0 ? '▲' : '▼'} ${Math.abs(r.net).toFixed(1)}/min<br>From: ${from.join(', ') || 'nothing yet'}${to.length ? '<br>Feeds: ' + to.join(', ') : ''}${G.spoil ? '<br>Spoils outside a cellar' : ''}${G.fuel ? '<br>Burns as fuel' : ''}`;
  }

  updatePills() {
    const S = this.S, set = (k, text, cls, tip, fn) => {
      let e = this.pillEls[k];
      if (!text) { if (e) { e.remove(); delete this.pillEls[k]; } return; }
      if (!e) { e = this.pillEls[k] = el('div', { class: 'pill arrive' }); this.pills.prepend(e); }
      e.textContent = text; e.className = 'pill ' + (cls || ''); e.dataset.tip = tip || ''; e.onclick = fn || null;
    };
    const people = pop(S), autos = S.wicks.length - people;
    const idle = S.wicks.filter(w => w.st.startsWith('Free hand')).length;
    if (S.t > 45 || people > 4) set('pop', '🕯 ' + people + ' / ' + housing(S) + (autos ? '  ⚙' + autos : '') + '  · ' + idle + ' free', idle === 0 && S.wicks.some(w => !w.job) === false ? 'warn' : '', 'Wicks / beds. Free hands carry and build. New Wicks are dipped at the Chandlery from wax and reed.', () => this.app.nextIdle());
    const mood = S.mood ?? 65;
    if (S.day > 1) set('mood', (mood > 70 ? '☺ Bright' : mood > 45 ? '· Steady' : mood > 30 ? '☹ Low' : '☹ Despairing'), mood < 30 || S.despair > 50 ? 'bad' : mood < 45 ? 'warn' : '', `Spirits ${Math.round(mood)}/100 · despair ${Math.round(S.despair)}/100.<br>Varied food, mead, beds and no losses lift them.`);
    const n = S.dir.queue[0], reach = S.tech.weathervane ? 3 : 2;
    if (S.dir.active && S.dir.active.day === S.day && S.dir.active.kind) set('now', '⚠ ' + CRISES[S.dir.active.kind].name, 'bad', CRISES[S.dir.active.kind].counter); else set('now', null);
    if (n && n.day - S.day <= reach) {
      const when = n.day - S.day <= 0 ? 'today' : n.day - S.day === 1 ? 'tomorrow' : 'in ' + (n.day - S.day) + ' days';
      set('fore', '☁ ' + CRISES[n.kind].name + ' ' + when + (S.tech.weathervane ? (n.sev > 1 ? ' — severe' : n.sev < 0.6 ? ' — mild' : '') : ''), 'warn', CRISES[n.kind].warn + '<br><b>Counters:</b> ' + CRISES[n.kind].counter);
    } else set('fore', null);
    const n2 = S.dir.queue[1];
    set('fore2', S.tech.almanac && n2 ? 'then ' + CRISES[n2.kind].name + ' (day ' + n2.day + ')' : null);
    if (S.day > 1 || phase(S) > 150) set('day', 'Day ' + S.day + ' · ' + SEASONS[season(S)], '', 'Each season lasts five days. In the Hush, gardens fail and homes burn fuel.');
    if (S.heart < 90) set('heart', '♥ Hearth ' + Math.max(0, Math.round(S.heart)) + '%', S.heart < 50 ? 'bad' : 'warn', 'The Hearth loses heart while the night covers it. At zero, all is lost.', () => this.app.focusBuilding(S.buildings[0])); else set('heart', null);
    if (S.soot > 0.25) set('soot', '▒ Soot ' + Math.round(S.soot * 100) + '%', 'warn', 'Kilns, smelters and boilers choke the air: gardens yield less and spirits sag.'); else set('soot', null);
    if (S.dir.offer) set('offer', '⚖ Pedlar: trade', 'warn', 'Click to see the offer.', () => this.openOffer()); else set('offer', null);
    // emergencies show themselves only when they are needed
    if ((S.heart < 70 && S.x.level > 0.5) || (S.flags.flareShown && S.heart < 95)) { S.flags.flareShown = true; set('flare', '🔥 Flare the Hearth', 'bad', 'Burn 24 fuel (or one Bottled Sun) to throw a wide light tonight. The Hearth will never burn quite as wide again.', () => this.cmd({ type: 'flare' })); } else set('flare', null);
    if (S.despair > 45) set('feast', '🍲 Last feast', 'bad', 'Eat most of the larder at once to beat back despair.', () => this.cmd({ type: 'feast' })); else set('feast', null);
    if (people <= 2 && S.day > 1) set('kindle', '✨ Kindle from the Hearth', 'bad', 'The Hearth dips two Wicks from its own wax. It shrinks for good.', () => this.cmd({ type: 'kindle' })); else set('kindle', null);
    if (S.tech.festival && S.day - S.festivalDay >= 3) set('fest', '🏮 Festival', '', 'Spend 8 mead and 12 candles: spirits soar, and some who guttered may return.', () => this.cmd({ type: 'festival' })); else set('fest', null);
    if (S.tech.rationing) set('ration', S.policy.rations ? '½ rations: on' : '½ rations: off', S.policy.rations ? 'warn' : '', 'Eat less, at a cost in spirit.', () => this.cmd({ type: 'rations', on: !S.policy.rations }));
  }

  updateDial() {
    if (this.dial.classList.contains('hidden')) return;
    const S = this.S, g = this.dial.getContext('2d'), p = phase(S) / K.day;
    g.clearRect(0, 0, 168, 168); g.save(); g.translate(84, 84);
    const arc = (a, b, c) => { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 72, a * Math.PI * 2 - Math.PI / 2, b * Math.PI * 2 - Math.PI / 2); g.closePath(); g.fillStyle = c; g.fill(); };
    arc(0, K.dawnEnd / K.day, '#f0a0a0'); arc(K.dawnEnd / K.day, K.duskStart / K.day, '#ffd77a'); arc(K.duskStart / K.day, K.nightStart / K.day, '#c0607a'); arc(K.nightStart / K.day, 1, '#3a2a6a');
    g.lineWidth = 6; g.strokeStyle = '#2b1d2e'; g.beginPath(); g.arc(0, 0, 74, 0, 7); g.stroke();
    // the tide gauge in the middle
    g.beginPath(); g.arc(0, 0, 46, 0, 7); g.fillStyle = '#f4e4c1'; g.fill(); g.lineWidth = 4; g.stroke(); g.save(); g.clip();
    const lvl = Math.min(1, S.x.level / 8), peak = Math.min(1, tidePeak(S) / 8);
    g.fillStyle = '#4a2a8a'; g.fillRect(-50, 46 - lvl * 92, 100, 100);
    g.strokeStyle = '#b08aff'; g.setLineDash([7, 5]); g.beginPath(); g.moveTo(-50, 46 - peak * 92); g.lineTo(50, 46 - peak * 92); g.stroke(); g.restore();
    g.rotate(p * Math.PI * 2); g.fillStyle = p * K.day > K.nightStart ? '#e8f0ff' : '#ff9a30'; g.beginPath(); g.arc(0, -61, 12, 0, 7); g.fill(); g.lineWidth = 4; g.setLineDash([]); g.strokeStyle = '#2b1d2e'; g.stroke();
    g.restore();
    this.dial.dataset.tip = `<b>Day ${S.day}, ${SEASONS[season(S)]}</b><br>Tonight's night will rise to height ${tidePeak(S).toFixed(1)}. The Hearth sits at ${S.map.height[idx(S.buildings[0].x + 1, S.buildings[0].y + 1)].toFixed(1)}.`;
  }

  updateToasts() {
    const S = this.S;
    for (const e of S.events) {
      if (e.n <= this.evSeen) continue;
      this.evSeen = e.n;
      this.app.onEvent(e);
      if (e.type === 'story' && e.day === 1) continue;
      const t = el('div', { class: 'toast s' + e.sev + ' ' + e.type, onclick: () => { if (e.at) { this.app.renderer.camera.goal.x = e.at[0]; this.app.renderer.camera.goal.z = e.at[1]; } if (e.poi) this.openDiscovery(e.poi); t.remove(); } }, e.msg);
      this.toasts.prepend(t);
      setTimeout(() => (t.style.opacity = 0), e.sev > 1 ? 9000 : 5000); setTimeout(() => t.remove(), e.sev > 1 ? 9700 : 5700);
      while (this.toasts.children.length > 4) this.toasts.lastChild.remove();
      if (e.poi) this.openDiscovery(e.poi);
    }
  }

  // ---------------------------------------------------------------- world badges: see the problem where it is
  problem(b) {
    if (!b.done) { const miss = Object.keys(b.def.cost).find(g => (b.in[g] || 0) < b.def.cost[g] - 0.01 && !(this.S.x.total[g] > 0)); return miss ? { icon: miss, cls: 'warn', tip: 'Waiting for ' + NAME(miss) + ': there is none anywhere' } : null; }
    if (b.drowned && b.def.kind !== 'light') return { text: '🌊', cls: 'bad', tip: b.def.name + ' is drowned by the night' };
    if (b.damage > 0.25) return { icon: 'plank', cls: 'warn', tip: 'Gale damage: needs planks' };
    if (b.def.light?.fuel && !b.fueled) return { icon: b.def.light.fuel === 'fuel' ? 'timber' : b.def.light.fuel, cls: 'warn', tip: 'Dark: nothing to burn' };
    if (b.paused) return { text: '❚❚', cls: '', tip: 'Paused' };
    if (b.def.kind === 'work' && (b.workers || this.S.x.powered.get(b.id))) {
      if (b.status.startsWith('Starved') && b.lack) return { icon: b.lack, cls: 'warn', tip: b.status };
      if (b.status.startsWith('Blocked')) return { text: '📦', cls: 'warn', tip: b.status };
    }
    if (b.def.kind === 'gather' && b.workers && (b.status.startsWith('No ') || b.status.startsWith('Full') || b.status.startsWith('Scraping'))) return { text: b.status.startsWith('Full') ? '📦' : '∅', cls: 'warn', tip: b.status };
    const stuck = this.cantStudy(b);
    if (stuck) return { icon: stuck.first, cls: 'warn', tip: stuck.text };
    if (b.b === 'study' && b.workers && b.status.startsWith('Waiting')) return { text: '📜', cls: 'warn', tip: b.status };
    return null;
  }
  // the Study or Dawnwell is short of something the stores cannot cover: say what, and where to get it
  cantStudy(b) {
    const S = this.S, rite = b.b === 'dawnwell';
    const what = rite ? STAGES[S.dawn.stage] : b.b === 'study' && S.research && TECHS[S.research];
    if (!what) return null;
    const have = rite ? S.dawn.have : S.rstore[S.research] || {}, scale = rite ? K.stageCost : K.researchCost;
    const short = Object.entries(what.cost).map(([g, n]) => [g, Math.ceil(n * scale - (have[g] || 0) - 1e-6)]).filter(([g, n]) => n > 0 && (S.x.total[g] || 0) < n);
    if (!short.length) return null;
    const head = 'Can\'t ' + (rite ? 'perform ' : 'study ') + what.name + ': need ' + short.map(([g, n]) => n + ' ' + NAME(g)).join(', ');
    return { first: short[0][0], head, text: [head, ...short.map(([g]) => NAME(g) + ': ' + this.howToGet(g))].join('\n') };
  }
  updateBadges() {
    const S = this.S, R = this.app.renderer;
    if (!S || this.app.titleOpen || !R.S) return;
    let n = 0;
    const live = new Set(), seen = {};
    const show = (key, x, y, z, p, click) => {
      const [sx, sy, w] = R.screen(x, y, z);
      if (w < 0 || sx < -40 || sy < -40 || sx > innerWidth + 40 || sy > innerHeight + 40) return;
      live.add(key);
      let e = this.badgeEls.get(key);
      if (!e) { e = el('div', { class: 'badge' }); this.badges.append(e); this.badgeEls.set(key, e); }
      const sig = (p.icon || p.text) + p.cls;
      if (e.dataset.sig !== sig) { e.dataset.sig = sig; e.className = 'badge ' + p.cls; e.textContent = ''; if (p.icon) e.append(img(p.icon)); else e.textContent = p.text; }
      e.title = p.tip || ''; e.onclick = click || null;
      e.style.transform = `translate(${sx}px,${sy}px) translate(-50%,-100%)`; e.style.left = '0'; e.style.top = '0';
    };
    for (const b of S.buildings) {
      if (n >= 14) break;
      const p = this.problem(b);
      if (!p) continue;
      const kind = p.icon || p.text;
      if ((seen[kind] = (seen[kind] || 0) + 1) > 2) continue; // two examples of one trouble are enough
      const x = b.x + b.def.size / 2, z = b.y + b.def.size / 2;
      show('b' + b.id, x, R.ground(x, z) + 1.6 + b.def.size * 0.35, z, p, () => this.select({ type: 'building', id: b.id })); n++;
    }
    for (const [id, say] of this.app.says) {
      const w = S.wicks.find(w => w.id === id), pv = R.prev.get(id);
      if (!w || !pv || performance.now() > say.until) { this.app.says.delete(id); continue; }
      show('s' + id, pv.x, (pv.y || 0) + 1.2, pv.z, { text: say.text, cls: 'speech' });
    }
    for (const [k, e] of this.badgeEls) if (!live.has(k)) { e.remove(); this.badgeEls.delete(k); }
  }

  drawMini() {
    const S = this.S, c = $('canvas', this.mini), g = c.getContext('2d');
    if (!this.miniImg) this.miniImg = g.createImageData(N, N);
    const d = this.miniImg.data;
    const COL = [[134, 180, 85], [95, 138, 72], [85, 112, 92], [205, 200, 186], [224, 194, 134], [60, 120, 150], [125, 118, 138]];
    for (let i = 0; i < N * N; i++) {
      let c2 = COL[S.map.type[i]];
      const h = 0.75 + Math.min(8, S.map.height[i]) * 0.05;
      let r = c2[0] * h, gg = c2[1] * h, b = c2[2] * h;
      const n = S.map.node[i];
      if (n === NODE.TREE && S.map.amt[i] > 0) r *= 0.55, gg *= 0.72, b *= 0.55;
      else if (n === NODE.ROCK || n === NODE.VEIN) r = 150, gg = 150, b = 165;
      else if (n === NODE.SHARD) r = 255, gg = 227, b = 122;
      if (S.x.gloam[i]) r = 70, gg = 40, b = 130;
      if (S.x.light[i] > 0.02 && phase(S) > K.duskStart) r = Math.min(255, r + 60), gg = Math.min(255, gg + 35);
      if (S.occ[i]) { const o = S.occ[i]; if (o.def.wall) r = 90, gg = 80, b = 100; else if (o.def.road) r = 190, gg = 180, b = 165; else r = 200, gg = 80, b = 55; }
      if (S.shroud[i]) r = 60, gg = 48, b = 80;
      d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
    }
    const tmp = this.miniTmp ||= el('canvas', { width: N, height: N });
    tmp.getContext('2d').putImageData(this.miniImg, 0, 0);
    g.imageSmoothingEnabled = false; g.drawImage(tmp, 0, 0, 200, 200);
    g.fillStyle = '#fff6c0'; for (const w of S.wicks) g.fillRect(w.x * 2 - 1, w.y * 2 - 1, 3, 3);
    for (const q of S.map.pois) if (!S.shroud[q.i]) { g.fillStyle = q.found ? '#9a8ac0' : '#ffd23f'; g.save(); g.translate((q.i % N) * 2, Math.floor(q.i / N) * 2); g.rotate(0.785); g.fillRect(-3, -3, 6, 6); g.restore(); }
    const cam = this.app.renderer.camera;
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(cam.x * 2, cam.z * 2, cam.dist * 1.1, 0, 7); g.stroke();
  }

  // ---------------------------------------------------------------- build menu
  toggleBuild(force) {
    if (!this.shown.build) return;
    const open = force ?? this.build.classList.contains('hidden');
    this.build.classList.toggle('hidden', !open);
    if (open) this.refreshBuild(true); else this.app.cancelPlace();
  }
  refreshBuild(rebuild) {
    const S = this.S, avail = Object.values(BUILDINGS).filter(b => unlocked(S, b) && !(b.unique && S.buildings.some(o => o.b === b.id)));
    const cats = CATS.filter(c => avail.some(b => b.cat === c));
    if (!cats.includes(this.buildCat)) this.buildCat = cats[0];
    const sig = avail.map(b => b.id).join() + this.buildCat + palette(S).roof + (this.app.ghostType || '');
    if (!rebuild && sig === this.buildSig) { for (const card of this.build.querySelectorAll('.bcard')) this.costColors(card); return; }
    this.buildSig = sig;
    this.build.textContent = '';
    const tabs = el('div', { class: 'tabs' }, cats.map(c => el('button', { class: c === this.buildCat ? 'on' : '', onclick: () => { this.buildCat = c; this.refreshBuild(true); } }, c)));
    const grid = el('div', { class: 'grid' });
    for (const b of avail.filter(b => b.cat === this.buildCat)) {
      const have = S.buildings.filter(o => o.b === b.id).length;
      const card = el('button', { class: 'bcard' + (this.app.ghostType === b.id ? ' on' : ''), 'data-b': b.id, onclick: () => { this.app.startPlace(b.id); this.refreshBuild(true); } },
        el('img', { src: buildingIcon(b.id, palette(S)), alt: '' }), el('span', {}, b.name + (have ? ' ×' + have : '')),
        el('span', { class: 'cost' }, Object.entries(b.cost).map(([g, n]) => el('span', { 'data-g': g, 'data-n': n }, img(g), String(n)))));
      const l = b.light;
      card.dataset.tip = `<b>${b.name}</b><br>${b.blurb}<br>${b.slots ? 'Room for ' + b.slots + ' workers. ' : ''}${b.housing ? 'Beds for ' + b.housing + '. ' : ''}${l ? 'Light radius ' + l.r + (l.fuel ? ', burns ' + l.per + ' ' + (l.fuel === 'fuel' ? 'fuel' : NAME(l.fuel)) + '/night' : ', no fuel') + '. ' : ''}<br>Cost: ${Object.entries(b.cost).map(([g, n]) => n + ' ' + NAME(g)).join(', ') || 'free'}`;
      this.costColors(card);
      grid.append(card);
    }
    this.build.append(tabs, grid);
  }
  costColors(card) { for (const s of card.querySelectorAll('[data-g]')) s.classList.toggle('short', (this.S.x.total[s.dataset.g] || 0) < Number(s.dataset.n)); }

  // ---------------------------------------------------------------- selection panel
  select(sel) {
    this.selection = sel; this.panelSig = null;
    this.panel.classList.toggle('hidden', !sel);
    if (sel) this.renderPanel();
    this.doneHint('site');
  }
  producers(g) {
    const S = this.S;
    const types = new Set([...Object.values(BUILDINGS).filter(b => b.kind === 'gather' && (b.out === g || b.by?.[g])).map(b => b.id), ...Object.values(RECIPES).filter(r => r.out[g]).map(r => r.b)]);
    const known = [...types].filter(t => unlocked(S, BUILDINGS[t]));
    if (!known.length) return el('span', {}, 'nothing you know how to build yet');
    return el('span', {}, known.map((t, i) => {
      const mine = S.buildings.filter(b => b.b === t);
      return [i ? ', ' : '', el('a', { class: 'link', onclick: () => { if (mine.length) { const b = mine[(this.cycle = (this.cycle || 0) + 1) % mine.length]; this.app.focusBuilding(b); } else { this.buildCat = BUILDINGS[t].cat; this.toggleBuild(true); } } }, BUILDINGS[t].name + (mine.length ? ' (' + mine.length + ')' : ' — build one'))];
    }));
  }
  renderPanel() {
    const S = this.S, s = this.selection, P = this.panel;
    let sig, content;
    if (s.type === 'building') {
      const b = S.x.byId.get(s.id);
      if (!b) return this.select(null);
      sig = JSON.stringify([b.id, b.done, b.want, b.workers, b.status, b.recipe, b.paused, b.prio, b.keep, b.auto, b.drowned, b.fueled, Object.entries(b.inv).map(([g, n]) => g + (n | 0)), Object.entries(b.in).map(([g, n]) => g + (n | 0)), b.build * 20 | 0, S.research, S.dawn.stage, Object.values(S.dawn.have).reduce((a, c) => a + c, 0) | 0, S.rprog[S.research] * 50 | 0, Object.keys(S.tech).length]);
      content = () => this.buildingPanel(b);
    } else if (s.type === 'wicks') {
      const ws = S.wicks.filter(w => s.ids.has(w.id));
      if (!ws.length) return this.select(null);
      sig = JSON.stringify(ws.map(w => [w.id, w.st, w.flame | 0, w.morale | 0, w.job]));
      content = () => this.wickPanel(ws);
    } else if (s.type === 'node') {
      const n = S.map.node[s.i];
      if (!n) return this.select(null);
      sig = 'n' + s.i + (S.map.amt[s.i] | 0);
      content = () => [this.title(NODE_NAMES[n][0].toUpperCase() + NODE_NAMES[n].slice(1)), el('p', {}, 'Holds ', NAME(NODE_GOOD[n]), S.tech.surveying ? ': ' + Math.floor(S.map.amt[s.i]) + ' left' : ''), el('p', {}, [NODE.TREE, NODE.BUSH, NODE.REEDS, NODE.BLOOM].includes(n) ? 'Grows back, if some are left.' : 'Once gone, it is gone.'), el('p', {}, 'Gathered by: ', this.producers(NODE_GOOD[n])), el('div', { class: 'row' }, el('button', { onclick: () => this.cmd({ type: 'gather', i: s.i }) }, 'Send a Wick'))];
    } else if (s.type === 'poi') {
      const p = S.map.pois.find(p => p.id === s.id), d = DISC[s.id];
      sig = 'p' + s.id + p.found;
      content = () => p.found ? [this.title(d.name), el('p', {}, d.text)] : [this.title('Something old'), el('p', {}, 'A shape nobody has looked at closely. Sending someone takes them off their work, and night is night out there.'), el('div', { class: 'row' }, el('button', { onclick: () => this.cmd({ type: 'explore', poi: s.id }) }, 'Send a Wick'))];
    }
    if (sig === this.panelSig) return;
    if (P.matches(':active')) return;
    this.panelSig = sig;
    const scroll = P.scrollTop;
    P.textContent = '';
    P.append(...content().flat(Infinity).filter(Boolean));
    P.scrollTop = scroll;
  }
  title(text) { return el('h3', {}, text, el('button', { onclick: () => this.select(null), title: 'Close (Esc)' }, '✕')); }
  buildingPanel(b) {
    const S = this.S, d = b.def, out = [this.title(d.name), el('p', {}, d.blurb)];
    const status = !b.done ? 'Under construction ' + Math.round(b.build * 100) + '%' : b.drowned ? 'Drowned by the night' : b.paused ? 'Paused' : d.light?.fuel && !b.fueled ? 'Dark: nothing to burn' : b.damage > 0.25 ? 'Damaged by the gale: needs 2 planks' : d.kind === 'light' ? 'Shining, radius ' + d.light.r : d.kind === 'house' ? 'Beds for ' + d.housing : d.slots && !b.workers && !S.x.powered.get(b.id) ? 'Nobody works here' : b.status || 'Ready';
    out.push(el('div', { class: 'status' + (b.drowned ? ' bad' : /Starved|Blocked|Waiting|No |Nobody|Dark|Damaged/.test(status) ? ' warn' : '') }, status));
    if (!b.done) {
      out.push(el('div', { class: 'row' }, Object.entries(d.cost).map(([g, n]) => el('span', { class: (b.in[g] || 0) + (S.x.total[g] || 0) < n ? 'short' : '' }, img(g), Math.floor(b.in[g] || 0) + '/' + n))));
      for (const g in d.cost) if ((b.in[g] || 0) < d.cost[g] && !(S.x.total[g] > 0)) out.push(el('p', {}, 'No ' + NAME(g) + ' anywhere. Made by: ', this.producers(g)));
    }
    if (d.slots && b.done) out.push(el('div', { class: 'row' }, 'Workers', el('button', { onclick: () => this.cmd({ type: 'want', id: b.id, n: b.want - 1 }) }, '−'), el('b', {}, b.workers + ' / ' + b.want + (d.slots > b.want ? ' (max ' + d.slots + ')' : '')), el('button', { onclick: () => this.cmd({ type: 'want', id: b.id, n: b.want + 1 }) }, '+')));
    if (d.kind === 'work' && b.done) {
      for (const r of recipesFor(S, b)) {
        const io = (o) => Object.entries(o).map(([g, n]) => el('span', { class: o === r.in && (S.x.total[g] || 0) + (b.in[g] || 0) < n ? 'short' : '', 'data-tip': NAME(g) }, img(g), String(n)));
        out.push(el('button', { class: 'recipe' + (b.recipe === r.id ? ' on' : ''), 'data-tip': r.note || Object.keys(r.out).map(NAME).join(' + '), onclick: () => this.cmd({ type: 'recipe', id: b.id, r: r.id }) }, io(r.in), ' → ', io(r.out)));
      }
      const r = recipesFor(S, b).find(r => r.id === b.recipe);
      if (r) for (const g in r.in) if ((b.in[g] || 0) < r.in[g] && !b.busy) out.push(el('p', {}, el('b', {}, 'Needs ' + NAME(g) + ((S.x.total[g] || 0) > 1 ? ' (in store: a free hand will bring it)' : '') + '. '), 'Made by: ', this.producers(g)));
      if (S.tech.standingOrders) out.push(el('div', { class: 'row' }, 'Keep in stock', el('button', { onclick: () => this.cmd({ type: 'keep', id: b.id, n: b.keep - 10 }) }, '−'), el('b', {}, b.keep || '∞'), el('button', { onclick: () => this.cmd({ type: 'keep', id: b.id, n: b.keep + 10 }) }, '+'), el('button', { class: b.auto ? 'on' : '', 'data-tip': 'Choose whichever recipe is most needed', onclick: () => this.cmd({ type: 'auto', id: b.id }) }, 'Auto recipe')));
    }
    if (d.kind === 'gather' && b.done) out.push(el('p', {}, 'Yields ', img(d.out), ' ' + NAME(d.out), ' · pace ×' + gatherRate(S, b).toFixed(1)));
    if (d.light?.fuel && b.done) out.push(el('p', {}, 'Burns ', d.light.fuel === 'fuel' ? 'any fuel' : [img(d.light.fuel), ' ' + NAME(d.light.fuel)], ': ' + d.light.per + ' a night. Drawn from stores at dusk.'));
    if (b.b === 'chandlery') out.push(el('div', { class: 'row' }, el('button', { class: S.policy.dip ? 'on' : '', onclick: () => this.cmd({ type: 'dip', on: !S.policy.dip }) }, S.policy.dip ? 'Dipping new Wicks: on' : 'Dipping new Wicks: off'), el('span', {}, 'each costs ', amount('wax', S.tech.lampmothers ? 3 : 4), ' ', amount('reed', 2), ' and a free bed')));
    const stuck = b.done && this.cantStudy(b);
    if (stuck) out.push(el('p', { class: 'short' }, el('b', {}, stuck.head)), ...stuck.text.split('\n').slice(1).map(l => el('p', { class: 'how' }, l)));
    if (b.b === 'study' && b.done) {
      const t = S.research && TECHS[S.research];
      out.push(t ? el('div', {}, el('b', {}, 'Studying: ' + t.name), el('div', { class: 'row' }, el('div', { class: 'meter' }, el('i', { style: `width:${Math.min(100, (S.rprog[t.id] || 0) * 100)}%` }))), el('div', { class: 'row' }, Object.entries(t.cost).map(([g, n]) => el('span', {}, img(g), Math.floor(S.rstore[t.id]?.[g] || 0) + '/' + n)))) : el('p', {}, 'No question is being studied.'), el('button', { onclick: () => this.toggleTech(true) }, 'Open the Study (T)'));
    }
    if (b.b === 'dawnwell' && b.done) {
      const st = STAGES[S.dawn.stage];
      if (st) out.push(el('div', {}, el('b', {}, 'Rite ' + (S.dawn.stage + 1) + ' of 4: ' + st.name), el('p', {}, st.blurb), el('div', { class: 'row' }, Object.entries(st.cost).map(([g, n]) => el('span', { 'data-tip': NAME(g) }, img(g), Math.floor(S.dawn.have[g] || 0) + '/' + n))), el('div', { class: 'row' }, el('div', { class: 'meter' }, el('i', { style: `width:${(S.dawn.work / st.work) * 100}%` }))), el('p', {}, 'The night rises higher with every rite.')));
    }
    if (d.kind === 'store' && b.done) out.push(el('p', {}, 'Stored ' + Math.floor(sum(b.inv)) + ' / ' + d.cap));
    const stock = Object.entries(b.inv).filter(([, n]) => n >= 1);
    if (stock.length) out.push(el('div', { class: 'row' }, stock.map(([g, n]) => el('span', { 'data-tip': NAME(g) }, img(g), String(Math.floor(n))))));
    if (b.b !== 'hearth') out.push(el('div', { class: 'row' }, S.tech.priorities && !d.wall && d.kind !== 'light' ? ['Priority', ['Low', 'Mid', 'High'].map((l, i) => el('button', { class: b.prio === i ? 'on' : '', onclick: () => this.cmd({ type: 'prio', id: b.id, n: i }) }, l))] : null, el('button', { onclick: () => this.cmd({ type: 'pause', id: b.id }) }, b.paused ? 'Resume' : 'Pause'), el('button', { class: 'danger', 'data-tip': 'Full refund if just placed; half otherwise. (Delete)', onclick: () => this.app.demolish(b.id) }, 'Remove')));
    return out;
  }
  wickPanel(ws) {
    const S = this.S;
    if (ws.length > 1) return [this.title(ws.length + ' Wicks'), el('p', {}, 'Right-click ground to send them; a tree, bush or rock to gather; a building to work there.'), el('div', { class: 'row' }, ws.slice(0, 24).map(w => el('button', { onclick: () => this.app.selectWicks([w.id]) }, w.name)))];
    const w = ws[0], job = w.job && S.x.byId.get(w.job);
    const meter = (label, v, max = 100) => el('div', { class: 'row' }, label, el('div', { class: 'meter' }, el('i', { style: `width:${Math.max(0, Math.min(100, (v / max) * 100))}%` })));
    return [this.title(w.name), el('p', {}, el('i', {}, w.tr.map(t => TRAITS[t].name + ' — ' + TRAITS[t].desc).join('; '))), el('div', { class: 'status' + (w.flame < 30 ? ' bad' : '') }, w.st), meter('Flame', w.flame, S.perks.flameCap ? 130 : 100), meter('Spirit', w.morale),
      el('p', {}, job ? 'Works at the ' + job.def.name : 'A free hand: carries and builds.'), el('p', {}, w.sick > 0 ? 'Fevered with the pox.' : w.hungry ? 'Missed breakfast ×' + w.hungry : 'Fed.'), el('p', {}, 'Dipped on day ' + w.born + '.'),
      job ? el('button', { onclick: () => this.cmd({ type: 'want', id: job.id, n: job.want - 1 }) }, 'Free from this job') : null];
  }

  // ---------------------------------------------------------------- the tech tree
  toggleTech(force) {
    if (!this.shown.tech) return;
    const open = force ?? !this.techOpen;
    if (open) this.openTech(); else this.closeTech();
  }
  closeTech() { this.tech?.remove(); this.tech = null; this.techOpen = false; }
  openTech() {
    this.closeTech(); this.doneHint('study');
    this.techOpen = true;
    const branches = Object.keys(BRANCHES), pos = {}, rows = {};
    const NW = 148, NH = 46, COLW = 186;
    // lay out by dependency depth so lines flow left to right
    const depth = {};
    const dp = (id) => depth[id] ?? (depth[id] = Math.max(TECHS[id].tier - 1, ...TECHS[id].req.map(r => dp(r) + 1), 0));
    TECH_IDS.forEach(dp);
    depth.dawnwell = Math.max(...Object.values(depth)) + 1;
    let y = 30;
    const lanes = [];
    for (const br of branches) {
      const ids = TECH_IDS.filter(i => TECHS[i].branch === br).sort((a, b) => depth[a] - depth[b] || TECHS[a].tier - TECHS[b].tier);
      const used = {};
      for (const id of ids) { const c = depth[id]; used[c] = (used[c] || 0); pos[id] = [20 + c * COLW, y + 22 + used[c] * (NH + 8)]; used[c]++; }
      const h = Math.max(1, ...Object.values(used)) * (NH + 8) + 32;
      lanes.push([br, y]); y += h;
    }
    const width = 40 + (depth.dawnwell + 1) * COLW, height = y + 40;
    const canvas = el('div', { class: 'canvas', style: `width:${width}px;height:${height}px` });
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', width); svg.setAttribute('height', height);
    for (const id of TECH_IDS) for (const r of TECHS[id].req) {
      const a = pos[r], b = pos[id], path = document.createElementNS(NS, 'path');
      const x0 = a[0] + NW, y0 = a[1] + NH / 2, x1 = b[0], y1 = b[1] + NH / 2, mx = (x0 + x1) / 2;
      path.setAttribute('d', `M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1}`);
      path.setAttribute('fill', 'none'); path.setAttribute('stroke', BRANCHES[TECHS[id].branch].color); path.setAttribute('stroke-width', '2.5'); path.setAttribute('opacity', TECHS[r].branch === TECHS[id].branch ? '.45' : '.12'); // cross-branch links stay faint until asked about path.dataset.from = r; path.dataset.to = id;
      svg.append(path);
    }
    canvas.append(svg);
    for (const [br, ly] of lanes) canvas.append(el('div', { class: 'lane serif', style: `top:${ly - 6}px;color:${BRANCHES[br].color}` }, BRANCHES[br].name + ' — ' + BRANCHES[br].blurb));
    this.nodes = {};
    for (const id of TECH_IDS) {
      const t = TECHS[id];
      const n = el('button', { class: 'node', style: `left:${pos[id][0]}px;top:${pos[id][1]}px`, onclick: () => this.pickTech(id), onpointerenter: () => this.techInfo(id) });
      n.style.position = 'absolute';
      this.nodes[id] = n; canvas.append(n);
    }
    const scroll = el('div', { class: 'scroll' }, canvas);
    let drag = null;
    scroll.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; drag = [e.clientX + scroll.scrollLeft, e.clientY + scroll.scrollTop]; scroll.setPointerCapture(e.pointerId); });
    scroll.addEventListener('pointermove', (e) => { if (drag) { scroll.scrollLeft = drag[0] - e.clientX; scroll.scrollTop = drag[1] - e.clientY; } });
    scroll.addEventListener('pointerup', () => (drag = null));
    this.techSide = el('div', { id: 'techinfo', class: 'card' });
    this.techHead = el('span');
    this.tech = el('div', { id: 'tech' }, el('header', {}, el('h2', {}, 'The Study'), this.techHead, el('button', { onclick: () => this.closeTech() }, 'Close (T)')), scroll, this.techSide);
    this.root.append(this.tech);
    this.refreshTech();
    this.techInfo(this.S.research || TECH_IDS.find(i => techAvailable(this.S, i)) || 'dawnwell');
    const focus = pos[this.S.research || TECH_IDS.find(i => techAvailable(this.S, i))];
    if (focus) { scroll.scrollLeft = focus[0] - 300; scroll.scrollTop = focus[1] - 200; }
    this.app.audio.play('note');
  }
  // names are known one step ahead; beyond that there are only shapes and rumours
  known(id) { const t = TECHS[id], S = this.S; return S.tech[id] || t.capstone || id === 'dawnwell' || t.req.every(r => S.tech[r] || TECHS[r].req.every(q => S.tech[q])); }
  refreshTech() {
    const S = this.S;
    for (const id of TECH_IDS) {
      const t = TECHS[id], n = this.nodes[id];
      const excl = t.excl && S.excl[t.excl] && !S.tech[id];
      const state = S.tech[id] ? 'done' : excl ? 'excl' : S.research === id ? 'cur' : techAvailable(S, id) ? 'avail' : this.known(id) ? 'locked' : 'unknown';
      const q = S.rqueue.indexOf(id);
      n.className = 'node ' + state + (t.capstone ? ' capstone' : '') + (q >= 0 ? ' queued' : '');
      n.textContent = state === 'unknown' ? '? ? ?' : (t.excl ? '⑂ ' : t.capstone ? '★ ' : '') + t.name + (S.research === id ? ' ' + Math.round((S.rprog[id] || 0) * 100) + '%' : '');
      if (S.research === id || q >= 0) n.append(el('span', { class: 'qn' }, String(S.research === id ? 1 : q + 2)));
    }
    this.techHead.textContent = Object.keys(S.tech).length + ' of ' + TECH_IDS.length + ' learned';
    if (this.techSel) this.techInfo(this.techSel);
  }
  howToGet(g) {
    const S = this.S, lesson = (id) => id && !S.tech[id] ? ' (first learn ' + TECHS[id].name + ')' : '';
    const hut = Object.values(BUILDINGS).find(b => b.out === g);
    if (hut) return 'gathered by the ' + hut.name + lesson(hut.tech);
    const ways = Object.values(RECIPES).filter(r => r.out[g]);
    const r = ways.find(r => (!r.tech || S.tech[r.tech]) && (!BUILDINGS[r.b].tech || S.tech[BUILDINGS[r.b].tech])) || ways[0];
    if (!r) { const by = Object.values(BUILDINGS).find(b => b.by?.[g]); return by ? 'a by-product of the ' + by.name + lesson(by.tech) : 'found out in the valley'; }
    const b = BUILDINGS[r.b];
    return 'make at the ' + b.name + ' from ' + Object.keys(r.in).map(NAME).join(' + ') + lesson(!b.tech || S.tech[b.tech] ? r.tech : b.tech);
  }
  unlocksOf(id) {
    const out = [...Object.values(BUILDINGS).filter(b => b.tech === id).map(b => 'Builds: ' + b.name), ...Object.values(RECIPES).filter(r => r.tech === id).map(r => BUILDINGS[r.b].name + ': ' + Object.keys(r.in).map(NAME).join(' + ') + ' → ' + Object.keys(r.out).map(NAME).join(' + '))];
    return out;
  }
  techInfo(id) {
    this.techSel = id;
    for (const p of this.tech.querySelectorAll('path')) p.classList.toggle('lit', p.dataset.to === id || p.dataset.from === id);
    const S = this.S, t = TECHS[id], P = this.techSide;
    const sig = id + (S.tech[id] ? 1 : 0) + S.research + S.rqueue.join() + Object.keys(S.tech).length + Object.entries(t.cost).map(([g]) => S.x.total[g] | 0).join();
    if (sig === P.dataset.sig) return;
    P.dataset.sig = sig; P.textContent = '';
    if (!this.known(id)) { P.append(el('h3', {}, 'A rumour'), el('p', {}, 'Something further along the ' + BRANCHES[t.branch].name + ' road. Learn what leads to it.')); return; }
    P.append(el('h3', {}, t.name), el('p', {}, t.desc));
    if (t.excl) P.append(el('p', { class: S.excl[t.excl] && !S.tech[id] ? 'short' : '' }, '⑂ ' + EXCL_NAMES[t.excl] + ': choosing this closes ' + TECH_IDS.filter(o => o !== id && TECHS[o].excl === t.excl).map(o => TECHS[o].name).join(', ') + ' for this town.'));
    for (const u of this.unlocksOf(id)) P.append(el('p', {}, u));
    if (!S.tech[id]) {
      P.append(el('div', { class: 'row' }, 'Needs', Object.entries(t.cost).map(([g, n]) => el('span', { class: (S.x.total[g] || 0) + (S.rstore[id]?.[g] || 0) < n ? 'short' : '', 'data-tip': NAME(g) }, img(g), String(n)))));
      // say where each short good comes from, and which lesson is in the way
      for (const [g, n] of Object.entries(t.cost)) if ((S.x.total[g] || 0) + (S.rstore[id]?.[g] || 0) < n) P.append(el('p', { class: 'how' }, NAME(g) + ': ' + this.howToGet(g)));
      const missing = t.req.filter(r => !S.tech[r]);
      if (missing.length) P.append(el('p', {}, 'First: ' + missing.map(r => TECHS[r].name).join(', ')));
      if (t.anyCap) P.append(el('p', {}, 'And the knowledge of any two capstones (★).'));
      const planned = S.research === id || S.rqueue.includes(id);
      P.append(el('div', { class: 'row' },
        S.research === id ? el('button', { onclick: () => this.pickTech(id) }, 'Stop studying') : S.rqueue.includes(id) ? el('button', { onclick: () => this.pickTech(id) }, 'Remove from queue') : el('button', { disabled: !queueable(S, id), onclick: () => this.pickTech(id) }, S.research ? 'Add to queue' : 'Study this'),
        S.research && S.research !== id ? el('button', { disabled: !techAvailable(S, id), onclick: () => this.pickTech(id, true) }, 'Study now') : null));
      if (!planned) P.append(el('p', {}, 'Numbers on the tree show the order of study.'));
    } else P.append(el('p', {}, '✓ Learned'));
  }
  // a click queues (or unqueues); only "Study now" interrupts
  pickTech(id, now) {
    const S = this.S, t = TECHS[id];
    if (!now && (S.rqueue.includes(id) || S.research === id)) { this.cmd({ type: 'unqueue', tech: id }); this.refreshTech(); return; }
    if (S.research === id) return;
    if (!(now ? techAvailable(S, id) : queueable(S, id))) { this.app.audio.play('deny'); this.techInfo(id); return; }
    if (t.excl && !this.shown['excl' + id]) { this.shown['excl' + id] = true; this.techInfo(id); this.hintBox.classList.add('hidden'); this.app.audio.play('forecast'); this.techSide.append(el('p', { class: 'short' }, 'This choice cannot be undone. Click again to commit.')); this.techSide.dataset.sig = 'confirm'; this.techSel = null; return; }
    this.cmd({ type: 'research', tech: id, queue: !now, keep: now });
    this.refreshTech();
  }

  // ---------------------------------------------------------------- modals
  modal(content, o = {}) {
    this.closeModal();
    const m = el('div', { class: 'modal', id: o.id || '' }, o.bare ? content : el('div', { class: 'card' }, content));
    document.body.append(m); this.modalEl = m; this.modalSticky = o.sticky;
    setTimeout(() => m.querySelector('button')?.focus(), 30);
    return m;
  }
  closeModal() { this.modalEl?.remove(); this.modalEl = null; this.app.onModalClosed?.(); }
  openLedger(focus) {
    const S = this.S;
    const rows = GOOD_IDS.filter(g => S.stats.produced[g] || S.x.total[g] > 0).map(g => {
      const r = this.rates(g), c = el('canvas', { width: 90, height: 18 }), x = c.getContext('2d'), mx = Math.max(1, ...r.series);
      x.strokeStyle = '#6a3a8a'; x.lineWidth = 1.5; x.beginPath(); r.series.forEach((v, i) => x.lineTo((i / Math.max(1, r.series.length - 1)) * 90, 17 - (v / mx) * 15)); x.stroke();
      return el('tr', { style: g === focus ? 'background:#ffd77a' : '' }, el('td', {}, img(g), ' ' + NAME(g)), el('td', {}, String(Math.floor(S.x.total[g] || 0))), el('td', {}, r.made.toFixed(1)), el('td', { class: r.net < -0.5 ? 'short' : '' }, (r.net >= 0 ? '+' : '') + r.net.toFixed(1)), el('td', {}, c), el('td', {}, this.producers(g)));
    });
    const h = S.history;
    const chart = el('canvas', { width: 600, height: 120 });
    this.chart(chart, h);
    this.modal([el('h2', {}, 'The Ledger'), h.length > 3 ? chart : null, el('div', { id: 'ledger' }, el('table', {}, el('tr', {}, ['Good', 'Stock', 'Made/min', 'Change/min', 'Trend', 'From'].map(t => el('th', {}, t))), rows)), el('button', { onclick: () => this.closeModal() }, 'Close (L)')], { id: 'ledgerModal' });
    if (focus) this.modalEl.querySelector('tr[style*="ffd77a"]')?.scrollIntoView({ block: 'center' });
  }
  chart(c, h) {
    const g = c.getContext('2d'), W = c.width, H = c.height;
    g.clearRect(0, 0, W, H);
    if (h.length < 2) return;
    const series = [['pop', '#c8432f', 'Wicks'], ['tech', '#3a6ab0', 'Lore'], ['lamps', '#d89a20', 'Lights'], ['mood', '#3f8f4f', 'Spirit']];
    series.forEach(([k, col, label], s) => {
      const mx = Math.max(1, ...h.map(d => d[k]));
      g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath(); h.forEach((d, i) => g.lineTo((i / (h.length - 1)) * (W - 10) + 5, H - 8 - (d[k] / mx) * (H - 28))); g.stroke();
      g.fillStyle = col; g.font = 'bold 12px sans-serif'; g.fillText(label + ' ' + h[h.length - 1][k], 8 + s * 110, 12);
    });
  }
  openOffer() {
    const o = this.S.dir.offer;
    if (!o) return;
    const list = (m) => Object.entries(m).map(([g, n]) => el('span', {}, img(g), ' ' + n + ' ' + NAME(g)));
    this.modal([el('h2', {}, 'A pedlar with a shuttered lamp'), el('p', {}, '“You have more than you need of one thing. Everyone does.”'), el('p', {}, 'Give: ', list(o.give)), el('p', {}, 'Take: ', list(o.get)), el('div', { class: 'row' }, el('button', { onclick: () => { this.cmd({ type: 'trade' }); this.closeModal(); } }, 'Trade'), el('button', { onclick: () => this.closeModal() }, 'Not today'))]);
  }
  openDiscovery(id) {
    if (this.modalEl || this.techOpen) return;
    const d = DISC[id];
    this.modal([el('h2', {}, d.name), el('p', {}, el('i', {}, d.text)), d.reward.goods ? el('p', {}, 'Recovered: ', Object.entries(d.reward.goods).map(([g, n]) => el('span', {}, img(g), n + ' ' + NAME(g) + '  '))) : null, d.reward.tech ? el('p', {}, 'Learned: ' + TECHS[d.reward.tech].name + (this.S.tech[d.reward.tech] ? '' : ' (but your town walks another path)')) : null, d.secret ? el('p', {}, 'You feel the world is a little different than you thought.') : null, el('button', { onclick: () => this.closeModal() }, 'Onward')]);
  }
  openCodex() {
    const S = this.S;
    this.modal([el('h2', {}, 'What we have seen'), el('p', {}, Object.keys(S.found).length + ' of ' + DISCOVERIES.length + ' discoveries'), DISCOVERIES.filter(d => S.found[d.id]).map(d => el('p', {}, el('b', {}, d.name + ' — '), d.text)), S.lostWicks.length ? [el('h3', {}, 'Guttered'), el('p', {}, S.lostWicks.join(', '))] : null, el('button', { onclick: () => this.closeModal() }, 'Close')]);
  }
  openRecap(kind) {
    const S = this.S, chart = el('canvas', { width: 620, height: 150 });
    this.chart(chart, S.history);
    const veterans = [...S.wicks].sort((a, b) => a.born - b.born).slice(0, 5).map(w => w.name);
    const story = [chart, el('h3', {}, 'Turning points'), el('div', {}, S.turns.slice(-12).map(t => el('p', {}, 'Day ' + t.day + ' — ' + t.msg))), el('p', {}, 'Those who were there longest: ' + (veterans.join(', ') || 'nobody')), S.lostWicks.length ? el('p', {}, 'Remembered: ' + S.lostWicks.slice(-12).join(', ')) : null, el('p', {}, `${S.day} days · ${(S.t / 3600).toFixed(1)} hours · ${Object.keys(S.tech).length} lessons · ${Object.keys(S.found).length} discoveries · ${S.stats.crises} troubles weathered`)];
    if (kind === 'loss') {
      this.modal([el('h1', {}, S.lost.name), el('p', {}, S.lost.text), el('p', {}, el('b', {}, 'Why: '), S.lost.cause), story, el('div', { class: 'row' }, this.app.checkpoints().map(c => el('button', { onclick: () => this.app.loadKey(c.key) }, 'Return to dawn of day ' + c.day)), el('button', { onclick: () => this.app.newGame() }, 'A new valley'), el('button', { onclick: () => this.app.showTitle() }, 'Title'))], { sticky: true });
    } else {
      const e = ENDINGS[S.won.ending];
      this.modal([el('h1', {}, e.name), el('p', {}, e.text), el('p', {}, el('i', {}, 'Why did the sun sink? The Sun-Keepers had caught its light, night after night, to keep themselves safe. Every bottle they filled, it fell a little. You gave it back what you had — not by hoarding it, but by burning it together.')), story, el('h3', {}, 'GLOAMTIDE'), el('p', {}, 'A game of wax, lamplight and logistics. Design, code, art, sound and words made for this valley.'), el('div', { class: 'row' }, el('button', { onclick: () => { this.cmd({ type: 'continue' }); this.closeModal(); } }, 'Stay in the valley'), el('button', { onclick: () => this.app.newGameDialog() }, 'Again, under harder stars'), el('button', { onclick: () => this.app.showTitle() }, 'Title'))], { sticky: true });
    }
  }
}
