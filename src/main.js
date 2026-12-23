// The shell: loop, input, saves. The simulation is pure; everything the player does goes through command().
import { newGame, deserialize, command, serialize, step, K } from './sim/sim.js';
import { BUILDINGS } from './data/buildings.js';
import { BARKS } from './data/world.js';
import { N, idx, NODE, T } from './sim/map.js';
import { canPlace, phase, season, tidePeak } from './sim/core.js';
import { Renderer } from './render/renderer.js';
import { Audio } from './audio/audio.js';
import { UI, el } from './ui/ui.js';

const store = {
  get(k) { try { return localStorage.getItem('gloamtide.' + k); } catch { return this.mem[k] ?? null; } },
  set(k, v) { try { localStorage.setItem('gloamtide.' + k, v); return true; } catch { this.mem[k] = v; return false; } },
  del(k) { try { localStorage.removeItem('gloamtide.' + k); } catch { delete this.mem[k]; } },
  mem: {},
};
const DEFAULT_KEYS = { pause: 'Space', faster: 'KeyF', build: 'KeyB', tech: 'KeyT', ledger: 'KeyL', tide: 'KeyV', codex: 'KeyG', home: 'KeyH', idle: 'Tab', demolish: 'Delete', up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', turnL: 'KeyQ', turnR: 'KeyE', undo: 'KeyZ' };
const KEY_NAMES = { pause: 'Pause', faster: 'Cycle speed', build: 'Build menu', tech: 'Study', ledger: 'Town Book', tide: 'Tide line', codex: 'Codex', home: 'Go to Hearth', idle: 'Next free Wick', demolish: 'Remove building', up: 'Camera up', down: 'Camera down', left: 'Camera left', right: 'Camera right', turnL: 'Turn left', turnR: 'Turn right', undo: 'Undo (with Ctrl)' };

class App {
  constructor() {
    this.canvas = document.getElementById('world');
    this.settings = { quality: 'auto', ui: 1, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, cb: false, captions: false, edge: false, trackpad: false, pressure: 1, keys: { ...DEFAULT_KEYS }, vol: {}, ...JSON.parse(store.get('settings') || '{}') };
    this.settings.keys = { ...DEFAULT_KEYS, ...this.settings.keys };
    this.renderer = new Renderer(this.canvas);
    this.audio = new Audio();
    Object.assign(this.audio.vol, this.settings.vol);
    this.speed = 1; this.acc = 0; this.keys = new Set(); this.groups = {}; this.says = new Map(); this.undoStack = []; this.rateHist = []; this.selected = new Set(); this.showTide = false;
    this.ui = new UI(this);
    this.audio.caption = (t) => this.ui.caption(t);
    this.applySettings();
    this.bind();
    // a living valley behind the title
    const slot = this.latestSave();
    this.load(slot ? slot.data : null, slot ? null : 1 + Math.floor(Math.random() * 1e6));
    this.showTitle();
    this.lastT = performance.now();
    requestAnimationFrame((t) => this.frame(t));
    window.gloamtide = this; // for bug reports and automated smoke tests
    // a republished page reloads: carry the valley across
    const hot = window.claude?.hot;
    hot?.snapshot?.(() => { const playing = !this.titleOpen && !this.ended; if (playing) this.save(); return { playing }; });
    const resume = (d) => { if (d?.playing) this.loadKey('auto'); };
    if (hot?.ready) hot.ready(resume); else resume(hot?.data);
  }

  // ---------------------------------------------------------------- game lifecycle
  load(data, seed, opts) {
    this.S = data ? deserialize(data) : newGame(seed, opts || { pressure: this.settings.pressure });
    this.acc = 0; this.undoStack = []; this.rateHist = []; this.says.clear(); this.selected.clear(); this.groups = {}; this.ghost = null; this.ghostType = null; this.ended = false; this.lastSave = performance.now(); this.lastDay = this.S.day;
    this.renderer.setGame(this.S);
    this.ui.reset();
    // returning to a town: the interface it had earned is already there
    if (data) { this.ui.quietReveal = true; this.speed = 1; }
  }
  newGame(opts, seed) {
    this.ui.closeModal(); this.titleOpen = false; document.getElementById('title')?.remove();
    this.load(null, seed ?? 1 + Math.floor(Math.random() * 1e6), { pressure: this.settings.pressure, mutators: [], ...opts });
    this.speed = 1; this.audio.start();
  }
  newGameDialog() {
    const picks = new Set();
    let pressure = this.settings.pressure;
    const seed = el('input', { placeholder: 'random', size: 10 });
    const m = [['deep', 'Deep Tides', 'The night rises higher.'], ['restless', 'Restless Sky', 'Troubles come closer together.'], ['meagre', 'Meagre Earth', 'Everything gathered comes slower.']];
    const press = el('select', { onchange: (e) => (pressure = Number(e.target.value)) }, [[0.6, 'Gentle'], [1, 'As intended'], [1.3, 'Harsh']].map(([v, l]) => el('option', { value: v, selected: v === pressure }, l)));
    this.ui.modal([el('h2', {}, 'A new valley'), el('label', { class: 'set' }, 'Pressure', press), el('label', { class: 'set' }, 'Valley number', seed), m.map(([id, name, desc]) => el('label', { class: 'set' }, el('input', { type: 'checkbox', onchange: (e) => (e.target.checked ? picks.add(id) : picks.delete(id)) }), el('b', {}, name), ' ' + desc)), el('div', { class: 'row' }, el('button', { onclick: () => this.newGame({ pressure, mutators: [...picks] }, seed.value ? Number(seed.value) || hashStr(seed.value) : undefined) }, 'Begin'), el('button', { onclick: () => this.ui.closeModal() }, 'Back'))]);
  }
  saveData() { return JSON.stringify({ day: this.S.day, when: Date.now(), state: serialize(this.S) }); }
  save(key) {
    if (!this.S || this.S.lost || this.titleOpen) return false;
    this.lastSave = performance.now();
    const data = this.saveData();
    const k = key || 'auto';
    if (store.set(k, data)) return true;
    for (const old of ['cp0', 'cp1', 'cp2']) store.del(old); // full disk: the live save matters most
    return store.set(k, data);
  }
  checkpoints() {
    return ['cp0', 'cp1', 'cp2'].map(key => { const s = store.get(key); return s ? { key, ...JSON.parse(s) } : null; }).filter(c => c && (!this.S.lost || c.day < this.S.day)).sort((a, b) => a.day - b.day);
  }
  latestSave() {
    let best = null;
    for (const k of ['auto', 'slot1', 'slot2', 'slot3']) { const s = store.get(k); if (!s) continue; try { const d = JSON.parse(s); if (!best || d.when > best.when) best = { key: k, day: d.day, when: d.when, data: d.state }; } catch { /* a torn save is skipped, the others remain */ } }
    return best;
  }
  loadKey(key) {
    const s = store.get(key);
    if (!s) return false;
    try {
      this.ui.closeModal(); this.titleOpen = false; document.getElementById('title')?.remove();
      this.load(JSON.parse(s).state);
      this.audio.start();
      return true;
    } catch (e) { this.ui.modal([el('h2', {}, 'That save could not be read'), el('p', {}, String(e.message || e)), el('button', { onclick: () => this.showTitle() }, 'Back')]); return false; }
  }
  slotsDialog(saving) {
    const rows = ['auto', 'slot1', 'slot2', 'slot3'].map((k, i) => {
      const s = store.get(k), d = s && JSON.parse(s);
      return el('div', { class: 'slot' }, el('b', {}, i ? 'Slot ' + i : 'Autosave'), el('span', {}, d ? 'Day ' + d.day + ' · ' + new Date(d.when).toLocaleString() : 'empty'),
        saving && i ? el('button', { onclick: () => { this.save(k); this.slotsDialog(true); } }, 'Save here') : null,
        !saving && d ? el('button', { onclick: () => this.loadKey(k) }, 'Load') : null);
    });
    const file = el('input', { type: 'file', accept: '.json,application/json', onchange: async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { const d = JSON.parse(await f.text()); deserialize(d.state); store.set('auto', JSON.stringify({ ...d, when: Date.now() })); this.loadKey('auto'); } catch (err) { this.ui.modal([el('h2', {}, 'That file is not a Gloamtide save'), el('p', {}, String(err.message)), el('button', { onclick: () => this.slotsDialog(false) }, 'Back')]); }
    } });
    // hosted pages block downloads, so a save can also travel as text
    const text = el('textarea', { rows: 3, 'aria-label': 'Save text', placeholder: saving ? '' : 'Or paste a copied save here' });
    const useText = () => { try { const d = JSON.parse(text.value); deserialize(d.state); store.set('auto', JSON.stringify({ ...d, when: Date.now() })); this.loadKey('auto'); } catch (err) { text.value = ''; text.placeholder = 'That was not a Gloamtide save.'; } };
    const travel = saving
      ? [el('button', { onclick: async (e) => { text.value = this.saveData(); text.select(); try { await navigator.clipboard.writeText(text.value); e.target.textContent = 'Copied'; } catch { e.target.textContent = 'Press Ctrl+C to copy'; } } }, 'Copy save as text'), text]
      : [text, el('button', { onclick: useText }, 'Load pasted save')];
    this.ui.modal([el('h2', {}, saving ? 'Save' : 'Load'), rows, travel, saving ? el('button', { onclick: () => { const a = el('a', { href: URL.createObjectURL(new Blob([this.saveData()], { type: 'application/json' })), download: 'gloamtide-day' + this.S.day + '.json' }); document.body.append(a); a.click(); a.remove(); } }, 'Export to a file') : el('label', { class: 'set' }, 'Import a file', file), el('button', { onclick: () => (this.titleOpen ? this.showTitle() : this.pauseMenu()) }, 'Back')]);
  }
  showTitle() {
    this.ui.closeModal(); this.ui.closeTech(); this.cancelPlace(); this.ui.select(null);
    document.getElementById('title')?.remove();
    this.titleOpen = true;
    const slot = this.latestSave();
    const begin = () => { if (slot) this.newGameDialog(); else { this.titleOpen = false; t.remove(); this.speed = 1; this.audio.start(); this.audio.play('dawn'); this.lastSave = performance.now(); } };
    const t = el('div', { id: 'title', class: 'modal' }, el('div', { class: 'box' },
      el('h1', {}, 'GLOAMTIDE'), el('p', {}, 'Night rises like a flood. Keep your candle-folk above it.'),
      slot ? el('button', { onclick: () => this.loadKey(slot.key) }, 'Continue · day ' + slot.day) : null,
      el('button', { onclick: begin }, slot ? 'New valley' : 'Light the Hearth'),
      el('button', { onclick: () => this.slotsDialog(false) }, 'Load'),
      el('button', { onclick: () => this.settingsDialog() }, 'Settings'),
      el('button', { onclick: () => this.helpDialog() }, 'Controls & credits')));
    document.body.append(t);
  }
  pauseMenu() {
    this.ui.modal([el('h2', {}, 'Paused'), el('button', { onclick: () => this.ui.closeModal() }, 'Return to the valley'), el('button', { onclick: () => this.slotsDialog(true) }, 'Save'), el('button', { onclick: () => this.slotsDialog(false) }, 'Load'), el('button', { onclick: () => this.settingsDialog() }, 'Settings'), el('button', { onclick: () => this.ui.openCodex() }, 'Codex'), el('button', { onclick: () => this.helpDialog() }, 'Controls & credits'), el('button', { onclick: () => { this.save(); this.showTitle(); } }, 'Save and leave to title')]);
  }
  helpDialog() {
    const k = this.settings.keys, n = (c) => c.replace('Key', '').replace('Digit', '');
    this.ui.modal([el('h2', {}, 'Controls'), el('p', {}, 'Left click: choose or gather. Drag: select Wicks. Right click: send the selected. Move the view: WASD, arrows or right drag. Turn it: Q and E, or drag with the middle button (Alt + drag on a trackpad). Wheel: zoom toward the pointer. Trackpad: two fingers move, pinch zooms (turn on Trackpad mode in Settings if scrolling zooms instead).'), el('p', {}, 'The night puts candles out: one caught in the dark has a moment to get to light, then dies. Each day every candle walks home to be rewicked, so build homes near work. Waystones out in the wilds hide lost arts for the Study. The Town Book (L) holds the Ledger and Candlytics.'), el('p', {}, 'Shift keeps placing buildings. Ctrl+1–9 makes a group, 1–9 recalls it. Esc cancels, then opens the menu.'), el('div', { class: 'row' }, Object.entries(KEY_NAMES).map(([a, label]) => el('span', {}, el('kbd', {}, n(k[a])), ' ' + label + '  '))), el('h3', {}, 'Credits'), el('p', {}, 'GLOAMTIDE: an original game. Every shape, sound, word and note is generated by its own code; it uses no third-party art, audio or runtime libraries.'), el('button', { onclick: () => this.ui.closeModal() }, 'Close')]);
  }
  settingsDialog() {
    const s = this.settings;
    const row = (label, input) => el('label', { class: 'set' }, label, input);
    const range = (label, get, set, min = 0, max = 1, stp = 0.05) => row(label, el('input', { type: 'range', min, max, step: stp, value: get(), oninput: (e) => { set(Number(e.target.value)); this.applySettings(); } }));
    const check = (label, key) => row(label, el('input', { type: 'checkbox', checked: s[key] ? '' : undefined, onchange: (e) => { s[key] = e.target.checked; this.applySettings(); } }));
    const select = (label, key, opts) => row(label, el('select', { onchange: (e) => { s[key] = isNaN(Number(e.target.value)) ? e.target.value : Number(e.target.value); if (key === 'pressure' && this.S) this.S.opts.pressure = s[key]; this.applySettings(); } }, opts.map(([v, l]) => el('option', { value: v, selected: String(v) === String(s[key]) ? '' : undefined }, l))));
    const bind = el('div', { class: 'row' }, Object.entries(KEY_NAMES).map(([a, label]) => el('button', { onclick: (e) => { const b = e.currentTarget; b.textContent = label + ': press a key'; const on = (ev) => { ev.preventDefault(); ev.stopPropagation(); removeEventListener('keydown', on, true); if (ev.code !== 'Escape') s.keys[a] = ev.code; this.applySettings(); b.textContent = label + ': ' + s.keys[a].replace('Key', ''); }; addEventListener('keydown', on, true); } }, label + ': ' + s.keys[a].replace('Key', ''))));
    this.ui.modal([el('h2', {}, 'Settings'),
      range('Master volume', () => this.audio.vol.master, (v) => (this.audio.vol.master = v)),
      range('Music', () => this.audio.vol.music, (v) => (this.audio.vol.music = v)),
      range('Sound effects', () => this.audio.vol.sfx, (v) => (this.audio.vol.sfx = v)),
      range('Ambience', () => this.audio.vol.amb, (v) => (this.audio.vol.amb = v)),
      select('Picture quality', 'quality', [['auto', 'Adapt to this machine'], ['high', 'High'], ['low', 'Low']]),
      select('Pressure from the world', 'pressure', [[0.6, 'Gentle'], [1, 'As intended'], [1.3, 'Harsh']]),
      range('Interface size', () => s.ui, (v) => (s.ui = v), 0.85, 1.5, 0.05),
      check('Sound captions', 'captions'), check('Reduced motion', 'reduced'), check('Colour-blind safe signals', 'cb'), check('Move view at screen edges', 'edge'), check('Trackpad mode', 'trackpad'), check('Show frame times', 'meter'),
      el('h3', {}, 'Keys'), bind, el('button', { onclick: () => (this.titleOpen ? this.ui.closeModal() : this.pauseMenu()) }, 'Done')]);
  }
  applySettings() {
    const s = this.settings, R = this.renderer;
    document.documentElement.style.setProperty('--ui', s.ui);
    document.body.classList.toggle('cb', s.cb); document.body.classList.toggle('calm', s.reduced);
    R.reducedMotion = s.reduced;
    if (s.quality === 'low') { R.scale = R.maxScale = 0.6; R.shadows = false; } else { R.maxScale = 1; if (s.quality === 'high') { R.scale = 1; R.shadows = true; } }
    this.audio.apply?.();
    s.vol = { ...this.audio.vol };
    store.set('settings', JSON.stringify(s));
  }

  // used by automated tests and screenshots: run the simulation forward without waiting
  advance(seconds) { for (let i = 0; i < seconds / K.dt; i++) { step(this.S); if (this.S.tick % 25 === 0) this.rateHist.push({ t: this.S.t, p: { ...this.S.stats.produced }, s: { ...this.S.x.total } }); } this.rateHist = this.rateHist.slice(-24); }

  // ---------------------------------------------------------------- orders
  cmd(c) {
    const r = command(this.S, c);
    if (!r.ok) { if (r.why) this.flashMsg(r.why); this.audio.play('deny'); }
    else {
      this.audio.play(c.type === 'place' ? 'place' : c.type === 'gather' ? 'note' : 'click', { gap: 0.03 });
      if ((c.type === 'gather' || c.type === 'explore') && r.wick) this.say(r.wick, 'order');
    }
    this.ui.panelSig = null;
    return r;
  }
  say(id, mood) {
    const list = BARKS[{ ok: 'select', explore: 'order', sad: 'dark' }[mood] || mood] || BARKS.order;
    this.says.set(id, { text: list[Math.floor(Math.random() * list.length)], until: performance.now() + 1700 });
    this.audio.voice(id, ['happy', 'sad', 'again'].includes(mood) ? mood : 'ok');
  }
  flashMsg(text) {
    const t = el('div', { class: 'toast s1' }, text);
    this.ui.toasts.prepend(t); setTimeout(() => t.remove(), 2200);
  }
  setSpeed(v) { if (v === 0 && this.speed) this.lastSpeed = this.speed; this.speed = v; }
  togglePause() { this.setSpeed(this.speed ? 0 : this.lastSpeed || 1); }
  onModalClosed() { this.acc = 0; }
  startPlace(type) {
    if (this.ghostType === type) return this.cancelPlace();
    this.ghostType = type; this.ghost = null; this.ui.select(null); this.selected.clear();
    this.updateGhost();
  }
  cancelPlace() { this.ghostType = null; this.ghost = null; this.dragTiles = null; }
  tileAt(x, y) { const p = this.renderer.pick(x, y); return p ? { x: Math.floor(p[0]), y: Math.floor(p[1]), px: p[0], pz: p[1] } : null; }
  anchor(t, d) { return { x: Math.round(t.px - d.size / 2), y: Math.round(t.pz - d.size / 2) }; }
  updateGhost() {
    if (!this.ghostType || !this.mouse) return (this.ghost = null);
    const d = BUILDINGS[this.ghostType], t = this.tileAt(this.mouse.x, this.mouse.y);
    if (!t) return (this.ghost = null);
    const tiles = (this.dragTiles ? [...this.dragTiles.values()] : [this.anchor(t, d)]).map(a => ({ ...a, why: canPlace(this.S, this.ghostType, a.x, a.y) }));
    for (const a of tiles) a.bad = !!a.why;
    this.ghost = { type: this.ghostType, tiles };
  }
  extendDrag(t) {
    const d = BUILDINGS[this.ghostType];
    if (d.size !== 1) return;
    const a = this.anchor(t, d);
    let [x, y] = this.dragLast || [a.x, a.y];
    for (let guard = 0; guard < 200; guard++) { // an unbroken line, no diagonal leaks in a wall
      this.dragTiles.set(x + ',' + y, { x, y });
      if (x === a.x && y === a.y) break;
      if (Math.abs(a.x - x) >= Math.abs(a.y - y)) x += Math.sign(a.x - x); else y += Math.sign(a.y - y);
    }
    this.dragLast = [a.x, a.y];
  }
  commitPlace(keep) {
    const g = this.ghost;
    if (!g) return;
    let placed = 0, why = null;
    for (const t of g.tiles) {
      const r = command(this.S, { type: 'place', b: g.type, x: t.x, y: t.y });
      if (r.ok) { placed++; this.undoStack.push(r.id); this.renderer.burst(t.x + BUILDINGS[g.type].size / 2, this.renderer.ground(t.x + 0.5, t.y + 0.5) + 0.2, t.y + BUILDINGS[g.type].size / 2, [0.85, 0.75, 0.55], 10, { size: 0.09 }); } else why = r.why;
    }
    if (placed) this.audio.play('place'); else { this.audio.play('deny'); if (why) this.flashMsg(why); }
    this.dragTiles = null; this.dragLast = null;
    const d = BUILDINGS[g.type];
    if (placed && !keep && !(d.wall || d.road || d.canal || d.cable || d.bridge || d.light)) { this.cancelPlace(); }
    this.ui.buildSig = null;
  }
  demolish(id) {
    const r = command(this.S, { type: 'demolish', id });
    if (r.ok) { this.audio.play('rustle'); this.ui.select(null); } else this.flashMsg(r.why);
  }
  undo() {
    while (this.undoStack.length) {
      const id = this.undoStack.pop(), b = this.S.x.byId.get(id);
      if (b) { this.demolish(id); return; }
    }
  }
  selectWicks(ids, add) {
    if (!add) this.selected.clear();
    for (const i of ids) this.selected.add(i);
    if (this.selected.size) this.ui.select({ type: 'wicks', ids: this.selected }); else this.ui.select(null);
  }
  focusBuilding(b) {
    this.renderer.camera.goal.x = b.x + b.def.size / 2; this.renderer.camera.goal.z = b.y + b.def.size / 2; this.renderer.camera.goal.dist = Math.min(this.renderer.camera.goal.dist, 16);
    this.renderer.flash('b' + b.id);
    this.ui.select({ type: 'building', id: b.id });
  }
  nextIdle() {
    const idle = this.S.wicks.filter(w => !w.job);
    if (!idle.length) return this.flashMsg('Every Wick has a post');
    const w = idle[(this.idleI = (this.idleI || 0) + 1) % idle.length];
    this.renderer.camera.goal.x = w.x; this.renderer.camera.goal.z = w.y;
    this.selectWicks([w.id]);
  }
  wickAt(x, y) {
    let best = null, bd = 22;
    for (const w of this.S.wicks) {
      const p = this.renderer.prev.get(w.id);
      if (!p || p.y === undefined) continue;
      const [sx, sy, ws] = this.renderer.screen(p.x, p.y + 0.35, p.z);
      const d = Math.hypot(sx - x, sy - y);
      if (ws > 0 && d < bd) bd = d, best = w;
    }
    return best;
  }
  click(x, y, shift) {
    const S = this.S, w = this.wickAt(x, y);
    if (w) {
      const again = this.lastPoke === w.id && performance.now() - this.lastPokeT < 2500;
      this.pokes = again ? this.pokes + 1 : 1; this.lastPoke = w.id; this.lastPokeT = performance.now();
      this.selectWicks([w.id], shift);
      this.say(w.id, this.pokes > 3 ? 'again' : w.morale < 35 || w.flame < 40 ? 'sad' : 'ok');
      return;
    }
    const t = this.tileAt(x, y);
    this.selected.clear();
    if (!t || t.x < 0 || t.y < 0 || t.x >= N || t.y >= N) return this.ui.select(null);
    const i = idx(t.x, t.y);
    if (S.shroud[i]) return this.ui.select(null);
    const b = S.occ[i];
    if (b) { this.renderer.flash('b' + b.id); this.audio.play(b.def.light ? 'clink' : 'store'); return this.ui.select({ type: 'building', id: b.id }); }
    const poi = S.map.pois.find(p => { const px = p.i % N, py = (p.i / N) | 0; return Math.abs(px + 0.5 - t.px) < 1.3 && Math.abs(py + 0.5 - t.pz) < 1.3; });
    if (poi) return this.ui.select({ type: 'poi', id: poi.id });
    if (S.map.node[i] && S.map.amt[i] > 0) {
      this.renderer.flash('n' + i);
      const r = this.cmd({ type: 'gather', i });
      if (this.ui.shown.build || !r.ok) this.ui.select({ type: 'node', i }); else this.ui.select(null);
      return;
    }
    this.ui.select(null);
  }
  order(x, y) {
    const S = this.S, ids = [...this.selected];
    const t = this.tileAt(x, y);
    if (!ids.length || !t || t.x < 0 || t.y < 0 || t.x >= N || t.y >= N) return;
    const i = idx(t.x, t.y), b = S.occ[i];
    const poi = S.map.pois.find(p => !p.found && Math.abs((p.i % N) + 0.5 - t.px) < 1.3 && Math.abs(((p.i / N) | 0) + 0.5 - t.pz) < 1.3);
    let ok = false;
    ids.forEach((id, k) => {
      let r;
      if (poi && k === 0) r = command(S, { type: 'explore', poi: poi.id, wick: id });
      else if (b?.def.slots && b.done) r = command(S, { type: 'assign', wick: id, id: b.id });
      else if (S.map.node[i] && S.map.amt[i] > 0 && !S.shroud[i]) r = command(S, { type: 'gather', i, wick: id });
      else { const g = idx(Math.max(1, Math.min(N - 2, t.x + (k % 3) - (ids.length > 1 ? 1 : 0))), Math.max(1, Math.min(N - 2, t.y + Math.floor(k / 3)))); r = command(S, { type: 'move', wick: id, i: g }); }
      ok ||= r.ok;
    });
    if (ok) { this.say(ids[0], 'order'); this.marker = { x: t.px, z: t.pz, t: 1 }; } else this.audio.play('deny');
  }

  // ---------------------------------------------------------------- input
  bind() {
    const c = this.canvas;
    let down = null;
    this.marquee = el('div', { id: 'marquee', class: 'hidden' });
    document.body.append(this.marquee);
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      if (this.titleOpen) return;
      this.audio.start();
      c.setPointerCapture(e.pointerId);
      // middle drag (or Alt + any drag, for trackpads) turns the view
      down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, b: e.button, moved: false, turn: e.button === 1 || e.altKey };
      if (down.turn) { e.preventDefault(); return; }
      if (e.button === 0 && this.ghostType && BUILDINGS[this.ghostType].size === 1) { const t = this.tileAt(e.clientX, e.clientY); if (t) { this.dragTiles = new Map(); this.dragLast = null; this.extendDrag(t); this.updateGhost(); } }
    });
    c.addEventListener('pointermove', (e) => {
      this.mouse = { x: e.clientX, y: e.clientY };
      if (down) {
        if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) down.moved = true;
        if (down.turn) { this.renderer.camera.goal.yaw -= (e.clientX - down.lx) * 0.008; down.lx = e.clientX; down.ly = e.clientY; return; }
        if (down.moved && down.b === 2) this.renderer.camera.pan(-(e.clientX - down.lx) * 1.1, -(e.clientY - down.ly) * 1.4);
        down.lx = e.clientX; down.ly = e.clientY;
        if (down.b === 0 && down.moved && !this.ghostType) {
          const s = this.marquee.style;
          this.marquee.classList.remove('hidden');
          s.left = Math.min(down.x, e.clientX) + 'px'; s.top = Math.min(down.y, e.clientY) + 'px'; s.width = Math.abs(e.clientX - down.x) + 'px'; s.height = Math.abs(e.clientY - down.y) + 'px';
        }
        if (down.b === 0 && this.dragTiles) { const t = this.tileAt(e.clientX, e.clientY); if (t) this.extendDrag(t); }
      }
      if (this.ghostType) this.updateGhost();
    });
    c.addEventListener('pointerup', (e) => {
      this.marquee.classList.add('hidden');
      const d = down; down = null;
      if (!d || d.turn || this.titleOpen) return;
      if (d.b === 0) {
        if (this.ghostType) { this.mouse = { x: e.clientX, y: e.clientY }; this.updateGhost(); this.commitPlace(e.shiftKey); this.updateGhost(); }
        else if (d.moved) {
          const x0 = Math.min(d.x, e.clientX), x1 = Math.max(d.x, e.clientX), y0 = Math.min(d.y, e.clientY), y1 = Math.max(d.y, e.clientY);
          const ids = this.S.wicks.filter(w => { const p = this.renderer.prev.get(w.id); if (!p || p.y === undefined) return false; const [sx, sy, ws] = this.renderer.screen(p.x, p.y + 0.35, p.z); return ws > 0 && sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1; }).map(w => w.id);
          this.selectWicks(ids, e.shiftKey);
          if (ids.length) this.say(ids[0], 'ok');
        } else this.click(e.clientX, e.clientY, e.shiftKey);
      } else if (d.b === 2 && !d.moved) {
        if (this.ghostType) this.cancelPlace(); else this.order(e.clientX, e.clientY);
      }
    });
    c.addEventListener('pointerleave', () => { this.mouse = null; });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.titleOpen) return;
      const cam = this.renderer.camera;
      const pad = !e.ctrlKey && (this.settings.trackpad || Math.abs(e.deltaX) > 2);
      if (pad) cam.pan(e.deltaX * 1.2, e.deltaY * 1.2);
      else { const p = this.renderer.pick(e.clientX, e.clientY); cam.zoom(Math.exp(Math.max(-0.35, Math.min(0.35, e.deltaY * (e.ctrlKey ? 0.01 : e.deltaMode === 1 ? 0.05 : 0.0015)))), p); }
      if (this.ghostType) this.updateGhost();
    }, { passive: false });
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.save(); this.audio.suspend(); } else { this.audio.resume(); this.lastT = performance.now(); this.acc = 0; } });
    addEventListener('pagehide', () => this.save());
    addEventListener('error', (e) => this.fail(e.error || e.message));
  }
  key(e) {
    if (e.target.closest?.('input,select,textarea')) return;
    const k = this.settings.keys, c = e.code, is = (a) => k[a] === c;
    if (c === 'Escape') {
      if (this.ui.modalEl) { if (!this.ui.modalSticky) this.ui.closeModal(); }
      else if (this.ui.techOpen) this.ui.closeTech();
      else if (this.titleOpen) return;
      else if (this.ghostType) this.cancelPlace();
      else if (this.ui.selection) { this.selected.clear(); this.ui.select(null); }
      else if (!this.ui.build.classList.contains('hidden')) this.ui.toggleBuild(false);
      else this.pauseMenu();
      return;
    }
    if (this.titleOpen) return;
    if (this.ui.modalEl) { if (this.ui.modalEl.id === 'ledgerModal' && is('ledger')) this.ui.closeModal(); return; }
    this.audio.start();
    if ((e.ctrlKey || e.metaKey) && is('undo')) { e.preventDefault(); this.undo(); return; }
    if (c.startsWith('Digit')) {
      const n = c.slice(5);
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.groups[n] = [...this.selected]; if (this.selected.size) this.flashMsg('Group ' + n + ' set'); }
      else if (this.groups[n]?.length) { this.selectWicks(this.groups[n]); const w = this.S.wicks.find(w => this.selected.has(w.id)); if (w && this.lastGroup === n && performance.now() - this.lastGroupT < 500) this.renderer.camera.goal.x = w.x, this.renderer.camera.goal.z = w.y; this.lastGroup = n; this.lastGroupT = performance.now(); }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (is('pause')) { e.preventDefault(); this.togglePause(); }
    else if (is('faster')) this.setSpeed(this.speed >= 4 || !this.speed ? 1 : this.speed * 2);
    else if (is('build')) this.ui.toggleBuild();
    else if (is('tech')) this.ui.toggleTech();
    else if (is('ledger') && this.ui.shown.ledger) this.ui.openBook();
    else if (is('tide') && this.ui.shown.tide) { this.showTide = !this.showTide; this.ui.bTide.classList.toggle('on', this.showTide); }
    else if (is('codex')) this.ui.openCodex();
    else if (is('home')) { const h = this.S.buildings[0]; this.renderer.camera.goal.x = h.x + 1.5; this.renderer.camera.goal.z = h.y + 1.5; }
    else if (is('idle')) { e.preventDefault(); this.nextIdle(); }
    else if (is('demolish') || c === 'Backspace') { if (this.ui.selection?.type === 'building') this.demolish(this.ui.selection.id); }
    else this.keys.add(c);
  }

  // ---------------------------------------------------------------- per frame
  moveCamera(dt) {
    const k = this.settings.keys, has = (a, alt) => this.keys.has(k[a]) || this.keys.has(alt), cam = this.renderer.camera, s = 620 * dt;
    let x = (has('right', 'ArrowRight') ? 1 : 0) - (has('left', 'ArrowLeft') ? 1 : 0), y = (has('down', 'ArrowDown') ? 1 : 0) - (has('up', 'ArrowUp') ? 1 : 0);
    if (this.settings.edge && this.mouse && !this.titleOpen) { if (this.mouse.x < 6) x = -1; if (this.mouse.x > innerWidth - 6) x = 1; if (this.mouse.y < 6) y = -1; if (this.mouse.y > innerHeight - 6) y = 1; }
    if (x || y) cam.pan(x * s, y * s);
    if (has('turnL')) cam.goal.yaw -= dt * 1.8;
    if (has('turnR')) cam.goal.yaw += dt * 1.8;
    if (this.titleOpen && !this.settings.reduced) cam.goal.yaw += dt * 0.025;
  }
  decals(dt) {
    const S = this.S, R = this.renderer, out = [];
    const ring = (x, z, r, col, a = 0.85, n = Math.round(r * 9)) => { for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; out.push({ x: x + Math.cos(t) * r, z: z + Math.sin(t) * r, size: 0.09, col, a, shape: 0 }); } };
    for (const id of this.selected) { const p = R.prev.get(id); if (p) ring(p.x, p.z, 0.36, [0.55, 1, 0.5], 1, 14); }
    const sel = this.ui.selection;
    if (sel?.type === 'building') {
      const b = S.x.byId.get(sel.id);
      if (b) {
        const x = b.x + b.def.size / 2, z = b.y + b.def.size / 2;
        ring(x, z, b.def.size * 0.72, [1, 0.95, 0.6]);
        if (b.def.light) ring(x, z, b.def.light.r, [1, 0.75, 0.3], 0.8);
        if (b.def.power) ring(x, z, b.def.power, [0.5, 0.8, 1], 0.8);
      }
    }
    if (this.ghost) {
      const d = BUILDINGS[this.ghost.type];
      for (const t of this.ghost.tiles) if (this.ghost.tiles.length < 4) { const x = t.x + d.size / 2, z = t.y + d.size / 2; if (d.light) ring(x, z, d.light.r, [1, 0.75, 0.3], 0.8); if (d.power) ring(x, z, d.power, [0.5, 0.8, 1], 0.8); }
    }
    // the tide line: everything tonight's night would take
    if (this.showTide || (this.ghostType && BUILDINGS[this.ghostType].wall)) {
      const cam = R.camera, span = Math.min(30, cam.dist * 0.9 + 6), peak = tidePeak(S);
      for (let y = Math.max(1, (cam.z - span) | 0); y < Math.min(N - 1, cam.z + span); y++) for (let x = Math.max(1, (cam.x - span) | 0); x < Math.min(N - 1, cam.x + span); x++) {
        const i = idx(x, y);
        if (!S.shroud[i] && S.map.height[i] < peak && S.x.light[i] < 0.03 && S.map.type[i] !== T.WATER) out.push({ x: x + 0.5, z: y + 0.5, size: 0.16, col: this.settings.cb ? [0.1, 0.6, 1] : [0.6, 0.35, 1], a: 0.75, shape: 0 });
      }
    }
    if (this.marker) { this.marker.t -= dt * 1.6; if (this.marker.t <= 0) this.marker = null; else ring(this.marker.x, this.marker.z, 0.2 + this.marker.t * 0.5, [0.6, 1, 0.5], this.marker.t, 16); }
    return out;
  }
  onEvent(e) {
    const map = { tech: 'tech', crisis: 'crisis', forecast: 'forecast', death: 'death', discovery: 'discover', warn: 'warn', good: 'note', visitor: 'note', build: 'built' };
    if (map[e.type]) this.audio.play(map[e.type], { gap: 1 });
    if ((e.type === 'death' || (e.type === 'crisis' && e.sev > 2)) && !this.settings.reduced) this.renderer.camera.shake = 0.6;
    if (e.type === 'tech') this.ui.buildSig = null;
  }
  soundscape() {
    const S = this.S, cam = this.renderer.camera, p = phase(S);
    let fire = 0;
    const trades = { saw: 0, metal: 0, glow: 0, food: 0 };
    for (const b of S.buildings) {
      const d = Math.hypot(b.x - cam.x, b.y - cam.z);
      if (d > 20) continue;
      if (b.def.light && b.fueled) fire = Math.max(fire, 1 - d / 20);
      if (b.def.kind === 'work' && b.working > S.tick - 10) { const t = /saw|work|loom|rope|cart/i.test(b.b) ? 'saw' : /smelt|forge|gear|foundry|mason|kiln/i.test(b.b) ? 'metal' : /glow|distil|apothec|press|still/i.test(b.b) ? 'glow' : 'food'; trades[t]++; }
      if (b.working > S.tick - 2 && d < 14 && Math.random() < 0.06 && this.speed) this.audio.play(/saw|wood/i.test(b.b) ? 'chop' : /smelt|forge|gear|mason/i.test(b.b) ? 'clink' : 'rustle', { gap: 0.18, pan: Math.max(-0.8, Math.min(0.8, (b.x - cam.x) / 14)) });
    }
    const crisis = S.dir.active && S.dir.active.day === S.day ? S.dir.active.kind : null;
    this.audio.update({ zoom: cam.dist, gale: crisis === 'gale', winter: season(S) === 3, night: p > K.duskStart + 8, tide: Math.min(1, S.x.level / 6), nearFire: fire, rain: season(S) === 0 && (S.day % 3 === 1), crisis: !!crisis || S.heart < 60, scale: Math.min(1, S.buildings.length / 90), title: this.titleOpen, won: !!S.won, busy: !this.titleOpen, trades, tension: S.despair / 100, rite: S.dawn.stage });
  }
  // the worst frame of the last ten seconds, for checking the frame-rate floor on a real machine
  meter(raw) {
    if (!this.settings.meter) { this.meterEl?.remove(); this.meterEl = null; return; }
    const f = (this.frames ||= []);
    if (raw > 0 && raw < 1000) f.push(raw);
    while (f.length > 600) f.shift();
    if (!this.meterEl) { this.meterEl = el('div', { id: 'meter', class: 'pill' }); document.body.append(this.meterEl); }
    if (f.length % 30 === 0 || !this.meterEl.textContent) { const s = [...f].sort((a, b) => a - b); if (s.length) this.meterEl.textContent = `frame ${s[s.length >> 1].toFixed(1)} ms · worst ${s.at(-1).toFixed(1)} ms · game code ${this.workMs.toFixed(1)} ms`; }
  }
  fail(err) {
    console.error(err);
    if (this.failed) return;
    this.failed = true;
    this.save('auto');
    this.ui.modal([el('h2', {}, 'Something went wrong'), el('p', {}, 'Your valley was saved. Reload the page to carry on.'), el('p', {}, el('small', {}, String(err?.message || err))), el('button', { onclick: () => location.reload() }, 'Reload')], { sticky: true });
  }
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const raw = now - this.lastT;
    this.lastT = now;
    const dt = Math.min(0.1, Math.max(0, raw / 1000));
    const S = this.S;
    const work0 = performance.now();
    const halted = this.titleOpen || this.ui.modalEl || this.ui.techOpen || S.lost || S.won || document.hidden;
    const speed = halted ? 0 : this.speed;
    if (speed) {
      this.acc = Math.min(this.acc + dt * speed, K.dt * 6);
      let p0 = phase(S);
      while (this.acc >= K.dt) {
        this.acc -= K.dt;
        step(S);
        const p = phase(S);
        if (p0 < K.duskStart && p >= K.duskStart) this.audio.play('dusk');
        if (p < p0) this.audio.play('dawn');
        p0 = p;
        if (S.tick % 25 === 0) { this.rateHist.push({ t: S.t, p: { ...S.stats.produced }, s: { ...S.x.total } }); if (this.rateHist.length > 24) this.rateHist.shift(); }
        if (S.day !== this.lastDay && phase(S) > K.dawnEnd) { this.lastDay = S.day; this.save('cp' + (S.day % 3)); this.save(); }
        if (S.lost || S.won) break;
      }
      if (performance.now() - this.lastSave > 45000) this.save();
    }
    if ((S.lost || S.won) && !this.ended && !this.titleOpen) {
      this.ended = true;
      this.ui.closeTech(); this.cancelPlace();
      this.audio.play(S.won ? 'win' : 'lose');
      if (S.won) this.save();
      setTimeout(() => this.S === S && this.ui.openRecap(S.won ? 'win' : 'loss'), 1800);
    }
    this.moveCamera(dt);
    if (this.ghostType && this.mouse && !this.dragTiles) this.updateGhost();
    const view = { speed: speed || 1, selected: this.selected, hoverWick: this.mouse && !this.ghostType && !this.titleOpen ? this.wickAt(this.mouse.x, this.mouse.y)?.id : null, ghost: this.ghost, decals: this.decals(dt) };
    this.renderer.frame(S, this.acc / K.dt, speed ? dt : dt * 0.25, view);
    this.ui.update(now);
    if ((this.sndT = (this.sndT || 0) + 1) % 6 === 0) this.soundscape();
    this.workMs = performance.now() - work0;
    this.meter(raw);
    if (this.settings.quality === 'auto' && raw < 250) this.renderer.adapt(raw);
  }
}
function hashStr(s) { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) || 1; }

try { new App(); } catch (e) {
  console.error(e);
  document.body.append(el('div', { class: 'modal' }, el('div', { class: 'card' }, el('h2', {}, 'GLOAMTIDE could not start'), el('p', {}, String(e.message || e)))));
}
