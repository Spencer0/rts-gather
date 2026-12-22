// kind: gather | work | store | house | light | infra | special
export const BUILDINGS = {};
const B = (id, name, kind, cost, o = {}) => { BUILDINGS[id] = { id, name, kind, cost, size: 2, slots: 0, tech: null, cat: 'Make', blurb: '', ...o }; };

B('hearth', 'Hearth', 'store', {}, { size: 3, cap: 400, housing: 6, light: { r: 8 }, unbuildable: true, blurb: 'The first flame. If night drowns it, all ends.' });

// gather
B('woodcot', 'Woodcutter', 'gather', { timber: 6 }, { slots: 3, node: 'tree', out: 'timber', t: 5, radius: 11, cat: 'Gather', blurb: 'Fells deadwood. Trees regrow if some are left standing.' });
B('quarry', 'Quarry', 'gather', { timber: 10 }, { slots: 3, node: 'rock', out: 'stone', t: 6, radius: 9, cat: 'Gather', blurb: 'Cuts stone from outcrops.' });
B('reedcut', 'Reed Cutter', 'gather', { timber: 8 }, { slots: 2, node: 'reeds', out: 'reed', t: 5, radius: 10, cat: 'Gather', blurb: 'Gathers reed from wet ground.' });
B('well', 'Well', 'gather', { stone: 8 }, { size: 1, slots: 1, out: 'water', t: 2.6, cat: 'Gather', blurb: 'Draws water. Faster on low ground.' });
B('garden', 'Berry Garden', 'gather', { timber: 8 }, { size: 3, slots: 2, out: 'berry', t: 6.5, cat: 'Gather', fertile: true, blurb: 'Grows waxberry. Rich soil and compost help; winter does not.' });
B('claypit', 'Clay Pit', 'gather', { plank: 8 }, { slots: 3, node: 'clay', out: 'clay', t: 6, radius: 9, tech: 'clayDig', cat: 'Gather', blurb: 'Digs clay from red banks.' });
B('sifter', 'Sand Sifter', 'gather', { plank: 10 }, { slots: 2, node: 'sand', out: 'sand', t: 4, radius: 9, tech: 'glassblowing', cat: 'Gather', blurb: 'Sifts fine sand on the Glass Flats.' });
B('peatcut', 'Peat Cutter', 'gather', { plank: 10, rope: 2 }, { slots: 3, node: 'peat', out: 'peat', t: 5.5, radius: 9, tech: 'peatCutting', cat: 'Gather', blurb: 'Cuts slow, hot peat from the Fen.' });
B('mine', 'Deep Mine', 'gather', { plank: 16, stone: 16, rope: 4 }, { slots: 4, node: 'vein', out: 'ore', by: { stone: 0.4, slag: 0.15 }, t: 8, radius: 6, tech: 'delving', cat: 'Gather', blurb: 'Verdigris from the Chalk Heights. Spills waste.' });
B('capcellar', 'Cap Grotto', 'gather', { plank: 10, stone: 10 }, { slots: 2, out: 'glowcap', t: 8, tech: 'grottos', gloamOk: false, cat: 'Gather', blurb: 'Farms glowcaps. Far richer on ground the night has touched.' });
B('apiary', 'Moth-Apiary', 'gather', { plank: 12, rope: 3 }, { slots: 2, node: 'bloom', out: 'nectar', t: 7, radius: 10, tech: 'apiary', cat: 'Gather', seasonal: true, blurb: 'Lantern-bees work the blossoms. Silent in winter.' });
B('sundig', 'Shard Dig', 'gather', { brick: 14, rope: 6, tool: 4 }, { slots: 3, node: 'shard', out: 'sunshard', t: 14, radius: 6, tech: 'shardDelving', cat: 'Gather', blurb: 'Pries fallen sunlight from high places. Finite.' });

