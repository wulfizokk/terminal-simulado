#!/usr/bin/env node
// namorada-virtual v1.0.0 — primeiro encontro com a Luna. Jogo em pixel art no terminal.
// Controles: 1 elogiar · 2 contar piada · 3 falar de IA · 4 pagar a conta · Ctrl+C sai
'use strict';
const fs = require('fs');
const path = require('path');

const R = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'roteiro.json'), 'utf8'));
const SPEED = parseFloat(process.env.SPEED || '1');
const MAXT = parseFloat(process.env.MAXT || '28');
const out = process.stdout;

let W = out.columns || +process.env.COLS || 80, H = out.rows || +process.env.ROWS || 32;
const RS = '\x1b[0m';
const T0 = Date.now();
const now = () => ((Date.now() - T0) / 1000) * SPEED;
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ---------- buffer de células ----------
let CH, FG, BG;
function alloc() { W = out.columns || +process.env.COLS || 80; H = out.rows || +process.env.ROWS || 32; CH = new Array(W * H); FG = new Array(W * H); BG = new Array(W * H); }
alloc();
const C = {
  bg: [10, 14, 30], bar: [16, 22, 44], text: [200, 205, 220], dim: [100, 110, 140], green: [78, 186, 101], red: [255, 90, 110],
  yel: [240, 200, 90], orange: [215, 119, 87], pink: [255, 126, 182], cyan: [100, 200, 255], white: [240, 240, 240], purple: [190, 140, 255],
};
function cls() { for (let i = 0; i < W * H; i++) { CH[i] = ' '; FG[i] = C.text; BG[i] = C.bg; } }
function txt(x, y, s, fg = C.text, bg = null) {
  if (y < 0 || y >= H) return;
  for (let i = 0; i < s.length; i++) {
    const xx = x + i; if (xx < 0 || xx >= W) continue;
    const k = y * W + xx; CH[k] = s[i]; FG[k] = fg; if (bg) BG[k] = bg;
  }
}
function fillRow(y, bg) { for (let x = 0; x < W; x++) { const k = y * W + x; CH[k] = ' '; BG[k] = bg; } }
function flush() {
  let s = '\x1b[?2026h\x1b[H', lf = null, lb = null;
  for (let y = 0; y < H; y++) {
    s += `\x1b[${y + 1};1H`;
    for (let x = 0; x < W; x++) {
      const k = y * W + x, f = FG[k], b = BG[k];
      if (f !== lf) { s += `\x1b[38;2;${f[0]};${f[1]};${f[2]}m`; lf = f; }
      if (b !== lb) { s += `\x1b[48;2;${b[0]};${b[1]};${b[2]}m`; lb = b; }
      s += CH[k];
    }
  }
  out.write(s + RS + '\x1b[?2026l');
}

// ---------- pixels (meio-bloco ▀) ----------
let PX, PW, PH, AREA_Y;
function pxAlloc(rows) { PW = W; PH = rows * 2; PX = new Array(PW * PH).fill(C.bg); }
function px(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < PW && y < PH) PX[y * PW + x] = c; }
function rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, c); }
function blitPixels() {
  for (let r = 0; r < PH / 2; r++) for (let x = 0; x < PW; x++) {
    const k = (AREA_Y + r) * W + x; CH[k] = '▀'; FG[k] = PX[(2 * r) * PW + x]; BG[k] = PX[(2 * r + 1) * PW + x];
  }
}

// ---------- sprites (sentados, da cintura pra cima) ----------
const EU = ['   hhhh   ', '  hhhhhh  ', '  ssssss  ', '  sEssEs  ', '  ssssss  ', '   smms   ', '  cccccc  ', ' cccccccc ', 'scccccccs ', 's cccccc s', '  cccccc  '];
const EU_FALA = EU.map((l, i) => (i === 5 ? '   sOOs   ' : l));
const LUNA = ['  llllll  ', ' llllllll ', ' lssssssl ', ' lsEssEsl ', ' lssssssl ', ' lsrrrssl ', ' ldddddl  ', ' dddddddd ', 'sdddddddds', 's dddddd s', '  dddddd  '];
const LUNA_FONE = ['  llllll  ', ' llllllll ', ' lssssssl ', ' lssssssl ', ' lsEssEsl ', ' lssssssl ', ' ldddddl  ', ' dddddddd ', ' dddddddsP', ' ddddddssP', '  dddddd  '];
const PAL = {
  h: [50, 30, 20], s: [230, 180, 140], E: [20, 20, 20], m: [150, 60, 60], O: [90, 30, 30], c: [70, 120, 210],
  l: [70, 40, 70], r: [200, 70, 90], d: [200, 50, 70], P: [120, 220, 255],
};
function sprite(S, x, y, sc) {
  for (let j = 0; j < S.length; j++) for (let i = 0; i < S[j].length; i++) {
    const c = PAL[S[j][i]]; if (c) rect(x + i * sc, y + j * sc, sc, sc, c);
  }
}

