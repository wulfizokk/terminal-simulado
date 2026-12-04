#!/usr/bin/env node
// tio-do-zap v1.0.0 — debate no ringue: VOCÊ vs TIO DO ZAP. Jogo em pixel art no terminal.
// Controles: 1 mandar fonte · 2 print da checagem · 3 áudio de 5 min · 4 sair do grupo · Ctrl+C sai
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
  yel: [240, 200, 90], orange: [235, 140, 70], pink: [255, 126, 182], cyan: [100, 200, 255], white: [240, 240, 240],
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

// ---------- sprites ----------
const VOCE = [
  '   hhhh   ', '  hhhhhh  ', '  ssssss  ', '  sEssEs  ', '  ssssss  ', '   smms   ', ' GG ss GG ', ' GGccccGG ',
  '  cccccc  ', '  cccccc  ', '  cccccc  ', '  bbbbbb  ', '  bbbbbb  ', '  ss  ss  ', '  ss  ss  ', '  ss  ss  ', ' kk   kk  ',
];
const VOCE_SOCO = VOCE.map((l, i) => (i === 6 ? ' GG ss    ' : i === 7 ? ' GGccccGGGG' : l));
const TIO = [
  '    ssssss    ', '   hssssssh   ', '   hOOssOOh   ', '   hssssssh   ', '    sMMMMs    ', '    ssmmss    ', '  wwwwwwwwww  ',
  ' swwwwwwwwwws ', 'Pswwwwwwwwwws ', 'Pswwwwwwwwwws ', '  wwwwwwwwww  ', '  wwwwwwwwww  ', '  yyyyyyyyyy  ', '  yyyy  yyyy  ',
  '   ss    ss   ', '   ss    ss   ', '  ccc    ccc  ',
];
const PAL = {
  h: [70, 50, 40], s: [225, 175, 135], E: [20, 20, 20], m: [150, 60, 60], G: [210, 40, 50], c: [60, 110, 210], b: [30, 50, 120],
  k: [240, 240, 240], O: [15, 15, 15], M: [60, 40, 30], w: [245, 245, 245], y: [230, 190, 60], P: [80, 220, 120],
};
function sprite(S, x, y, sc, flip = false) {
  for (let j = 0; j < S.length; j++) for (let i = 0; i < S[j].length; i++) {
    const ch = flip ? S[j][S[j].length - 1 - i] : S[j][i];
    const c = PAL[ch]; if (c) rect(x + i * sc, y + j * sc, sc, sc, c);
  }
}

// ---------- golpes ----------
const OPCOES = {
  '1': { rotulo: 'mandar fonte', eu: ['segue a fonte: artigo de 2019', 'olha o estudo aqui, tio', 'tá na fonte oficial'], tio: ['fonte: confia', 'esse site é comprado', 'vi no zap, é verdade'], dano: 0.05 },
  '2': { rotulo: 'print da checagem', eu: ['print da checagem: FALSO', 'olha o selo de fake', 'checado por 3 sites'], tio: ['checagem é tudo vendida', 'apagaram a verdadeira', 'não confio em print'], dano: 0.06 },
  '3': { rotulo: 'áudio de 5 min', eu: ['(áudio 5:02)', '(áudio 5:02) ouve até o fim', '(áudio 5:02) explicando'], tio: ['(áudio 7:42)', '(áudio 11:10)', 'não ouvi, tava no culto'], dano: 0.04 },
  '4': { rotulo: 'sair do grupo', eu: ['vou sair desse grupo'], tio: ['saiu porque perdeu kkk'], dano: 0 },
};
const TIO_ATAQUES = [
  'água gelada dá choque térmico', 'o zap vai cobrar segunda', 'a NASA confirmou 6 dias de escuridão',
  'BOM DIA (imagem de rosa)', 'no meu tempo era diferente', 'repassa pra 10 pessoas', 'me respeita, sou teu tio',
  'tô só avisando', 'quem te ensinou isso? a faculdade?', 'CAPS LOCK ATIVADO',
];

