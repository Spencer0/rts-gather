// Every node changes what the player can do. `pct` marks the few flat-rate upgrades (each breaks a felt bottleneck).
export const BRANCHES = {
  hearth: { name: 'Hearth', color: '#ff9f6b', blurb: 'Food, homes, and the hearts in them.' },
  flame: { name: 'Flame', color: '#ffd23f', blurb: 'Burn brighter.' },
  glow: { name: 'Glow', color: '#5cf2b8', blurb: 'Light that grows.' },
  stone: { name: 'Stone', color: '#b8bfd6', blurb: 'Hold the line.' },
  gear: { name: 'Gear', color: '#e89a62', blurb: 'Let the work move itself.' },
  sky: { name: 'Sky', color: '#8fd4ff', blurb: 'Look up.' },
};
export const TECHS = {};
const WORK = [0, 30, 70, 130, 220, 360];
function T(id, name, branch, tier, req, cost, desc, o = {}) {
  TECHS[id] = { id, name, branch, tier, req, cost, work: WORK[tier], desc, excl: null, pct: false, found: false, ...o };
}
// ---------------- HEARTH
T('composting', 'Midden Lore', 'hearth', 1, [], { timber: 10, reed: 6 }, 'Midden: rot becomes compost for gardens.');
T('cellars', 'Root Cellars', 'hearth', 1, [], { stone: 16, plank: 8 }, 'Cellar: stored food stops rotting.');
T('apiary', 'Moth-Keeping', 'hearth', 1, [], { plank: 12, reed: 8 }, 'Moth-Apiary and Press: nectar, honey, wax.');
T('rationing', 'Rationing', 'hearth', 2, ['cellars'], { plank: 14, mash: 10 }, 'Policy: half rations, at a cost in spirit.');
T('preserving', 'Preserving', 'hearth', 2, ['cellars'], { plank: 16, charcoal: 10 }, 'Larder: preserves that survive winter.');
T('honeycakes', 'Honeycakes', 'hearth', 2, ['apiary'], { brick: 8, honey: 4 }, 'Bakehouse: cheering food that keeps.');
T('brewing', 'Brewing', 'hearth', 2, ['apiary'], { plank: 18, honey: 5 }, 'Brewhouse: mead to mend spirits.');
T('longhouses', 'Longhouses', 'hearth', 2, ['cellars'], { brick: 16, rope: 8, paper: 4 }, 'Longhouse: twelve beds in one.');
T('nightShift', 'Night Shifts', 'hearth', 2, ['candlecraft'], { candle: 12, paper: 4 }, 'Policy: Wicks work at night wherever it is lit.');
T('leaching', 'Leaching', 'hearth', 2, ['composting'], { plank: 14, ash: 12 }, 'Leachery: lye from ash.');
T('hedgeWine', 'Hedge Wine', 'hearth', 3, ['brewing'], { mead: 6, paper: 6 }, 'Mead from berries, no bees needed.');
T('soapmaking', 'Soapboiling', 'hearth', 3, ['leaching', 'apiary'], { lye: 6, wax: 8 }, 'Soapery. Soap in store keeps sickness away.');
T('festival', 'Lantern Festival', 'hearth', 3, ['brewing'], { mead: 8, candle: 20, cloth: 6 }, 'Call a festival: a surge of spirit, and the guttered may relight.');
T('physic', 'Physic', 'hearth', 3, ['apiary', 'glassblowing'], { glass: 8, honey: 8, paper: 8 }, 'Apothecary and Infirmary.');
T('waxBread', 'Waxbread', 'hearth', 3, ['honeycakes'], { wax: 16, cake: 8, ink: 4 }, 'Honeycakes from porridge and wax.');
T('trellis', 'Trellis Gardens', 'hearth', 3, ['composting'], { plank: 30, rope: 14, compost: 6 }, 'Gardens yield half again, and bear a little in winter.');
T('bitters', 'Bitters', 'hearth', 4, ['physic', 'brewing'], { mead: 10, ink: 8, tincture: 4 }, 'Tincture from mead and ash, no glowcaps.');
T('lampmothers', 'The Lampmothers', 'hearth', 3, ['brewing'], { candle: 30, cloth: 12, cake: 10 }, 'CREED: comfort. No despair near their House; dipping is cheaper.', { excl: 'creed' });
// ---------------- FLAME
T('charring', 'Charring', 'flame', 1, [], { timber: 16, stone: 6 }, 'Kiln: charcoal.');
T('candlecraft', 'Candlecraft', 'flame', 1, [], { plank: 8, wax: 4 }, 'Candles and Candle Posts.');
T('cordage', 'Cordage', 'gear', 1, [], { reed: 12, plank: 6 }, 'Ropewalk: wickcord.');
T('weaving', 'Weaving', 'gear', 2, ['cordage'], { rope: 8, plank: 12 }, 'Loom: cloth.');
T('warmth', 'Chimneys', 'flame', 2, ['charring'], { stone: 30, brick: 8 }, 'Homes need half the winter fuel.', { pct: true });
T('wickTrim', 'Wick Trimming', 'flame', 2, ['candlecraft'], { rope: 12, candle: 10 }, 'All lights burn a third less fuel.', { pct: true });
T('lampOil', 'Lamp Oil', 'flame', 2, ['candlecraft'], { plank: 14, wax: 8, rope: 6 }, 'Press oil from berries. Oil Lamps.');
T('peatCutting', 'Peat Cutting', 'flame', 2, ['charring'], { plank: 18, rope: 8 }, 'Peat Cutter: a slow, hot fuel.');
T('glassblowing', 'Glassblowing', 'flame', 2, ['charring', 'brickwork'], { brick: 14, charcoal: 14 }, 'Sand Sifter and Glassworks.');
T('peatFiring', 'Peat Firing', 'flame', 3, ['peatCutting'], { peat: 16, brick: 14, paper: 4 }, 'Char and smelt with peat.');
T('deepPress', 'Deep Press', 'flame', 3, ['lampOil', 'peatCutting'], { peat: 16, rope: 10, paper: 6 }, 'Lamp oil from peat.');
T('earthwax', 'Earth Wax', 'flame', 3, ['peatCutting'], { peat: 30, lye: 6 }, 'Mineral wax: candles and Wicks without berries.');
T('potashGlass', 'Potash Glass', 'flame', 3, ['glassblowing'], { glass: 10, ash: 20, paper: 6 }, 'Glass that swallows ash.');
T('stormLanterns', 'Storm Lanterns', 'flame', 3, ['glassblowing', 'candlecraft'], { glass: 12, candle: 20 }, 'Gales can no longer snuff your lights.');
T('lighthouses', 'Lighthouses', 'flame', 3, ['lampOil', 'glassblowing'], { glass: 10, oil: 10, mortar: 12 }, 'Lighthouse: one great beam.');
T('flarestacks', 'Flarestacks', 'flame', 3, ['glassblowing'], { brick: 30, glass: 8 }, 'Kilns, smelters and glassworks throw light while working.');
T('hotKilns', 'Hot Kilns', 'flame', 3, ['brickwork', 'charring'], { brick: 24, charcoal: 16, paper: 4 }, 'Brick from charcoal: faster, more.');
T('everflame', 'The Everflame', 'flame', 3, ['lampOil'], { brick: 30, oil: 8, charcoal: 30 }, 'DOCTRINE: burn. A roaring beacon that eats any fuel.', { excl: 'light' });
T('sunforge', 'Sunforge', 'flame', 5, ['lighthouses', 'hotKilns', 'bottledSun'], { copper: 30, glass: 30, tool: 20 }, 'CAPSTONE: fire so hard it sets into sunshard.', { capstone: true });
// ---------------- GLOW
T('grottos', 'Cap Grottos', 'glow', 1, [], { plank: 14, stone: 12 }, 'Cap Grotto: farm glowcaps.');
T('capStew', 'Cap Cookery', 'glow', 2, ['grottos'], { glowcap: 12, plank: 10 }, 'Porridge, preserves and ink from glowcaps.');
T('sporelore', 'Spore Lore', 'glow', 2, ['grottos', 'composting'], { glowcap: 14, rot: 6 }, 'Sporery: breed spawn.');
T('mothsilk', 'Mothsilk', 'glow', 2, ['grottos'], { glowcap: 10, cloth: 6 }, 'Mothery: silk.');
T('mothLures', 'Moth Lures', 'glow', 2, ['apiary'], { plank: 16, candle: 6 }, 'Lures pull mothblight off your stores.');
T('glowjelly', 'Glowjelly', 'glow', 2, ['sporelore'], { brick: 10, glowcap: 12 }, 'Jelly Vat: cold, living light.');
T('glowLamps', 'Glow Lamps', 'glow', 2, ['glowjelly', 'glassblowing'], { glass: 6, jelly: 6 }, 'Lamps no gale can touch.');
T('capOil', 'Cap Oil', 'glow', 2, ['sporelore'], { glowcap: 18, rope: 8 }, 'Oil from glowcaps, with spawn left over.');
T('silkCord', 'Silk Cord', 'glow', 3, ['mothsilk'], { silk: 8, paper: 6 }, 'Silk into wickcord and cloth.');
T('sweetMoths', 'Sweet Moths', 'glow', 3, ['mothsilk', 'apiary'], { silk: 6, honey: 8 }, 'Silk from nectar and compost.');
T('rotFeeders', 'Rot Feeders', 'glow', 3, ['glowjelly'], { jelly: 10, compost: 10, ink: 4 }, 'Glowjelly that eats rot.');
T('gloamFarming', 'Night Gardens', 'glow', 3, ['sporelore'], { jelly: 8, cloth: 8 }, 'Cap Grottos keep working beneath the night, and yield double there.');
T('glowblood', 'Glowblood', 'glow', 3, ['glowjelly'], { jelly: 16, tincture: 4 }, 'Wicks gutter far more slowly in the dark.');
T('cleanBreath', 'Clean Breath', 'glow', 3, ['glowjelly', 'liftBreath'], { jelly: 14, copper: 8 }, 'Lift-breath from jelly, with no rot.');
T('moonmoss', 'Moonmoss', 'glow', 3, ['glowjelly'], { jelly: 12, compost: 16, silk: 6 }, 'DOCTRINE: grow. Living light beds that ask for nothing.', { excl: 'light' });
T('coldSun', 'Cold Sun', 'glow', 4, ['glowjelly', 'bottledSun'], { jelly: 20, lens: 8, silk: 10 }, 'Bottle sunlight without sunshards.');
T('mothertree', 'Mothertree', 'glow', 5, ['glowblood', 'sweetMoths'], { jelly: 30, silk: 24, tincture: 10 }, 'CAPSTONE: a living lamp as wide as a village.', { capstone: true });
// ---------------- STONE
T('roads', 'Cobbled Paths', 'stone', 1, [], { stone: 14 }, 'Paths: faster walking and hauling.');
T('clayDig', 'Clay Digging', 'stone', 1, [], { timber: 12, plank: 6 }, 'Clay Pit.');
T('surveying', 'Surveying', 'stone', 1, [], { plank: 10, stone: 10 }, 'See node reserves, and tonight\'s tide line before it comes.');
T('cisterns', 'Cisterns', 'stone', 2, ['mortar'], { brick: 12, mortar: 8 }, 'Cistern: store water, catch rain.');
T('brickwork', 'Brickwork', 'stone', 2, ['clayDig', 'charring'], { clay: 12, plank: 12 }, 'Fire brick in the Kiln.');
T('mortar', 'Mortar', 'stone', 2, ['clayDig'], { clay: 10, stone: 16 }, 'Mortar Pit.');
T('masonry', 'Night Walls', 'stone', 2, ['roads'], { stone: 30, plank: 10 }, 'Wall the night out.');
T('bridges', 'Bridges', 'stone', 2, ['roads'], { plank: 20, rope: 6 }, 'Cross the water.');
T('windbreaks', 'Windbreaks', 'stone', 2, ['roads'], { plank: 20, rope: 8 }, 'Shelter flames from gales.');
T('delving', 'Deep Delving', 'stone', 2, ['clayDig', 'cordage'], { plank: 20, rope: 10, stone: 20 }, 'Deep Mine: verdigris.');
T('smelting', 'Smelting', 'stone', 2, ['delving', 'brickwork'], { brick: 20, charcoal: 16 }, 'Smelter: copper.');
T('sluices', 'Sluice Gates', 'stone', 3, ['masonry', 'smelting'], { copper: 8, plank: 20 }, 'Gates in your walls.');
T('deepQuarry', 'Deep Quarries', 'stone', 3, ['delving', 'toolmaking'], { tool: 12, rope: 14, paper: 6 }, 'Quarries, clay, sand and peat never run out.');
T('duskstone', 'Duskstone', 'stone', 3, ['mortar', 'smelting'], { mortar: 20, slag: 10, gear: 4 }, 'Duskstone Yard: slag made strong.');
T('leanMix', 'Lean Mix', 'stone', 4, ['duskstone'], { concrete: 14, ink: 8 }, 'Duskstone without slag.');
T('greatWall', 'The Great Wall', 'stone', 3, ['masonry', 'duskstone'], { concrete: 16, gear: 6, paper: 8 }, 'CREED: hold. Ramparts the night rarely tops.', { excl: 'ground' });
T('stilts', 'Stilt-Folk', 'stone', 3, ['masonry', 'weaving'], { plank: 60, rope: 30, cloth: 10 }, 'CREED: rise. Buildings stand on stilts and keep working in shallow night.', { excl: 'ground' });
T('bastion', 'Bastion', 'stone', 5, ['deepQuarry', 'duskstone'], { concrete: 40, tool: 20, soap: 10 }, 'CAPSTONE: every wall stands two hands taller.', { capstone: true });
// ---------------- GEAR
T('carryFrames', 'Carry Frames', 'gear', 1, [], { timber: 14, reed: 8 }, 'Wicks carry half again as much.', { pct: true });
T('wayposts', 'Wayposts', 'gear', 1, [], { plank: 12, stone: 8 }, 'Tiny relay stores to shorten long hauls.');
T('priorities', 'Tally Sticks', 'gear', 1, [], { plank: 8, timber: 8 }, 'Set building priority, and pause at will.');
T('standingOrders', 'Standing Orders', 'gear', 2, ['priorities', 'papermaking'], { paper: 8, plank: 10 }, 'Workshops keep N in stock, then rest, and pick recipes by need.');
T('blueprints', 'Blueprints', 'gear', 2, ['papermaking'], { paper: 10, plank: 16 }, 'Stamp copies of a group of buildings.');
T('handcarts', 'Handcarts', 'gear', 2, ['carryFrames', 'roads'], { plank: 22, rope: 10 }, 'Haulers carry double on paths.');
T('toolUse', 'Hafted Tools', 'gear', 2, ['priorities'], { plank: 16, stone: 16 }, 'Gatherers spend tools to work half again as fast.');
T('toolmaking', 'Toolsmithing', 'gear', 2, ['toolUse'], { plank: 20, stone: 20 }, 'Toolsmith.');
T('fineSaws', 'Fine Saws', 'gear', 2, ['toolmaking'], { tool: 8, paper: 4 }, 'Three planks where there were two.');
T('wireDrawing', 'Wire Drawing', 'gear', 2, ['smelting'], { copper: 6, brick: 10 }, 'Wire Draw.');
T('gearwrights', 'Gearwrights', 'gear', 2, ['smelting'], { copper: 8, plank: 20 }, 'Gearwright.');
T('copperTools', 'Copper Tools', 'gear', 3, ['toolmaking', 'smelting'], { copper: 12, paper: 6 }, 'Three tools for the price of one.');
T('slagCasting', 'Slag Casting', 'gear', 3, ['gearwrights'], { slag: 24, brick: 12, paper: 6 }, 'Gears from the slag heap.');
T('springs', 'Mainsprings', 'gear', 3, ['wireDrawing', 'toolmaking'], { wire: 10, tool: 10, ink: 4 }, 'Coilery.');
T('windSails', 'Wind Sails', 'gear', 3, ['gearwrights', 'sailmaking'], { gear: 8, sail: 4 }, 'POWER: free, fickle wind drives your workshops.', { excl: 'power' });
T('boilers', 'Boilers', 'gear', 3, ['gearwrights', 'peatFiring'], { gear: 8, copper: 14, brick: 20 }, 'POWER: steady, hungry steam drives your workshops.', { excl: 'power' });
T('cableways', 'Cableways', 'gear', 3, ['gearwrights', 'cordage'], { gear: 6, rope: 30, paper: 8 }, 'CARRY: masts hand goods to each other, overland.', { excl: 'carry' });
T('canals', 'Canals', 'gear', 3, ['mortar', 'handcarts'], { mortar: 20, plank: 30, rope: 10 }, 'CARRY: cheap channels and barge docks.', { excl: 'carry' });
T('tinkers', "The Tinkers' Creed", 'gear', 3, ['springs'], { gear: 16, spring: 8, oil: 10 }, 'CREED: build. Cogheart automata work and never eat.', { excl: 'creed' });
T('orrery', 'Great Orrery', 'gear', 5, ['springs', 'copperTools'], { gear: 36, spring: 16, ink: 16 }, 'CAPSTONE: one engine drives the whole valley.', { capstone: true });
// ---------------- SKY
T('weathervane', 'Weathervanes', 'sky', 1, [], { plank: 8, timber: 10 }, 'Forecast reaches further and lies less.');
T('wayfinding', 'Wayfinding', 'sky', 1, [], { plank: 10, reed: 8 }, 'Scouts walk faster and see wider.');
T('papermaking', 'Papermaking', 'sky', 1, [], { plank: 16, reed: 14 }, 'Paper Mill.');
T('inkmaking', 'Inkmaking', 'sky', 2, ['papermaking', 'charring'], { paper: 8, charcoal: 8 }, 'Inkworks.');
T('kites', 'Signal Kites', 'sky', 2, ['weaving'], { cloth: 6, rope: 8 }, 'Kite Post lifts the shroud.');
T('bells', 'Bell Towers', 'sky', 2, ['smelting'], { copper: 8, brick: 12 }, 'Ring Wicks home to the light.');
T('sailmaking', 'Sailmaking', 'sky', 2, ['weaving'], { cloth: 10, rope: 10 }, 'Sail Loft.');
T('shardDelving', 'Shard Delving', 'sky', 2, ['delving', 'toolmaking'], { tool: 8, brick: 16, paper: 6, preserve: 6 }, 'Shard Dig: fallen sunlight.');
T('lyePulp', 'Lye Pulp', 'sky', 3, ['papermaking', 'leaching'], { lye: 8, paper: 14 }, 'Paper from timber, three at a time.');
T('verdigrisInk', 'Verdigris Ink', 'sky', 3, ['inkmaking', 'delving'], { ink: 8, ore: 12 }, 'Green ink from the ore itself, three at a time.');
T('almanac', 'The Almanac', 'sky', 3, ['weathervane', 'inkmaking'], { paper: 16, ink: 12 }, 'Read the next two troubles before they come.');
T('lenscraft', 'Lenscraft', 'sky', 3, ['glassblowing', 'smelting'], { glass: 12, copper: 8, ink: 6 }, 'Lensworks.');
T('liftBreath', 'Lift-Breath', 'sky', 3, ['peatCutting', 'smelting'], { peat: 20, copper: 10, paper: 8 }, 'Breathworks.');
T('bottledSun', 'Bottled Sun', 'sky', 3, ['glassblowing', 'shardDelving'], { glass: 14, sunshard: 4, ink: 8 }, 'Sun Bottler.');
T('sunlamps', 'Sun Lamps', 'sky', 3, ['bottledSun'], { sunbottle: 4, copper: 10 }, 'Lamps that burn for a week.');
T('prismatics', 'Prismatics', 'sky', 4, ['lenscraft', 'shardDelving', 'wireDrawing'], { lens: 8, wire: 16, ink: 10 }, 'Prismery.');
T('beacons', 'Prism Beacons', 'sky', 4, ['prismatics', 'duskstone'], { prism: 3, concrete: 16, gear: 8 }, 'A beacon that needs no fuel.');
T('balloons', 'Lantern Balloons', 'sky', 4, ['liftBreath', 'sailmaking'], { sail: 6, gas: 6, rope: 20 }, 'Floating, lit stores the night can never reach.');
T('skyhook', 'Skyhook', 'sky', 5, ['balloons', 'lenscraft'], { sail: 14, gas: 14, lens: 10 }, 'CAPSTONE: hang a small moon over the town.', { capstone: true });
// ---------------- the last lesson
T('dawnwell', 'The Dawnwell', 'sky', 5, [], { paper: 40, ink: 20, lens: 8, concrete: 20 }, 'Give the sun a way home.', { anyCap: 2 });

