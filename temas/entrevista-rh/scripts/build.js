#!/usr/bin/env node
// "build" de mentira com cara de build de verdade (tsc + empacotamento de assets)
'use strict';
const out = process.stdout;
const SPEED = parseFloat(process.env.SPEED || '1');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms / SPEED));
const G = '\x1b[32m', D = '\x1b[2m', RS = '\x1b[0m', C = '\x1b[36m';
(async () => {
  const total = 222, bw = 24;
  for (let n = 0; n <= total; n += 6 + Math.floor(Math.random() * 9)) {
    const k = Math.min(n, total), f = Math.round((k / total) * bw);
    out.write(`\rtsc   ${C}${'='.repeat(f)}${D}${'-'.repeat(bw - f)}${RS}  ${k}/${total} files`);
    await sleep(25 + Math.random() * 40);
  }
  out.write(`\rtsc   ${C}${'='.repeat(bw)}${RS}  ${total}/${total} files\n`);
  await sleep(120);
  out.write(`  ${G}✓${RS} types ok · 0 errors\n`);
  const pk = [
    ['sprites', 'rh-sala-4b.png · 16 frames'],
    ['audio', 'bgm.wav · 170 bpm'],
    ['levels', 'entrevista.map · seed 0x867c'],
    ['fonts', '5×7 pixel · 13 glyphs'],
  ];
  for (const [a, b] of pk) { await sleep(140 + Math.random() * 160); out.write(`pack  ${a.padEnd(8)} ${b} ${G}✓${RS}\n`); }
  await sleep(250);
})();