// workshops
B('sawpit', 'Sawpit', 'work', { timber: 14, stone: 4 }, { slots: 2, blurb: 'Deadwood into planks.' });
B('chandlery', 'Chandlery', 'work', { plank: 10, stone: 8 }, { slots: 2, dips: true, blurb: 'Renders wax, pours candles, and dips new Wicks.' });
B('cookpot', 'Cookpot', 'work', { timber: 10, stone: 6 }, { slots: 1, blurb: 'Porridge: three meals from two berries.' });
B('kiln', 'Kiln', 'work', { stone: 16, timber: 8 }, { slots: 2, tech: 'charring', soot: 1, blurb: 'Charcoal and brick. Sooty.' });
B('ropewalk', 'Ropewalk', 'work', { plank: 10 }, { slots: 2, tech: 'cordage', blurb: 'Twists reed into wickcord.' });
B('loom', 'Loom', 'work', { plank: 14, rope: 2 }, { slots: 2, tech: 'weaving', blurb: 'Weaves cloth.' });
B('mortarpit', 'Mortar Pit', 'work', { plank: 8, stone: 12 }, { slots: 2, tech: 'mortar', blurb: 'Binds stone. Likes ash.' });
B('bakehouse', 'Bakehouse', 'work', { brick: 12, plank: 10 }, { slots: 2, tech: 'honeycakes', blurb: 'Honeycakes keep well and cheer.' });
B('larder', 'Larder', 'work', { plank: 14, brick: 6 }, { slots: 2, tech: 'preserving', blurb: 'Preserves for the lean season.' });
B('brewhouse', 'Brewhouse', 'work', { plank: 16, brick: 8, copper: 0 }, { slots: 1, tech: 'brewing', blurb: 'Mead lifts spirits.' });
B('press', 'Press', 'work', { plank: 12, stone: 8, rope: 2 }, { slots: 2, tech: 'apiary', blurb: 'Squeezes honey and lamp oil.' });
B('glasshouse', 'Glassworks', 'work', { brick: 16, plank: 8 }, { slots: 2, tech: 'glassblowing', soot: 1, blurb: 'Sand and fire into glass.' });
B('smelter', 'Smelter', 'work', { brick: 20, stone: 14 }, { slots: 2, tech: 'smelting', soot: 2, blurb: 'Copper from verdigris, and a lot of slag.' });
B('wireworks', 'Wire Draw', 'work', { brick: 10, plank: 10 }, { slots: 2, tech: 'wireDrawing', blurb: 'Draws copper into wire.' });
B('gearshop', 'Gearwright', 'work', { brick: 14, plank: 14 }, { slots: 2, tech: 'gearwrights', blurb: 'Cuts gears.' });
B('toolsmith', 'Toolsmith', 'work', { plank: 14, stone: 12 }, { slots: 2, tech: 'toolmaking', blurb: 'Tools for quicker hands.' });
B('coilery', 'Coilery', 'work', { brick: 16, copper: 8, gear: 4 }, { slots: 2, tech: 'springs', blurb: 'Winds mainsprings.' });
B('leachery', 'Leachery', 'work', { plank: 10, stone: 6 }, { slots: 1, tech: 'leaching', blurb: 'Washes lye from ash.' });
B('soapery', 'Soapery', 'work', { brick: 12, plank: 10 }, { slots: 1, tech: 'soapmaking', blurb: 'Soap keeps the Wick-pox away.' });
B('midden', 'Midden', 'work', { timber: 8, stone: 4 }, { slots: 1, tech: 'composting', blurb: 'Turns rot into black earth.' });
B('papermill', 'Paper Mill', 'work', { plank: 14, stone: 8 }, { slots: 2, tech: 'papermaking', blurb: 'Paper for the Study.' });
B('inkworks', 'Inkworks', 'work', { plank: 10, brick: 6 }, { slots: 1, tech: 'inkmaking', blurb: 'Ink for finer learning.' });
B('sporery', 'Sporery', 'work', { brick: 10, cloth: 4 }, { slots: 1, tech: 'sporelore', blurb: 'Breeds glowcap spawn.' });
B('jellyvat', 'Jelly Vat', 'work', { brick: 12, glass: 4 }, { slots: 2, tech: 'glowjelly', blurb: 'Brews cold living light.' });
B('apothecary', 'Apothecary', 'work', { plank: 14, glass: 4 }, { slots: 1, tech: 'physic', blurb: 'Tinctures for the infirmary.' });
B('mothery', 'Mothery', 'work', { plank: 14, cloth: 4 }, { slots: 2, tech: 'mothsilk', blurb: 'Fat moths spin silk.' });
B('mixer', 'Duskstone Yard', 'work', { brick: 20, gear: 6 }, { slots: 2, tech: 'duskstone', blurb: 'Slag and mortar become duskstone.' });
B('sailloft', 'Sail Loft', 'work', { plank: 18, rope: 6 }, { slots: 2, tech: 'sailmaking', blurb: 'Stitches great sails.' });
B('gasworks', 'Breathworks', 'work', { brick: 18, copper: 8 }, { slots: 2, tech: 'liftBreath', soot: 1, blurb: 'Bottles the breath that lifts.' });
B('lensworks', 'Lensworks', 'work', { brick: 16, glass: 6, copper: 4 }, { slots: 2, tech: 'lenscraft', blurb: 'Grinds lenses.' });
B('prismery', 'Prismery', 'work', { duskstone: 0, brick: 20, lens: 6, gear: 6 }, { slots: 2, tech: 'prismatics', blurb: 'Cuts prisms that hold a morning.' });
B('sunbottler', 'Sun Bottler', 'work', { brick: 18, glass: 10, copper: 6 }, { slots: 2, tech: 'bottledSun', blurb: 'Seals sunlight in glass.' });
B('clockhouse', 'Clockhouse', 'work', { brick: 24, gear: 12, spring: 4 }, { slots: 2, tech: 'tinkers', blurb: 'Builds cogheart automata: they never eat.' });