// ---------- estado ----------
const st = {
  phase: 'play', paciencia: 1, certeza: 1, eu: null, tio: null, euSoco: 0, tioSoco: 0, logs: [], corrupt: 0, logIdx: 0,
  nextTio: 2.4, nextAuto: 3.0, nextLog: 1.2, nextBal: 0, input: false, balloons: [], placarTio: 412,
};
function ts() { const t = now() + 1772.3; const m = Math.floor(t / 60) % 60, s = Math.floor(t % 60), ms = Math.floor((t * 1000) % 1000); return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`; }
function log(lvl, msg) { st.logs.push([ts(), lvl, msg]); if (st.logs.length > 200) st.logs.shift(); }
log('OK', 'ringue · debate do século · started');
log('INFO', 'grupo · Família (47 participantes) assistindo');

function golpe(o, t) {
  st.eu = { txt: pick(o.eu), t }; st.euSoco = t;
  st.certeza = Math.max(0.55, st.certeza - o.dano);
  log('INFO', `você → tio: "${st.eu.txt.slice(0, 32)}"`);
  // contra-ataque: tio regenera ("Encaminhada com frequência")
  st.tio = { txt: pick(o.tio), t: t + 1.0 };
  setTimeout(() => { if (st.phase === 'play') { st.certeza = Math.min(1, st.certeza + o.dano + 0.02); st.tioSoco = now(); } }, 1000 / SPEED);
}

// ---------- cena ----------
function scene(t, L) {
  const { sc, chaoY } = L;
  // plateia
  for (let y = 0; y < chaoY - 14 * sc; y++) for (let x = 0; x < PW; x++) {
    const head = (x % 4 === 1) && (y % 5 === 2);
    const seed = (x * 31 + y * 17) % 7;
    px(x, y, head ? [[230, 180, 140], [180, 120, 90], [120, 80, 60]][seed % 3] : (y % 5 > 2 ? [[60, 40, 90], [40, 60, 110], [90, 40, 50], [40, 80, 60]][seed % 4] : [18, 20, 40]));
  }
  // flashes de celular na plateia
  for (let i = 0; i < 6; i++) { const fx = (i * 53 + Math.floor(t * 3) * 17) % PW, fy = (i * 29 + Math.floor(t * 2) * 11) % Math.max(1, chaoY - 16 * sc); if ((Math.floor(t * 4) + i) % 3 === 0) px(fx, fy, [255, 255, 255]); }
  // holofotes
  rect(0, 0, PW, 1, [40, 40, 60]);
  // ringue: lona
  rect(0, chaoY, PW, PH - chaoY, [150, 160, 190]);
  for (let x = 0; x < PW; x += 6) rect(x, chaoY, 1, PH - chaoY, [135, 145, 175]);
  rect(0, chaoY + Math.floor((PH - chaoY) / 2), PW, 2, [60, 60, 140]);
  // cordas e postes
  const cordas = [[220, 60, 60], [240, 240, 240], [60, 90, 220]];
  cordas.forEach((c, i) => rect(0, chaoY - (4 + i * 4) * sc, PW, Math.max(1, sc - 1), c));
  rect(1, chaoY - 16 * sc, 2, 16 * sc, [200, 60, 60]); rect(PW - 3, chaoY - 16 * sc, 2, 16 * sc, [60, 90, 220]);
  // lutadores
  const euBaseX = Math.floor(PW * 0.3) - 5 * sc, tioBaseX = Math.floor(PW * 0.62) - 7 * sc;
  const ko = st.phase !== 'play';
  const euLunge = t - st.euSoco < 0.25 ? 4 * sc : 0, tioLunge = t - st.tioSoco < 0.25 ? -4 * sc : 0;
  const bob = Math.floor(t * 4) % 2 ? sc : 0;
  if (ko) {
    // você no chão
    rect(euBaseX - 4 * sc, chaoY - 4 * sc, 16 * sc, 3 * sc, [60, 110, 210]);
    rect(euBaseX - 8 * sc, chaoY - 5 * sc, 5 * sc, 4 * sc, [225, 175, 135]);
    rect(euBaseX + 12 * sc, chaoY - 3 * sc, 4 * sc, 2 * sc, [30, 50, 120]);
  } else {
    sprite(euLunge ? VOCE_SOCO : VOCE, euBaseX + euLunge, chaoY - VOCE.length * sc + bob, sc);
  }
  sprite(TIO, tioBaseX + tioLunge, chaoY - TIO.length * sc + (ko ? 0 : bob), sc);
  // rosa do "Bom dia" (golpe final)
  if (ko) {
    const rx = tioBaseX - 6 * sc, ry = chaoY - 22 * sc;
    rect(rx, ry, 4 * sc, 3 * sc, [230, 40, 80]); rect(rx + sc, ry + 3 * sc, sc, 4 * sc, [60, 160, 60]);
  }
  return { euX: euBaseX + 5 * sc, tioX: tioBaseX + 7 * sc, topo: chaoY - 18 * sc };
}

function balao(xpx, ypxTop, s, bg) {
  const y = AREA_Y + Math.max(0, Math.floor(ypxTop / 2) - 2);
  const x = Math.max(0, Math.min(W - s.length - 2, xpx - Math.floor(s.length / 2)));
  txt(x, y, ` ${s} `, [20, 20, 20], bg);
}

function hud(t, L) {
  const ko = st.phase !== 'play';
  fillRow(0, C.bar);
  txt(1, 0, '● tio-do-zap — debate no ringue · almoço de domingo', C.yel, C.bar);
  const rest = Math.max(0, 180 - Math.floor(t * 6));
  const r0 = `RD 1 · ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`;
  txt(W - r0.length - 1, 0, r0, C.text, C.bar);
  fillRow(1, C.bg);
  txt(1, 1, 'VOCÊ 0-0', C.cyan);
  const pr = `${ko ? 413 : st.placarTio}-0 TIO DO ZAP`;
  txt(W - pr.length - 1, 1, pr, C.orange);
  const bw = Math.max(8, Math.floor(W / 2) - 14);
  txt(1, 2, 'PACIÊNCIA ', C.dim);
  txt(11, 2, '█'.repeat(Math.round(bw * st.paciencia)).padEnd(bw, '░'), st.paciencia > 0.35 ? C.green : C.red);
  const cz = `${'█'.repeat(Math.round(bw * st.certeza)).padStart(bw, '░')} CERTEZA`;
  txt(W - cz.length - 1, 2, cz, C.orange);
  const oy = L.opY;
  fillRow(oy, [40, 20, 70]);
  if (ko) {
    const m = ' ★ TIO DO ZAP · CAMPEÃO INVICTO DO GRUPO DA FAMÍLIA · 413-0 · ';
    const off = Math.floor(t * 14); let line = ''; while (line.length < W + m.length) line += m;
    txt(0, oy, line.slice(off % m.length, off % m.length + W), C.yel, [40, 20, 70]);
  } else {
    let x = 1;
    for (const [k, o] of Object.entries(OPCOES)) { const s = `[${k}] ${o.rotulo}`; txt(x, oy, s, C.white, [40, 20, 70]); x += s.length + 2; }
  }
  st.logs.slice(-L.logRows).forEach(([tsx, lvl, m], i) => {
    const y = oy + 1 + i;
    txt(1, y, tsx, C.dim);
    if (lvl === 'ERR') txt(11, y, ' ERR ', C.white, [190, 40, 60]); else txt(12, y, lvl, lvl === 'WARN' ? C.yel : lvl === 'OK' ? C.green : C.cyan);
    txt(17, y, m.slice(0, W - 19), lvl === 'ERR' ? C.red : C.text);
  });
  fillRow(H - 1, C.bar);
  txt(1, H - 1, '[tio-do-zap] 0:agents 1:node*', C.green, C.bar);
  const fr = ko ? '✗ debate ended by tio · você foi removido' : 'node dist/main.js';
  txt(W - fr.length - 1, H - 1, fr, ko ? C.red : C.dim, ko ? [70, 10, 20] : C.bar);
}

const GLITCH = '█▓▒░#@%&$*+=?!<>/\\|';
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
  const sc = Math.max(1, Math.round(PH / 34));
  L = { sc, chaoY: Math.floor(PH * 0.8), logRows, opY: 3 + areaRows };
}
mkLayout();

function ko(t, motivo) {
  st.phase = 'ko'; st.ko = t; st.paciencia = 0;
  st.tio = { txt: 'BOM DIA (imagem de rosa animada)', t };
  log('ERR', `você: nocauteado · ${motivo}`);
  log('ERR', 'grupo: Tio Juca removeu você');
}

function tick() {
  const t = now();
  if (st.phase === 'play') {
    if (t >= st.nextTio) {
      st.nextTio = t + Math.max(1.2, 2.6 - t / 20);
      st.tio = { txt: pick(TIO_ATAQUES), t }; st.tioSoco = t;
      const d = 0.07 + Math.random() * 0.06 + (t > 14 ? 0.03 : 0);
      st.paciencia = Math.max(0, st.paciencia - d);
      log(st.tio.txt.startsWith('BOM DIA') ? 'ERR' : 'WARN', `tio → você: "${st.tio.txt.slice(0, 32)}" · -${Math.round(d * 100)}`);
    }
    if (!st.input && t >= st.nextAuto) { st.nextAuto = t + 3.6; golpe(OPCOES[pick(['1', '2', '3'])], t); }
    if (t >= st.nextLog) {
      st.nextLog = t + 1.3 + Math.random();
      log(pick(['INFO', 'WARN']), pick([`grupo: tia reagiu com joinha`, `primo: "kkkkkkk"`, `vó: "respeita teu tio"`, `tio: digitando...`, `mãe: "parem vocês dois"`, `grupo: 47 visualizaram`]));
    }
    if (t > 10 && t >= st.nextBal) {
      st.nextBal = t + Math.max(0.3, 1.4 - (t - 10) / 10);
      st.balloons.push({ txt: pick(R.baloes), x: Math.floor(Math.random() * Math.max(1, W - 28)), y: AREA_Y + 1 + Math.floor(Math.random() * Math.max(1, L.opY - AREA_Y - 8)), t, c: pick([[255, 126, 182], [250, 220, 80], [240, 240, 240], [120, 230, 255]]) });
    }
    if (st.paciencia <= 0) ko(t, 'paciência esgotada');
    else if (t >= MAXT) ko(t, 'BOM DIA crítico');
  } else if (st.phase === 'ko') {
    if (t - st.ko > 2.8) { st.phase = 'glitch'; st.gl = t; }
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
  st.balloons = st.balloons.filter((b) => t - b.t < 2.4);
  for (const b of st.balloons) txt(b.x, b.y, ` ${b.txt} `, [20, 20, 20], b.c);
  if (st.eu && t - st.eu.t < 2.2 && st.phase === 'play') balao(P.euX, P.topo, st.eu.txt, [240, 240, 240]);
  if (st.tio && t >= st.tio.t && t - st.tio.t < 2.4) balao(P.tioX, P.topo - 6, st.tio.txt, [250, 220, 80]);
  if (st.phase !== 'play') {
    const a = '★ TIO DO ZAP · CAMPEÃO INVICTO ★', b = 'você 0 · tio 413 · status: removido do grupo';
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
  process.stderr.write(`${file}:88
    throw new FamilyGroupError('você foi removido do grupo "Família"');
    ^

FamilyGroupError: você foi removido do grupo "Família"
    at Debate.argumentar (${file}:88:11)
    at TioDoZap.bomDia (${file}:131:5)
    at Corrente.repassar (${file}:207:9)
    at Grupo.emit (node:events:519:28)
    at process.processTicksAndRejections (node:internal/process/task_queues:105:5) {
  code: 'ERR_REMOVIDO_PELO_ADMIN',
  admin: 'Tio Juca',
  ultimaMensagem: 'Bom dia',
  fonte: 'confia'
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
    if (st.eu && t - st.eu.t < 1.2) return;
    if (d === '4') {
      st.eu = { txt: pick(o.eu), t }; st.tio = { txt: pick(o.tio), t: t + 0.8 };
      log('ERR', 'você: saiu do grupo · RageQuit');
      setTimeout(() => { if (st.phase === 'play') ko(now(), 'saiu do grupo'); }, 1400 / SPEED);
      return;
    }
    golpe(o, t);
  });
}
out.on('resize', () => { alloc(); mkLayout(); });
const iv = setInterval(tick, 66);
