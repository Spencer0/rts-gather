// Converters. t = worker-seconds per cycle. tech = extra gate beyond the building itself.
export const RECIPES = {};
const r = (id, b, inn, out, t, tech, note) => { RECIPES[id] = { id, b, in: inn, out, t, tech: tech || null, note: note || '' }; };

// sawpit
r('plank', 'sawpit', { timber: 2 }, { plank: 2 }, 8);
r('plank2', 'sawpit', { timber: 2, tool: 0.1 }, { plank: 3, ash: 1 }, 7, 'fineSaws', 'uses tools, more planks');
// kiln
r('charcoal', 'kiln', { timber: 3 }, { charcoal: 2, ash: 1 }, 10);
r('peatchar', 'kiln', { peat: 3 }, { charcoal: 2, ash: 2 }, 12, 'peatFiring');
r('brick', 'kiln', { clay: 2, timber: 1 }, { brick: 2, ash: 1 }, 12, 'brickwork');
r('brickc', 'kiln', { clay: 2, charcoal: 1 }, { brick: 3 }, 9, 'hotKilns', 'hotter, cleaner');
// glassworks
r('glass', 'glasshouse', { sand: 2, charcoal: 1 }, { glass: 1 }, 12);
r('glassAsh', 'glasshouse', { sand: 2, ash: 2, peat: 1 }, { glass: 1, slag: 1 }, 14, 'potashGlass', 'eats ash');
// mortar
r('mortar', 'mortarpit', { stone: 1, ash: 1, water: 1 }, { mortar: 2 }, 8);
r('mortarClay', 'mortarpit', { stone: 2, clay: 1 }, { mortar: 1 }, 11, null, 'slow, no ash needed');
// duskstone
r('concrete', 'mixer', { mortar: 2, slag: 2, water: 1 }, { concrete: 2 }, 12);
r('concreteSand', 'mixer', { mortar: 3, sand: 3 }, { concrete: 1 }, 16, 'leanMix', 'no slag needed');
// ropewalk & loom
r('rope', 'ropewalk', { reed: 2 }, { rope: 1 }, 7);
r('ropeSilk', 'ropewalk', { silk: 1 }, { rope: 2 }, 6, 'silkCord');
r('cloth', 'loom', { reed: 3 }, { cloth: 1 }, 10);
r('clothSilk', 'loom', { silk: 2 }, { cloth: 2 }, 8, 'silkCord');
// chandlery
r('wax', 'chandlery', { berry: 3 }, { wax: 1, rot: 0.5 }, 9);
r('waxRot', 'chandlery', { rot: 4, water: 2 }, { wax: 1 }, 12, 'rotTallow');
r('candle', 'chandlery', { wax: 1, rope: 1 }, { candle: 3 }, 8, 'candlecraft');
r('waxPeat', 'chandlery', { peat: 4 }, { wax: 1, ash: 2 }, 16, 'earthwax', 'mineral wax from peat');
// food
r('mash', 'cookpot', { berry: 2, water: 1 }, { mash: 3 }, 7);
r('mashCap', 'cookpot', { glowcap: 2, water: 1 }, { mash: 3 }, 8, 'capStew');
r('cake', 'bakehouse', { berry: 2, honey: 1 }, { cake: 3 }, 10);
r('cakeMash', 'bakehouse', { mash: 3, wax: 0.5 }, { cake: 3 }, 9, 'waxBread');
r('preserve', 'larder', { berry: 4, charcoal: 1 }, { preserve: 3 }, 10);
r('preserveCap', 'larder', { glowcap: 3, ash: 1 }, { preserve: 2 }, 10, 'capStew');
r('mead', 'brewhouse', { honey: 1, water: 2 }, { mead: 2 }, 12);
r('meadNectar', 'brewhouse', { nectar: 4, water: 2 }, { mead: 1 }, 10);
r('meadBerry', 'brewhouse', { berry: 4, water: 1 }, { mead: 1, rot: 1 }, 14, 'hedgeWine');
r('honey', 'press', { nectar: 3 }, { honey: 1, wax: 0.5 }, 9);
// oil
r('oilBerry', 'press', { berry: 4 }, { oil: 1, rot: 1 }, 10, 'lampOil');
r('oilPeat', 'press', { peat: 3 }, { oil: 1, slag: 1 }, 12, 'deepPress');
r('oilCap', 'press', { glowcap: 2 }, { oil: 1, spore: 0.5 }, 9, 'capOil');
// metals
r('copper', 'smelter', { ore: 2, charcoal: 1 }, { copper: 1, slag: 1 }, 12);
r('copperPeat', 'smelter', { ore: 2, peat: 2 }, { copper: 1, slag: 2 }, 15, 'peatFiring');
r('wire', 'wireworks', { copper: 1 }, { wire: 2 }, 8);
r('gear', 'gearshop', { copper: 1, plank: 1 }, { gear: 1 }, 10);
r('gearSlag', 'gearshop', { slag: 3, charcoal: 1 }, { gear: 1 }, 13, 'slagCasting', 'turns waste into gears');
r('tool', 'toolsmith', { plank: 1, stone: 2 }, { tool: 1 }, 12);
r('toolCu', 'toolsmith', { plank: 1, copper: 1 }, { tool: 3 }, 12, 'copperTools');
r('spring', 'coilery', { wire: 2, tool: 0.5 }, { spring: 1 }, 14);
r('rewind', 'coilery', { cogheart: 1, wire: 1 }, { spring: 3 }, 12, 'tinkers');
// ash chain
r('lye', 'leachery', { ash: 2, water: 2 }, { lye: 1 }, 8);
r('soap', 'soapery', { lye: 1, oil: 1 }, { soap: 2 }, 10);
r('soapWax', 'soapery', { lye: 1, wax: 1 }, { soap: 1 }, 10);
r('compost', 'midden', { rot: 2 }, { compost: 1 }, 10);
r('compostAsh', 'midden', { ash: 2, reed: 2 }, { compost: 1 }, 12);
// scholarship
r('paper', 'papermill', { reed: 2, water: 1 }, { paper: 1 }, 9);
r('paperLye', 'papermill', { timber: 2, lye: 1 }, { paper: 3 }, 9, 'lyePulp');
r('ink', 'inkworks', { charcoal: 1, water: 1 }, { ink: 2 }, 8);
r('inkCap', 'inkworks', { glowcap: 2 }, { ink: 2 }, 8, 'capStew');
r('inkOre', 'inkworks', { ore: 1, water: 1 }, { ink: 3 }, 8, 'verdigrisInk', 'green ink, three at a time');
// glow chain
r('spore', 'sporery', { glowcap: 2, compost: 1 }, { spore: 2 }, 12);
r('jelly', 'jellyvat', { spore: 1, water: 2 }, { jelly: 2 }, 12);
r('jellyRot', 'jellyvat', { spore: 1, rot: 3 }, { jelly: 2 }, 14, 'rotFeeders', 'feeds on waste');
r('tincture', 'apothecary', { glowcap: 2, honey: 1 }, { tincture: 1 }, 12);
r('tinctureMead', 'apothecary', { mead: 1, ash: 1 }, { tincture: 1 }, 12, 'bitters');
r('silk', 'mothery', { glowcap: 1, reed: 2 }, { silk: 1 }, 12);
r('silkNectar', 'mothery', { nectar: 2, compost: 0.5 }, { silk: 1 }, 10, 'sweetMoths');
// sky
r('sail', 'sailloft', { cloth: 2, rope: 1 }, { sail: 1 }, 12);
r('gasPeat', 'gasworks', { peat: 3, water: 2 }, { gas: 1, rot: 1 }, 14);
r('gasJelly', 'gasworks', { jelly: 2 }, { gas: 1 }, 10, 'cleanBreath');
r('lens', 'lensworks', { glass: 2, sand: 1 }, { lens: 1 }, 14);
r('prism', 'prismery', { lens: 2, sunshard: 1, wire: 1 }, { prism: 1 }, 18);
r('sunbottle', 'sunbottler', { glass: 1, sunshard: 1, rope: 1 }, { sunbottle: 1 }, 16);
r('sunbottleLens', 'sunbottler', { lens: 1, glass: 1, jelly: 2 }, { sunbottle: 1 }, 18, 'coldSun', 'no sunshard needed');
r('cogheart', 'clockhouse', { gear: 2, spring: 1, oil: 1 }, { cogheart: 1 }, 20);