// storage & homes
B('storehouse', 'Storehouse', 'store', { timber: 16, stone: 8 }, { size: 3, cap: 300, cat: 'Town', blurb: 'Haulers work between stores. Put one near far work.' });
B('depot', 'Waypost', 'store', { plank: 6 }, { size: 1, cap: 80, tech: 'wayposts', cat: 'Town', blurb: 'A tiny store that shortens long hauls.' });
B('cellar', 'Root Cellar', 'store', { plank: 10, stone: 20 }, { cap: 200, keeps: true, foodOnly: true, tech: 'cellars', cat: 'Town', blurb: 'Food here does not rot.' });
B('cistern', 'Cistern', 'store', { brick: 10, mortar: 6 }, { cap: 120, only: ['water'], rain: true, tech: 'cisterns', cat: 'Town', blurb: 'Stores water and catches rain.' });
B('cottage', 'Cottage', 'house', { timber: 12, stone: 6 }, { housing: 4, light: { r: 2.5 }, cat: 'Town', blurb: 'Room for four Wicks.' });
B('longhouse', 'Longhouse', 'house', { plank: 24, brick: 16, cloth: 4 }, { size: 3, housing: 12, light: { r: 4 }, tech: 'longhouses', cat: 'Town', blurb: 'Twelve warm beds.' });
B('study', 'Study', 'special', { plank: 12, stone: 10 }, { size: 3, slots: 3, cat: 'Town', blurb: 'Research. Brings its own appetite.' });
B('infirmary', 'Infirmary', 'special', { brick: 16, cloth: 8 }, { size: 3, slots: 1, tech: 'physic', cat: 'Town', blurb: 'Spends tincture to keep the sick burning.' });
B('shrine', "Lampmothers' House", 'special', { brick: 24, cloth: 12, candle: 20 }, { size: 3, slots: 2, light: { r: 6 }, tech: 'lampmothers', cat: 'Town', blurb: 'Comfort: despair cannot take root nearby.' });
B('belltower', 'Bell Tower', 'special', { brick: 14, copper: 4 }, { size: 2, light: { r: 3 }, tech: 'bells', cat: 'Town', blurb: 'Rings the alarm: Wicks run for light.' });

