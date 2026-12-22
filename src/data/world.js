// Sinks outside recipes, the final undertaking, discoveries, traits and names.
export const EXTRA_USES = {
  timber: ['warmth', 'fuel'], peat: ['warmth', 'fuel'], charcoal: ['warmth', 'fuel'], oil: ['fuel'],
  berry: ['eaten', 'visitor'], mash: ['eaten', 'visitor'], cake: ['eaten', 'visitor'], preserve: ['eaten', 'visitor'],
  wax: ['dip'], rope: ['dip'], honey: ['visitor'], mead: ['cheer', 'festival', 'visitor'],
  soap: ['pox', 'mothblight'], tincture: ['infirmary', 'pox'], tool: ['gathering', 'repair'], plank: ['repair'], stone: ['repair', 'salt'],
  compost: ['gardens'], rot: ['spread', 'sporelore'], ash: ['ashline'], lye: ['ashline'], slag: ['ashline'],
  candle: ['festival'], nectar: ['visitor'], water: ['dousing'], silk: ['visitor'],
  glowcap: ['eaten-raw'], clay: ['repair'], reed: ['repair'], sand: ['dousing'], glass: ['visitor'], copper: ['visitor'],
  ore: ['visitor'], cogheart: ['automaton', 'rite-haste', 'visitor'],
  sunshard: ['visitor'], sunbottle: ['flare'], oil2: [], prism: ['visitor'], gas: ['visitor'], concrete: ['repair'],
  jelly: ['visitor'], spore: ['visitor'], paper: ['visitor'], ink: ['visitor'], cloth: ['visitor'], sail: ['visitor'],
  gear: ['repair'], spring: ['visitor'], wire: ['visitor'], mortar: ['repair'], brick: ['repair'], lens: ['visitor'],
};
delete EXTRA_USES.oil2;

// The Dawnwell: four rites. None of them needs a fork-locked good.
export const STAGES = [
  { name: 'The Footing', blurb: 'A well deep enough for a sun.', cost: { concrete: 80, brick: 120, plank: 160, tool: 30 }, work: 300, surge: 0.6 },
  { name: 'The Throat', blurb: 'Copper ribs to carry it up.', cost: { copper: 70, gear: 45, spring: 14, rope: 80, soap: 16, preserve: 60 }, work: 360, surge: 0.9 },
  { name: 'The Eye', blurb: 'So it can find its way.', cost: { lens: 26, prism: 10, glass: 50, silk: 30, sail: 14, ink: 20 }, work: 420, surge: 1.2 },
  { name: 'The Calling', blurb: 'Everything you are, set alight.', cost: { sunbottle: 16, candle: 200, jelly: 40, oil: 60, mead: 30, tincture: 12, gas: 14, cake: 60 }, work: 480, surge: 1.6 },
];

export const ENDINGS = {
  dawn: { name: 'The Blazing Dawn', text: 'You burned until the sky caught. The sun returned fierce and white, and the night fled so far it has not been seen since. The old fields are scorched. The Wicks keep one candle lit, out of habit, and nobody remembers what it was for.' },
  moss: { name: 'The Long Companionship', text: 'When the sun came home it came gently, and the night did not flee. It settled in the hollows like a sleeping animal among the glowing beds. The Gloam, it turns out, was only every light that had ever been put out, waiting to be asked back.' },
  sky: { name: 'The Lantern Sky', text: 'The town went up to meet the sun instead. Balloons and beacons climbed past the weather, and the night below became a quiet sea with no one left in it to drown. On clear mornings you can still see the Hearth, far down, burning for company.' },
  clock: { name: 'The Orrery Morning', text: 'You did not summon the sun. You built it an escapement. It rises now at six precisely and sets at six precisely, ticking. The Wicks have never slept so well, or wondered so little.' },
};