// ---------------- LOST ARTS: each can only be studied once its waystone has been found out in the valley
const L = (id, name, branch, tier, from, cost, desc) => T(id, name, branch, tier, [], cost, desc, { relic: from });
L('handLamps', 'Hand Lanterns', 'flame', 1, 'oldLamp', { plank: 12, reed: 10 }, 'Each Wick carries a lantern: four times as long to get clear when the night touches them.');
L('oldRoads', 'The Old Roads', 'gear', 1, 'milestone', { stone: 16, timber: 10 }, 'Paths your Wicks have worn in become fast roads.');
L('coppice', 'Coppicing', 'gear', 2, 'cutterCamp', { plank: 14, stone: 8 }, 'Woodcutters take only half of each tree, so woods last twice as long.');
L('rootsong', 'Rootsong', 'hearth', 2, 'hollowOak', { rot: 8, timber: 20 }, 'Berry Gardens grow half again as fast.');
L('slings', 'Rope Slings', 'gear', 2, 'snare', { reed: 20, plank: 10 }, 'Every Wick carries three more.');
L('duskBell', 'The Dusk Bell', 'sky', 2, 'sinkBell', { plank: 16, stone: 16 }, 'Wicks feel the night coming from much further off, and run faster.');
L('nightCaps', 'Night-Fed Caps', 'glow', 2, 'bogGarden', { glowcap: 12, rot: 8 }, 'Cap Cellars bring up one more with every harvest.');
L('relighting', 'Relighting', 'flame', 3, 'peatMan', { candle: 12, cloth: 6 }, 'Once a day, a Wick the night would take wakes at the Hearth instead.');
L('rotTallow', 'Rot Tallow', 'glow', 2, 'fenWitch', { rot: 12, plank: 8 }, 'Chandlery: render wax from rot, with no berries at all.');
L('brightWax', 'Bright Wax', 'hearth', 2, 'stillPool', { wax: 8, water: 8 }, 'A waxing at home lasts two days.');
L('deepVeins', 'Deep Veins', 'stone', 2, 'oreSeam', { plank: 20, stone: 20 }, 'Mines bring up one more with every haul.');
L('twinWalls', 'Walls of the Twin Town', 'stone', 2, 'mirage', { stone: 30, plank: 12 }, 'Every wall holds back one level more of night.');
L('farSight', 'Far Sight', 'sky', 2, 'eyrie', { plank: 14, reed: 14 }, 'Wicks and buildings see half again as far.');
L('warmHomes', 'Banked Hearths', 'hearth', 2, 'slagHill', { stone: 18, timber: 18 }, 'Homes need half the fuel to get through a winter.');

export const TECH_IDS = Object.keys(TECHS);
export const EXCL_NAMES = { light: 'Doctrine of Light', creed: 'Creed of the Town', ground: 'Creed of the Ground', carry: 'Way of Carrying', power: 'Source of Drive' };