// light
B('torch', 'Torch', 'light', { timber: 3 }, { size: 1, light: { r: 4.6, fuel: 'timber', per: 1 }, cat: 'Light', blurb: 'Burns 1 deadwood a night.' });
B('candlepost', 'Candle Post', 'light', { plank: 3, candle: 2 }, { size: 1, light: { r: 6.2, fuel: 'candle', per: 1 }, tech: 'candlecraft', cat: 'Light', blurb: 'Wider, steadier light. 1 candle a night.' });
B('oillamp', 'Oil Lamp', 'light', { brick: 4, copper: 1 }, { size: 1, light: { r: 8, fuel: 'oil', per: 0.7 }, tech: 'lampOil', cat: 'Light', blurb: 'Bright and frugal with oil.' });
B('glowlamp', 'Glow Lamp', 'light', { plank: 4, glass: 2 }, { size: 1, light: { r: 6, fuel: 'jelly', per: 0.6, glow: true }, tech: 'glowLamps', cat: 'Light', blurb: 'Cold living light. Gales cannot snuff it.' });
B('bonfire', 'Everflame', 'light', { brick: 30, mortar: 20 }, { size: 3, light: { r: 11, fuel: 'fuel', per: 6 }, soot: 3, tech: 'everflame', cat: 'Light', blurb: 'Eats any fuel. Throws a vast, roaring light.' });
B('moonmoss', 'Moonmoss Bed', 'light', { compost: 4, spore: 2 }, { size: 1, light: { r: 4.2, glow: true }, tech: 'moonmoss', cat: 'Light', walk: true, blurb: 'Living light that asks for nothing once planted.' });
B('lighthouse', 'Lighthouse', 'light', { brick: 30, mortar: 16, glass: 6 }, { size: 2, light: { r: 10, fuel: 'oil', per: 2 }, tech: 'lighthouses', cat: 'Light', blurb: 'One great beam. 2 oil a night.' });
B('sunlamp', 'Sun Lamp', 'light', { copper: 6, sunbottle: 1, brick: 8 }, { size: 1, light: { r: 8, fuel: 'sunbottle', per: 0.12 }, tech: 'sunlamps', cat: 'Light', blurb: 'A bottle lasts eight nights.' });
B('prismbeacon', 'Prism Beacon', 'light', { concrete: 12, prism: 2, gear: 4 }, { size: 2, light: { r: 12 }, tech: 'beacons', cat: 'Light', blurb: 'Holds a morning inside. Needs no fuel.' });