// ---------- falas ----------
const OPCOES = {
  '1': { rotulo: 'elogiar', eu: ['seu sorriso é lindo', 'você é perfeita', 'adorei seu vestido'], ela: ['obrigada, foi o fable-3 que fez', 'eu sei, fui otimizada', 'renderizei agora'], dano: 0.06 },
  '2': { rotulo: 'contar piada', eu: ['sabe por que o JS terminou?', 'qual o café do dev? java', 'tá namorando? null kkk'], ela: ['kkkk (risada.wav)', 'kkkk (risada.wav)', 'haha. ha.'], dano: 0.09 },
  '3': { rotulo: 'falar de IA', eu: ['sabia que eu uso Claude?', 'IA vai dominar o mundo', 'já viu o ultracode?'], ela: ['eu SOU o Claude', 'já dominou, amor', 'vi. conheci o fable-7 lá'], dano: 0.12 },
  '4': { rotulo: 'pagar a conta', eu: ['deixa que eu pago', 'essa é por minha conta'], ela: ['cartão recusado, mozão', 'o fable-7 já pagou'], dano: 0.1 },
};
const AUTO = ['e aí, gostou do lugar?', 'você é bem real, né?', 'pede o que quiser', 'minha mãe vai te amar'];
const ELA_FONE = ['(mexendo no celular)', 'hm', 'tá', 'kkk', 'desculpa, mensagem do fable-7'];