// Discoveries. biome: where it hides. reward: interpreted by the simulation.
export const DISCOVERIES = [];
const D = (id, name, biome, model, text, reward, secret = null) => DISCOVERIES.push({ id, name, biome, model, text, reward, secret });
D('oldLamp', 'The Cold Lamp', 'meadow', 'lamp', 'A lamp taller than a Wick, its glass full of soot. Someone trimmed it for the last time very carefully.', { goods: { candle: 6, plank: 20 } });
D('firstLedger', 'A Wet Ledger', 'meadow', 'book', '"Night 1. It came up to the second step. We laughed."', { tech: 'priorities' });
D('beeTree', 'The Humming Stump', 'meadow', 'stump', 'Lantern-bees, living in a hollow. They let you take a comb.', { goods: { honey: 8 }, tech: 'apiary' });
D('milestone', 'The Sunken Milestone', 'meadow', 'stone', 'It gives the distance to a town that is now always underwater, after a fashion.', { reveal: 40 });
D('ringSeven', 'Seven Standing Stones', 'meadow', 'ring', 'They hum when rung at. A bell built close by would be heard very far down.', { secret: true }, 'singingStones');
D('hermit', 'Old Guttersby', 'bramble', 'hermit', 'A Wick with a flame the size of a seed, who has outlived everyone by refusing to hurry. "Ash," he says. "Night hates a line of ash."', { secret: true }, 'ashLines');
D('cutterCamp', "Woodcutters' Rest", 'bramble', 'camp', 'Axes, well oiled, and stacked timber nobody came back for.', { goods: { timber: 60, tool: 8 } });
D('hollowOak', 'The Mother Stump', 'bramble', 'stump', 'Its roots glow faintly. Deadwood felled near it grows back twice as fast, if you let it.', { perk: 'fastRegrow' });
D('mothNest', 'The Courier Moths', 'bramble', 'nest', 'These moths carry things to whatever smells sweet. A lure beside a store would have them hauling for you.', { secret: true }, 'mothCourier');
D('snare', 'The Rope Bridge', 'bramble', 'bridgeRuin', 'Cord laid in a way nobody has tied for a century. You copy it.', { tech: 'cordage' });
D('sinkBell', 'The Drowned Bell', 'fen', 'bell', 'It rings by itself at dusk, a few seconds before the night moves.', { perk: 'earlyWarn' });
D('bogGarden', 'The Black Garden', 'fen', 'garden', 'Glowcaps thick as cabbages, on soil the night visits every evening. The dark fertilises them.', { secret: true, goods: { glowcap: 20 } }, 'nightSoil');
D('peatMan', 'The Peat Sleeper', 'fen', 'sleeper', 'A Wick preserved in the bog, still faintly warm. You relight them.', { wick: 1 });
D('fenWitch', 'Sister Mallow', 'fen', 'hermit', 'She keeps a lamp with no fire in it. "Feed it rot," she says, pleased with herself.', { tech: 'rotFeeders' });
D('stillPool', 'The Still Pool', 'fen', 'pool', 'Your reflection has a brighter flame than you do.', { perk: 'flameCap' });
D('sporeStone', 'The Spore Arch', 'fen', 'arch', 'Pale growth that remembers how to be a lamp.', { tech: 'glowjelly' });
D('highShrine', 'The Weather Shrine', 'chalk', 'shrine', 'Vanes on every face, still turning true.', { tech: 'weathervane', perk: 'trueForecast' });
D('deadEngine', 'The Seized Engine', 'chalk', 'engine', 'Brass ribs, a mainspring the size of a cart. It could be copied.', { goods: { gear: 12, spring: 3 }, tech: 'gearwrights' });
D('slagHill', 'The Warm Heap', 'chalk', 'heap', 'An old slag tip that never cooled. Waste, piled deep enough, keeps its own fire.', { secret: true, goods: { slag: 30 } }, 'warmSlag');
D('eyrie', 'The Kite Eyrie', 'chalk', 'nest', 'From here the whole valley reads like a drawing.', { reveal: 70 });
D('oreSeam', 'The Green Vein', 'chalk', 'crystalBig', 'A seam that rings like a bell when struck.', { perk: 'richMines' });
D('fallenStar', 'A Fallen Morning', 'chalk', 'star', 'A piece of the sun, still warm, half buried. So it is falling apart.', { goods: { sunshard: 12 }, tech: 'shardDelving' });
D('glassMan', "The Glassblower's Kiln", 'flats', 'kilnRuin', 'The last pane is still on the pipe.', { tech: 'glassblowing', goods: { glass: 10 } });
D('mirage', 'The Twin Town', 'flats', 'mirage', 'A town exactly like yours, seen at dusk. Theirs went under. You note where their walls were.', { perk: 'wallWise' });
D('caravan', 'The Lost Caravan', 'flats', 'cart', 'Carts of goods, and a note: "Kept greedy. Should have kept lamps."', { goods: { copper: 24, cloth: 16, preserve: 20 } });
D('lensGarden', 'The Burning Glasses', 'flats', 'lensRuin', 'Ground lenses, ranked toward where the sun used to sit.', { tech: 'lenscraft', goods: { lens: 3 } });
D('salt', 'The Dry Well', 'flats', 'pool', 'No water. A stair going down, and painted on every step a sun getting smaller.', { lore: true, reveal: 30 });
D('observatory', 'The Sun-Keepers', 'flats', 'dome', '"We caught its light to keep ourselves safe at night. We caught so much." The records stop.', { lore: true, goods: { sunbottle: 2, paper: 20 } });
D('echoHall', 'The Guttering Hall', 'meadow', 'arch', 'Names cut in wax. A feast was held here for those whose flames went out, and some came back.', { secret: true }, 'feastReturn');
D('lastKeeper', 'The Last Keeper', 'chalk', 'sleeper', 'Curled around an empty bottle. "It will come home if there is somewhere to come home to."', { lore: true, tech: 'bottledSun' });