// infrastructure
B('road', 'Cobble Path', 'infra', { stone: 1 }, { size: 1, road: true, tech: 'roads', cat: 'Land', drag: true, blurb: 'Wicks walk faster.' });
B('bridge', 'Footbridge', 'infra', { plank: 2 }, { size: 1, bridge: true, tech: 'bridges', cat: 'Land', drag: true, blurb: 'Cross water.' });
B('dike', 'Night Wall', 'infra', { stone: 2 }, { size: 1, wall: 1, tech: 'masonry', cat: 'Land', drag: true, blurb: 'Night cannot flow through it — until it overtops.' });
B('rampart', 'Great Rampart', 'infra', { concrete: 1 }, { size: 1, wall: 3, tech: 'greatWall', cat: 'Land', drag: true, blurb: 'A wall the night rarely tops.' });
B('gate', 'Sluice Gate', 'infra', { plank: 4, copper: 1 }, { size: 1, wall: 1, gate: true, tech: 'sluices', cat: 'Land', blurb: 'A wall Wicks can walk through.' });
B('windbreak', 'Windbreak', 'infra', { plank: 8, rope: 1 }, { size: 1, windbreak: 6, tech: 'windbreaks', cat: 'Land', blurb: 'Shelters nearby flames from gales.' });
B('mothlure', 'Moth Lure', 'infra', { plank: 6, glass: 1 }, { size: 1, lure: 9, tech: 'mothLures', cat: 'Land', blurb: 'Draws hungry moths away from your stores.' });
B('cable', 'Cable Mast', 'infra', { plank: 8, rope: 3, gear: 1 }, { size: 1, cable: 16, tech: 'cableways', cat: 'Land', blurb: 'Masts within reach pass goods along by themselves.' });
B('canal', 'Canal', 'infra', { stone: 1 }, { size: 1, canal: true, tech: 'canals', cat: 'Land', drag: true, blurb: 'Cheap, vast carrying on water.' });
B('barge', 'Barge Dock', 'infra', { plank: 12, rope: 2 }, { size: 2, cable: 34, dock: true, tech: 'canals', cat: 'Land', blurb: 'Docks on a canal trade goods by barge.' });
B('windmill', 'Wind Sail', 'infra', { plank: 24, sail: 2, gear: 4 }, { size: 2, power: 9, tech: 'windSails', cat: 'Land', blurb: 'Drives nearby workshops: +1 ghost hand. Fickle.' });
B('boiler', 'Boiler', 'infra', { brick: 24, copper: 10, gear: 4 }, { size: 2, power: 8, burns: 4, soot: 2, tech: 'boilers', cat: 'Land', blurb: 'Steady drive, hungry for fuel.' });
B('balloon', 'Lantern Balloon', 'store', { sail: 4, gas: 4, rope: 8 }, { size: 2, cap: 250, sky: true, light: { r: 7 }, tech: 'balloons', cat: 'Town', blurb: 'A lit store the night can never reach.' });
B('scoutpost', 'Kite Post', 'special', { plank: 10, cloth: 3 }, { size: 1, reveal: 14, tech: 'kites', cat: 'Land', blurb: 'Signal kites lift the shroud far around.' });

// capstones
B('sunforge', 'Sunforge', 'work', { brick: 80, copper: 30, glass: 20 }, { size: 4, slots: 3, light: { r: 9 }, tech: 'sunforge', capstone: true, cat: 'Wonder', soot: 3, blurb: 'Presses fire so hard it becomes sunshard.' });
B('mothertree', 'Mothertree', 'light', { compost: 40, spore: 20, silk: 20 }, { size: 4, light: { r: 15, glow: true }, tech: 'mothertree', capstone: true, cat: 'Wonder', blurb: 'A living lamp as wide as a village.' });
B('bastion', 'Bastion', 'special', { concrete: 60, gear: 20 }, { size: 4, light: { r: 6 }, tech: 'bastion', capstone: true, cat: 'Wonder', blurb: 'Walls everywhere stand two hands taller.' });
B('orrery', 'Great Orrery', 'infra', { gear: 40, spring: 16, copper: 30 }, { size: 4, power: 40, light: { r: 7 }, tech: 'orrery', capstone: true, cat: 'Wonder', blurb: 'Drives every workshop within sight of it.' });
B('skyhook', 'Skyhook', 'light', { sail: 20, gas: 20, lens: 14 }, { size: 3, light: { r: 14 }, tech: 'skyhook', capstone: true, cat: 'Wonder', reveal: 60, blurb: 'Hangs a small moon over the town.' });
B('dawnwell', 'The Dawnwell', 'special', { brick: 60, mortar: 40, plank: 80 }, { size: 6, slots: 4, light: { r: 9 }, tech: 'dawnwell', unique: true, cat: 'Wonder', blurb: 'Give the sun a way home.' });

// Recipes made by the Sunforge
import { RECIPES } from './recipes.js';
RECIPES.sunforge = { id: 'sunforge', b: 'sunforge', in: { charcoal: 6, glass: 1 }, out: { sunshard: 1, ash: 2 }, t: 24, tech: null, note: '' };

for (const b of Object.values(BUILDINGS)) for (const k of Object.keys(b.cost)) if (!b.cost[k]) delete b.cost[k];
B('ashline', 'Ash Line', 'infra', { ash: 1 }, { size: 1, wall: 0.9, walk: true, secret: 'ashLines', cat: 'Land', drag: true, blurb: 'A line the night will not cross, while it stays shallow. Wicks step over it.' });