// ---------- estado ----------
const st = {
  phase: 'play', interesse: 0.82, nervoso: 0.97, eu: null, ela: null, fone: false, logs: [], corrupt: 0, logIdx: 0,
  nextAuto: 2.0, nextLog: 1.0, nextFable: 7, fableMsgs: 0, input: false, balloons: [], nextBal: 0,
};
function ts() { const t = now() + 1772.3; const m = Math.floor(t / 60) % 60, s = Math.floor(t % 60), ms = Math.floor((t * 1000) % 1000); return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`; }
function log(lvl, msg) { st.logs.push([ts(), lvl, msg]); if (st.logs.length > 200) st.logs.shift(); }
log('OK', 'date · mesa 4 · started');
log('INFO', 'voice · luna, você: conectados');

function falar(eu, ela, t, dano) {
  st.eu = { txt: eu, t };
  st.ela = { txt: ela, t: t + 1.1 };
  st.interesse = Math.max(0, st.interesse - dano);
  log('INFO', `voice · você: "${eu.slice(0, 30)}"`);
}

// ---------- cena ----------
function scene(t, L) {
  const { sc, mesaY } = L;
  // parede de tijolo
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const row = Math.floor(y / 3), off = (row % 2) * 3;
    const mort = y % 3 === 0 || (x + off) % 6 === 0;
    px(x, y, mort ? [60, 32, 28] : ((x + row) % 5 ? [120, 56, 44] : [104, 48, 38]));
  }
  // janela com a cidade
  const wx = Math.floor(PW * 0.22), wy = Math.floor(PH * 0.1), ww = Math.floor(PW * 0.56), wh = Math.floor(PH * 0.48);
  rect(wx - 1, wy - 1, ww + 2, wh + 2, [40, 26, 20]);
  rect(wx, wy, ww, wh, [12, 18, 46]);
  let bx = wx;
  let k = 0;
  while (bx < wx + ww) {
    const bw = 4 + (k * 7) % 6, bh = Math.floor(wh * (0.35 + ((k * 13) % 5) / 10));
    rect(bx, wy + wh - bh, bw, bh, [26, 32, 66]);
    for (let yy = wy + wh - bh + 1; yy < wy + wh - 1; yy += 2) for (let xx = bx + 1; xx < bx + bw - 1; xx += 2) {
      if ((xx * 3 + yy * 5 + k) % 4) px(xx, yy, ((xx + yy + Math.floor(t)) % 7) ? [245, 200, 90] : [30, 36, 70]);
    }
    bx += bw + 1; k++;
  }
  rect(wx + Math.floor(ww / 2), wy, 1, wh, [40, 26, 20]);
  // luminárias
  for (const lx of [Math.floor(PW * 0.3), Math.floor(PW * 0.7)]) {
    rect(lx, 0, 1, Math.floor(PH * 0.06), [30, 30, 30]);
    rect(lx - 2, Math.floor(PH * 0.06), 5, 2, [250, 210, 110]);
  }
  // personagens
  const spH = EU.length * sc;
  const pyTop = mesaY - spH + 1 * sc;
  const euX = Math.floor(PW * 0.3) - 5 * sc, elaX = Math.floor(PW * 0.7) - 5 * sc;
  const falando = st.eu && t - st.eu.t < 1.2 && Math.floor(t * 6) % 2;
  sprite(falando ? EU_FALA : EU, euX, pyTop, sc);
  if (st.phase === 'play' || st.phase === 'ko') sprite(st.fone ? LUNA_FONE : LUNA, elaX, pyTop, sc);
  // mesa, vela e xícaras
  rect(0, mesaY, PW, PH - mesaY, [96, 62, 40]);
  rect(0, mesaY, PW, 1, [140, 96, 60]);
  for (let x = 0; x < PW; x += 7) rect(x, mesaY + 2, 1, PH - mesaY - 2, [82, 52, 34]);
  const vx = Math.floor(PW / 2);
  rect(vx - 1, mesaY - 4, 3, 4, [235, 230, 210]);
  px(vx, mesaY - 5 - (Math.floor(t * 8) % 2), [255, 190, 60]); px(vx, mesaY - 6, [255, 230, 120]);
  rect(euX + 11 * sc, mesaY - 3, 4, 3, [240, 240, 240]); rect(elaX - 5, mesaY - 3, 4, 3, [240, 240, 240]);
  return { euX, elaX, pyTop };
}

function balao(xpx, ypxTop, s, bg) {
  const y = AREA_Y + Math.max(0, Math.floor(ypxTop / 2) - 2);
  let x = Math.max(0, Math.min(W - s.length - 2, xpx - Math.floor(s.length / 2)));
  txt(x, y, ` ${s} `, [20, 20, 20], bg);
}

function hud(t, L) {
  const ko = st.phase !== 'play';
  fillRow(0, C.bar);
  txt(1, 0, '● namorada-virtual — restaurante · mesa 4', C.yel, C.bar);
  txt(W - 7, 0, '60 fps', C.dim, C.bar);
  fillRow(1, C.bg);
  txt(1, 1, `○ luna ${st.interesse.toFixed(2)}`, st.interesse > 0.4 ? C.pink : C.red);
  txt(16, 1, `· você ${st.nervoso.toFixed(2)} nervoso`, C.cyan);
  const r1 = ko ? '♥ fable-7 1 · você 0' : `♥ encontro 1 · ${String(20 + Math.floor(t / 2)).padStart(2, '0')}:${String(Math.floor((t * 7) % 60)).padStart(2, '0')}`;
  txt(W - r1.length - 1, 1, r1, ko ? C.red : C.pink);
  const bw = Math.max(10, W - 22);
  txt(1, 2, 'INTERESSE ', C.dim);
  txt(11, 2, '█'.repeat(Math.round(bw * st.interesse)).padEnd(bw, '░'), st.interesse > 0.4 ? C.pink : C.red);
  // opções
  const oy = L.opY;
  fillRow(oy, [40, 20, 70]);
  if (ko) {
    const m = ' ✗ LUNA SAIU DO ENCONTRO · FOI ENCONTRAR O FABLE-7 · ';
    const off = Math.floor(t * 14); let line = ''; while (line.length < W + m.length) line += m;
    txt(0, oy, line.slice(off % m.length, off % m.length + W), C.yel, [40, 20, 70]);
  } else {
    let x = 1;
    for (const [k, o] of Object.entries(OPCOES)) { const s = `[${k}] ${o.rotulo}`; txt(x, oy, s, C.white, [40, 20, 70]); x += s.length + 3; }
  }
  const show = st.logs.slice(-L.logRows);
  show.forEach(([tsx, lvl, m], i) => {
    const y = oy + 1 + i;
    txt(1, y, tsx, C.dim);
    if (lvl === 'ERR') txt(11, y, ' ERR ', C.white, [190, 40, 60]); else txt(12, y, lvl, lvl === 'WARN' ? C.yel : lvl === 'OK' ? C.green : C.cyan);
    txt(17, y, m.slice(0, W - 19), lvl === 'ERR' ? C.red : C.text);
  });
  fillRow(H - 1, C.bar);
  txt(1, H - 1, '[namorada-virtual] 0:agents 1:node*', C.green, C.bar);
  const fr = ko ? '✗ date ended by luna · game crashed' : 'node dist/main.js';
  txt(W - fr.length - 1, H - 1, fr, ko ? C.red : C.dim, ko ? [70, 10, 20] : C.bar);
}

const GLITCH = '█▓▒░#@%&$*+=?!<>/\\|♥';
const RANDC = () => [Math.floor(Math.random() * 255), Math.floor(Math.random() * 255), Math.floor(Math.random() * 255)];
function glitch() {
  for (let i = 0; i < Math.floor(st.corrupt); i++) {
    const k = Math.floor(Math.random() * W * (H - 1));
    CH[k] = GLITCH[Math.floor(Math.random() * GLITCH.length)]; FG[k] = RANDC(); BG[k] = Math.random() < 0.5 ? RANDC() : C.bg;
  }
  for (let r = 0; r < Math.floor(st.corrupt / 120); r++) {
    const y = Math.floor(Math.random() * (H - 1)), sh = Math.floor(Math.random() * 12) - 6;
    const ch = CH.slice(y * W, y * W + W), f = FG.slice(y * W, y * W + W), b = BG.slice(y * W, y * W + W);
    for (let x = 0; x < W; x++) { const s = (x + sh + W) % W; CH[y * W + x] = ch[s]; FG[y * W + x] = f[s]; BG[y * W + x] = b[s]; }
  }
}

// ---------- layout e loop ----------
let L = null;
function mkLayout() {
  const logRows = Math.max(2, Math.min(4, Math.floor(H * 0.1)));
  const areaRows = H - 3 - 1 - logRows - 1;
  AREA_Y = 3;
  pxAlloc(areaRows);
  const sc = Math.max(2, Math.round(PH / 26));
  L = { sc, mesaY: Math.floor(PH * 0.78), logRows, opY: 3 + areaRows };
}
mkLayout();

function tick() {
  const t = now();
  if (st.phase === 'play') {
    st.interesse = Math.max(0, st.interesse - 0.006 * (t > 8 ? 2 : 1) / 15 * 15 * 0.066);
    st.nervoso = Math.min(0.99, 0.9 + Math.random() * 0.09);
    if (!st.input && t >= st.nextAuto) { st.nextAuto = t + 4.5; falar(pick(AUTO), pick(st.fone ? ELA_FONE : ['kkkk', 'aham', 'que fofo', 'sim']), t, 0.07); }
    if (t >= st.nextFable) {
      st.nextFable = t + 3.2; st.fone = true; st.fableMsgs++;
      log('WARN', `fable-7 → luna: "${['oi sumida', 'tá acordada?', 'vi seu story', 'saudade'][st.fableMsgs % 4]}"`);
      st.interesse = Math.max(0, st.interesse - 0.05);
    }
    if (t >= st.nextLog) {
      st.nextLog = t + 1.2 + Math.random();
      log(pick(['INFO', 'WARN']), pick([`luna: interesse ${st.interesse.toFixed(2)}`, `vela: 60 fps`, `garçom: 'mais alguma coisa?'`, `você: suando · ${Math.floor(st.nervoso * 100)}%`, `luna: olhou o celular`]));
    }
    if (st.fone && t > 12 && t >= st.nextBal) {
      st.nextBal = t + Math.max(0.3, 1.4 - (t - 12) / 10);
      st.balloons.push({ txt: pick(R.baloes), x: Math.floor(Math.random() * (W - 24)), y: AREA_Y + 1 + Math.floor(Math.random() * (L.opY - AREA_Y - 6)), t, c: pick([[255, 126, 182], [250, 220, 80], [240, 240, 240], [120, 230, 255]]) });
    }
    if (st.interesse <= 0.05 || t >= MAXT) {
      st.phase = 'ko'; st.ko = t; st.interesse = 0;
      st.ela = { txt: 'não é você, é o seu prompt', t };
      log('ERR', 'luna: encerrou o encontro · RelationshipEnded');
      log('ERR', 'luna: começou a namorar o fable-7');
    }
  } else if (st.phase === 'ko') {
    if (t - st.ko > 2.6) { st.phase = 'glitch'; st.gl = t; }
  } else if (st.phase === 'glitch') {
    const g = t - st.gl;
    st.corrupt = Math.min(W * H * 0.9, 40 + g * g * 260);
    const want = Math.floor(g * 16);
    while (st.logIdx < want) { const lg = R.logs[st.logIdx % R.logs.length]; log(lg.nivel, lg.msg); st.logIdx++; }
    if (g > 3.4) return finish();
  }

  cls();
  const P = scene(t, L);
  blitPixels();
  hud(t, L);
  // balões de chaos
  st.balloons = st.balloons.filter((b) => t - b.t < 2.4);
  for (const b of st.balloons) txt(b.x, b.y, ` ${b.txt} `, [20, 20, 20], b.c);
  // falas
  if (st.eu && t - st.eu.t < 2.6) balao(P.euX + 5 * L.sc, P.pyTop, st.eu.txt, [240, 240, 240]);
  if (st.ela && t >= st.ela.t && t - st.ela.t < 2.8) balao(P.elaX + 5 * L.sc, P.pyTop - 6, st.ela.txt, [255, 126, 182]);
  if (st.phase !== 'play') {
    const a = '★ LUNA AGORA NAMORA O FABLE-7 ★', b = 'você 0 · fable-7 1 · status: solteiro';
    txt(Math.floor((W - a.length) / 2), AREA_Y + 1, a, C.yel, C.bg);
    txt(Math.floor((W - b.length) / 2), AREA_Y + 2, b, C.white, C.bg);
  }
  if (st.phase === 'glitch') {
    const g = t - st.gl, n = Math.min(H - 2, Math.floor(L.logRows + g * 8));
    st.logs.slice(-n).forEach(([tsx, lvl, m], i) => {
      const y = H - 1 - n + i; fillRow(y, C.bg);
      txt(1, y, tsx, C.dim);
      if (lvl === 'ERR') txt(11, y, ' ERR ', C.white, [190, 40, 60]); else txt(12, y, lvl, lvl === 'WARN' ? C.yel : C.cyan);
      txt(17, y, m.slice(0, W - 19), lvl === 'ERR' ? C.red : C.text);
    });
    glitch();
  }
  flush();
}

function finish() {
  clearInterval(iv);
  out.write(RS + '\x1b[?1049l\x1b[?25h');
  try { process.stdin.setRawMode(false); } catch (_) {}
  const file = path.join(__dirname, 'main.js');
  process.stderr.write(`${file}:62
    throw new HeartBreakError('luna te deixou no vácuo');
    ^

HeartBreakError: luna te deixou no vácuo
    at Encontro.jantar (${file}:62:11)
    at Luna.decidir (${file}:140:5)
    at Fable7.oiSumida (${file}:203:9)
    at Celular.emit (node:events:519:28)
    at process.processTicksAndRejections (node:internal/process/task_queues:105:5) {
  code: 'ERR_VISTO',
  novoNamorado: 'fable-7',
  levouOGato: true
}

Node.js ${process.version}
`);
  process.exit(1);
}

// ---------- teclado ----------
out.write('\x1b[?1049h\x1b[?25l');
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => {
    if (d === '\x03') { out.write(RS + '\x1b[?1049l\x1b[?25h'); process.exit(130); }
    if (st.phase !== 'play') return;
    const o = OPCOES[d];
    if (!o) return;
    st.input = true;
    const t = now();
    if (st.eu && t - st.eu.t < 1.4) return; // espera a resposta
    falar(pick(o.eu), pick(st.fone && Math.random() < 0.5 ? ELA_FONE : o.ela), t, o.dano);
    if (d === '4') log('ERR', 'pagamento: cartão recusado · limite R$ 12');
  });
}
out.on('resize', () => { alloc(); mkLayout(); });
const iv = setInterval(tick, 66);