export const NAMES = ['Tallow', 'Nib', 'Bramble', 'Soot', 'Pip', 'Wren', 'Cinder', 'Moss', 'Fennel', 'Dob', 'Amber', 'Quill', 'Sable', 'Hazel', 'Mote', 'Taper', 'Burr', 'Linnet', 'Rush', 'Cobble', 'Poppy', 'Flint', 'Sorrel', 'Glim', 'Twig', 'Marl', 'Bee', 'Orrin', 'Ember', 'Thimble', 'Jot', 'Peck', 'Sprig', 'Widdle', 'Acorn', 'Mallow', 'Nettle', 'Quince', 'Ivy', 'Barley'];
export const TRAITS = {
  nimble: { name: 'Nimble', desc: 'walks fast', walk: 1.2 },
  stout: { name: 'Stout', desc: 'carries more', carry: 2 },
  deft: { name: 'Deft', desc: 'quick at a bench', work: 1.2 },
  greenwax: { name: 'Green-wax', desc: 'good with growing things', gather: 1.25 },
  owlish: { name: 'Owlish', desc: 'unbothered by the dark', gloam: 0.5 },
  sweet: { name: 'Sweet-toothed', desc: 'cheered more by cakes and mead', cheer: 1.6 },
  hungry: { name: 'Big Flame', desc: 'eats more, works harder', food: 1.3, work: 1.15, gather: 1.1 },
  dreamer: { name: 'Dreamer', desc: 'slow, but a scholar', walk: 0.9, study: 1.6 },
  brave: { name: 'Brave', desc: 'loves to explore', walk: 1.05, scout: 1.5 },
  fretful: { name: 'Fretful', desc: 'spirit sags quickly', morale: 1.3, work: 1.05 },
};
export const BARKS = {
  select: ['Yes?', 'Mm, wax and willing.', 'Still lit!', 'You rang?', 'I was nearly resting.', 'Warm day, mostly.', 'Point me.', 'Flame’s up!'],
  again: ['That tickles.', 'You’ll snuff me.', 'I have a name, you know.', 'Is this a drill?', 'Fine, fine, FINE.', 'Do you poke everyone?'],
  order: ['On it!', 'Off I drip.', 'Right away.', 'If you say so.', 'Trundling.'],
  dark: ['It’s cold in it.', 'I can’t see my feet!', 'Light! Somebody!'],
  hungry: ['My wick’s thin.', 'Porridge? Anyone?'],
  happy: ['Good day to burn.', 'Look at it all go.', 'We did that.'],
};
