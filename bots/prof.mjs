import { play } from './bot.js';
const t0 = Date.now();
const { S } = play('competent', 3, +(process.argv[2] || 4), (S) => { if (S.day % 6 === 0) console.log(S.day, ((Date.now() - t0) / 1000).toFixed(1), S.buildings.length, S.wicks.length); });
