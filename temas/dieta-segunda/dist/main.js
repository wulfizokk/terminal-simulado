#!/usr/bin/env node
// dieta-segunda v1.0.0 — "compilado" por 50 agentes. Jogo em pixel art no terminal.
// Controles: ← / A foge da geladeira · espaço bebe água · Ctrl+C sai
'use strict';
const fs = require('fs');
const path = require('path');

const R = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'roteiro.json'), 'utf8'));
const SPEED = parseFloat(process.env.SPEED || '1');
const MAXT = parseFloat(process.env.MAXT || '24');
const out = process.stdout;

let W = out.columns || +process.env.COLS || 80, H = out.rows || +process.env.ROWS || 32;
const RS = '\x1b[0m';
const T0 = Date.now();
const now = () => ((Date.now() - T0) / 1000) * SPEED;

// ---------- buffer de células ----------
let CH, FG, BG;
function alloc() { W = out.columns || +process.env.COLS || 80; H = out.rows || +process.env.ROWS || 32; CH = new Array(W * H); FG = new Array(W * H); BG = new Array(W * H); }
alloc();
const C = {
  bg: [10, 14, 30], text: [200, 205, 220], dim: [100, 110, 140], green: [78, 186, 101], red: [255, 90, 110],
  yel: [240, 200, 90], orange: [215, 119, 87], pink: [255, 126, 182], cyan: [100, 200, 255], white: [240, 240, 240],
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

// ---------- camada de pixels (meio-bloco ▀) ----------
let PX, PW, PH, AREA_Y;
function pxAlloc(rows) { PW = W; PH = rows * 2; PX = new Array(PW * PH).fill(C.bg); }
function px(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < PW && y < PH) PX[y * PW + x] = c; }
function rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, c); }
function blitPixels() {
  const rows = PH / 2;
  for (let r = 0; r < rows; r++) for (let x = 0; x < PW; x++) {
    const k = (AREA_Y + r) * W + x; CH[k] = '▀'; FG[k] = PX[(2 * r) * PW + x]; BG[k] = PX[(2 * r + 1) * PW + x];
  }
}

// ---------- sprites ----------
const SPR = {
  idle: ['   hhhh   ', '  hhhhhh  ', '  ssssss  ', '  sEssEs  ', '  ssssss  ', '   smms   ', '  pppppp  ', ' pppppppp ',
    'sppppppps ', 's pppppp s', '  pppppp  ', '  bbbbbb  ', '  bb  bb  ', '  bb  bb  ', '  bb  bb  ', ' ff   ff  '],
  walk: ['   hhhh   ', '  hhhhhh  ', '  ssssss  ', '  sEssEs  ', '  ssssss  ', '   smms   ', '  pppppp  ', ' pppppppp ',
    'sppppppps ', 's pppppp s', '  pppppp  ', '  bbbbbb  ', '  bb bb   ', ' bb   bb  ', ' bb    bb ', 'ff     ff '],
  reach: ['   hhhh   ', '  hhhhhh  ', '  ssssss  ', '  sEssEs  ', '  ssssss  ', '   sOOs   ', '  ppppppss', ' pppppppp ',
    ' pppppp   ', ' pppppp   ', '  pppppp  ', '  bbbbbb  ', '  bb  bb  ', '  bb  bb  ', '  bb  bb  ', ' ff   ff  '],
};
const PAL = { h: [50, 30, 20], s: [230, 180, 140], E: [20, 20, 20], m: [150, 60, 60], O: [90, 30, 30], p: [70, 120, 210], b: [45, 75, 150], f: [235, 235, 235] };
function sprite(name, x, y, sc) {
  const S = SPR[name];
  for (let j = 0; j < S.length; j++) for (let i = 0; i < S[j].length; i++) {
    const c = PAL[S[j][i]]; if (c) rect(x + i * sc, y + j * sc, sc, sc, c);
  }
}

// ---------- estado ----------
const st = {
  phase: 'play', x: 0, fome: 12, water: 0, walk: 0, lastMove: 0, balloons: [], floats: [], logs: [], ko: 0,
  corrupt: 0, logIdx: 0, nextBal: 1.0, nextLog: 0.4, input: false,
};
function ts() { const t = now() + 1772.3; const m = Math.floor(t / 60) % 60, s = Math.floor(t % 60), ms = Math.floor((t * 1000) % 1000); return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`; }
function log(lvl, msg) { st.logs.push([ts(), lvl, msg]); if (st.logs.length > 200) st.logs.shift(); }
log('INFO', 'dieta · dia 1 · started');
log('OK', 'cardápio carregado · 50 agentes · 1.204 arquivos');

// ---------- cena ----------
function scene(t, layout) {
  const { sc, floorY, fx, fw, fy } = layout;
  // parede
  for (let y = 0; y < floorY; y++) for (let x = 0; x < PW; x++) {
    const tile = (y % 6 === 0) || ((x + (Math.floor(y / 6) % 2) * 3) % 8 === 0);
    px(x, y, tile ? [30, 34, 62] : [22, 26, 50]);
  }
  // janela com lua
  const wx = Math.floor(PW * 0.06), wy = Math.floor(PH * 0.08), ww = Math.floor(PW * 0.24), wh = Math.floor(PH * 0.34);
  rect(wx - 1, wy - 1, ww + 2, wh + 2, [80, 64, 50]);
  rect(wx, wy, ww, wh, [8, 12, 34]);
  for (let i = 0; i < 9; i++) { const sx = wx + ((i * 37) % ww), sy = wy + ((i * 23) % wh); if ((Math.floor(t * 2) + i) % 3) px(sx, sy, [220, 220, 170]); }
  const mr = Math.max(2, Math.floor(wh * 0.18)), mx = wx + Math.floor(ww * 0.7), my = wy + Math.floor(wh * 0.35);
  for (let j = -mr; j <= mr; j++) for (let i = -mr; i <= mr; i++) if (i * i + j * j <= mr * mr) px(mx + i, my + j, [235, 232, 205]);
  rect(wx + Math.floor(ww / 2), wy, 1, wh, [80, 64, 50]);
  // relógio na parede
  const cx = Math.floor(PW * 0.45), cy = Math.floor(PH * 0.14);
  rect(cx, cy, 7 * sc, 4 * sc, [40, 40, 50]);
  // chão xadrez
  for (let y = floorY; y < PH; y++) for (let x = 0; x < PW; x++) px(x, y, ((Math.floor(x / 4) + Math.floor((y - floorY) / 2)) % 2) ? [70, 46, 44] : [92, 62, 56]);
  // geladeira
  const open = st.phase !== 'play' || st.fome > 85;
  const glow = open ? 0.5 + 0.5 * Math.sin(t * 10) : 0;
  if (open) {
    for (let j = -3; j < fw + 3; j++) for (let i = -2; i < 3; i++) { const g = Math.floor(40 + 60 * glow); px(fx - 3 + i, fy + j * 2, [g + 120, g + 110, 60]); }
    rect(fx, fy, fw, floorY - fy, [255, 244, 190]);
    // comidas
    const shelf = Math.floor((floorY - fy) / 4);
    for (let s = 1; s < 4; s++) rect(fx, fy + s * shelf, fw, 1, [200, 190, 150]);
    rect(fx + 2, fy + shelf - 4 * sc, 4 * sc, 3 * sc, [200, 140, 40]); rect(fx + 2, fy + shelf - 5 * sc, 4 * sc, sc, [120, 60, 20]); // pudim
    rect(fx + fw - 6 * sc, fy + 2 * shelf - 3 * sc, 4 * sc, 3 * sc, [230, 130, 50]); // coxinha
    for (let k = 0; k < 4 * sc; k++) rect(fx + 3, fy + 3 * shelf - k - 1, 4 * sc - k, 1, [240, 200, 80]); // pizza
    px(fx + 4, fy + 3 * shelf - 3, [200, 40, 40]); px(fx + 6, fy + 3 * shelf - 2, [200, 40, 40]);
    // porta aberta
    rect(fx + fw, fy, Math.max(3, Math.floor(fw / 4)), floorY - fy, [190, 195, 205]);
  } else {
    rect(fx, fy, fw, floorY - fy, [205, 210, 218]);
    rect(fx + fw - 2, fy, 2, floorY - fy, [160, 166, 178]);
    rect(fx, fy + Math.floor((floorY - fy) * 0.35), fw, 1, [140, 146, 160]);
    rect(fx + 2, fy + 3, 1, 4 * sc, [110, 110, 120]);
    rect(fx + 2, fy + Math.floor((floorY - fy) * 0.45), 1, 6 * sc, [110, 110, 120]);
    // correntes e cadeado (agente astra-8)
    for (let k = 0; k < fw; k += 2) { px(fx + k, fy + Math.floor((floorY - fy) * 0.55) + (k % 4 === 0 ? 0 : 1), [150, 150, 160]); }
    rect(fx + Math.floor(fw / 2) - 2, fy + Math.floor((floorY - fy) * 0.55) - 1, 5, 4, [200, 170, 60]);
  }
  // personagem
  const spH = 16 * sc, py = floorY + 2 - spH;
  const moving = t - st.lastMove < 0.25 || st.phase === 'play';
  const name = st.phase !== 'play' ? 'reach' : (st.fome > 70 && st.x + 12 * sc > fx - 8 * sc ? 'reach' : (moving && Math.floor(t * 6) % 2 ? 'walk' : 'idle'));
  sprite(name, Math.floor(st.x), py, sc);
}

function hud(t, layout) {
  // linha 0: cabeçalho
  fillRow(0, [16, 22, 44]);
  const hora = 6 * 60 + Math.floor(t * 12);
  const hh = String(Math.floor(hora / 60) % 24).padStart(2, '0'), mm = String(hora % 60).padStart(2, '0');
  txt(1, 0, '● dieta-segunda · cardápio de segunda-feira', C.yel, [16, 22, 44]);
  const r0 = `DIA 1 · ${hh}:${mm}`; txt(W - r0.length - 1, 0, r0, C.text, [16, 22, 44]);
  // linha 1: placar
  const ko = st.phase !== 'play';
  const placarL = `VOCÊ ${ko ? '0-48' : '0-47'}`, placarR = `${ko ? '48-0' : '47-0'} GELADEIRA`;
  txt(1, 1, placarL, C.cyan); txt(W - placarR.length - 1, 1, placarR, C.orange);
  // linha 2: barras
  const bw = Math.max(8, Math.floor(W / 2) - 10);
  const foco = Math.max(0, 100 - st.fome);
  txt(1, 2, 'FOCO ', C.dim); txt(6, 2, '█'.repeat(Math.round(bw * foco / 100)).padEnd(bw, '░'), foco > 40 ? C.green : C.red);
  const fl = `${'█'.repeat(Math.round(bw * Math.min(100, st.fome) / 100)).padStart(bw, '░')} FOME`;
  txt(W - fl.length - 1, 2, fl, C.orange);
  // letreiro rolando
  const my = layout.marqueeY;
  fillRow(my, [40, 20, 70]);
  const msg = ko ? ' GELADEIRA VENCE · DIETA ADIADA PARA A PRÓXIMA SEGUNDA ·' : ' SEGUNDA-FEIRA · DIETA · 0 kcal · FOCO TOTAL · SEM AÇÚCAR ·';
  const off = Math.floor(t * 14);
  let line = ''; while (line.length < W + msg.length) line += msg;
  txt(0, my, line.slice(off % msg.length, off % msg.length + W), C.yel, [40, 20, 70]);
  // logs
  const ly = my + 1, nl = layout.logRows;
  const show = st.logs.slice(-nl);
  show.forEach(([tsx, lvl, m], i) => {
    const y = ly + i;
    txt(1, y, tsx, C.dim);
    const col = lvl === 'ERR' ? C.red : lvl === 'WARN' ? C.yel : lvl === 'OK' ? C.green : C.cyan;
    if (lvl === 'ERR') txt(11, y, ' ERR ', C.white, [190, 40, 60]); else txt(12, y, lvl, col);
    txt(17, y, m.slice(0, W - 19), lvl === 'ERR' ? C.red : C.text);
  });
  // rodapé estilo tmux
  fillRow(H - 1, [16, 22, 44]);
  txt(1, H - 1, '[dieta-segunda] 0:agents 1:node*', C.green, [16, 22, 44]);
  const fr = ko ? '✗ dieta ended by geladeira · game crashed' : 'node dist/main.js';
  txt(W - fr.length - 1, H - 1, fr, ko ? C.red : C.dim, ko ? [70, 10, 20] : [16, 22, 44]);
}

function overlays(t, layout) {
  // balões de fala
  st.balloons = st.balloons.filter((b) => t - b.t < b.life);
  for (const b of st.balloons) {
    const s = ` ${b.txt} `;
    txt(b.x, b.y, s, [20, 20, 20], b.c);
  }
  st.floats = st.floats.filter((f) => t - f.t < 1.2);
  for (const f of st.floats) txt(f.x, f.y - Math.floor((t - f.t) * 3), f.txt, C.cyan);
  if (st.phase === 'ko' || st.phase === 'glitch') {
    const a = '★ NOVA CAMPEÃ ★', b = 'GELADEIRA · 48-0 · dieta: null';
    const y = AREA_Y + 1;
    txt(Math.floor((W - a.length) / 2), y, a, C.yel, [10, 14, 30]);
    txt(Math.floor((W - b.length) / 2), y + 1, b, C.white, [10, 14, 30]);
  }
}

const GLITCH = '█▓▒░#@%&$*+=?!<>/\\|';
const RANDC = () => [Math.floor(Math.random() * 255), Math.floor(Math.random() * 255), Math.floor(Math.random() * 255)];
function glitch() {
  const n = Math.floor(st.corrupt);
  for (let i = 0; i < n; i++) {
    const k = Math.floor(Math.random() * W * (H - 1));
    CH[k] = GLITCH[Math.floor(Math.random() * GLITCH.length)]; FG[k] = RANDC(); BG[k] = Math.random() < 0.5 ? RANDC() : C.bg;
  }
  // linhas deslocadas
  for (let r = 0; r < Math.floor(st.corrupt / 120); r++) {
    const y = Math.floor(Math.random() * (H - 1)), sh = Math.floor(Math.random() * 12) - 6;
    const ch = CH.slice(y * W, y * W + W), f = FG.slice(y * W, y * W + W), b = BG.slice(y * W, y * W + W);
    for (let x = 0; x < W; x++) { const s = (x + sh + W) % W; CH[y * W + x] = ch[s]; FG[y * W + x] = f[s]; BG[y * W + x] = b[s]; }
  }
}

// ---------- loop ----------
let layout = null;
function mkLayout() {
  const logRows = Math.max(2, Math.min(4, Math.floor(H * 0.1)));
  const areaRows = H - 3 - 1 - logRows - 1;
  AREA_Y = 3;
  pxAlloc(areaRows);
  const sc = Math.max(1, Math.floor(PH / 46));
  const floorY = Math.floor(PH * 0.78);
  const fw = Math.max(10, Math.floor(PW * 0.17)), fx = Math.floor(PW * 0.76), fy = Math.floor(PH * 0.2);
  layout = { sc, floorY, fx, fw, fy, logRows, marqueeY: 3 + areaRows };
  if (!st.x) st.x = Math.floor(PW * 0.08);
}
mkLayout();

let last = now();
function tick() {
  const t = now(), dt = Math.min(0.1, t - last); last = t;
  const L = layout, sc = L.sc;
  if (st.phase === 'play') {
    st.fome += dt * (3.6 + (t > 8 ? 2.4 : 0) + (st.input ? 0 : 1.5));
    const pull = (4 + st.fome * 0.16) * sc;
    st.x += pull * dt;
    st.x = Math.max(1, st.x);
    if (t >= st.nextBal) {
      st.nextBal = t + Math.max(0.25, 1.5 - st.fome / 80);
      const tx = R.baloes[Math.floor(Math.random() * R.baloes.length)];
      st.balloons.push({ txt: tx, x: Math.max(0, Math.floor(W * 0.35 + Math.random() * W * 0.5) - tx.length), y: AREA_Y + 2 + Math.floor(Math.random() * (L.marqueeY - AREA_Y - 6)), t, life: 2.4, c: [[255, 126, 182], [250, 220, 80], [240, 240, 240], [120, 230, 255]][Math.floor(Math.random() * 4)] });
    }
    if (t >= st.nextLog) {
      st.nextLog = t + 0.9 + Math.random() * 0.8;
      const f = Math.floor(st.fome);
      const pool = [['WARN', `fome: ${f}% · aumentando`], ['INFO', `geladeira: porta piscou`], ['WARN', `geladeira: distância ${Math.max(0, Math.floor((L.fx - st.x) / sc))}px`], ['INFO', `foco: ${Math.max(0, 100 - f)}%`], ['WARN', `estômago: ronco detectado · ${f} dB`]];
      const p = pool[Math.floor(Math.random() * pool.length)]; log(p[0], p[1]);
    }
    const touch = st.x + 10 * sc >= L.fx - 1;
    if (touch || st.fome >= 100 || t >= MAXT) {
      st.phase = 'ko'; st.ko = t; st.x = L.fx - 9 * sc; st.fome = 100;
      log('ERR', 'dieta: geladeira alcançada · DoorOpenException');
      log('ERR', 'segunda: abortada às ' + (6 + Math.floor(t * 12 / 60)) + 'h · SIGFOME');
    }
  } else if (st.phase === 'ko') {
    if (t - st.ko > 2.4) { st.phase = 'glitch'; st.gl = t; }
  } else if (st.phase === 'glitch') {
    const g = t - st.gl;
    st.corrupt = Math.min(W * H * 0.9, 40 + g * g * 260);
    // chuva de logs do roteiro
    const want = Math.floor(g * 16);
    while (st.logIdx < want) { const lg = R.logs[st.logIdx % R.logs.length]; log(lg.nivel, lg.msg); st.logIdx++; }
    if (g > 3.4) return finish();
  }

  cls();
  scene(t, L);
  blitPixels();
  hud(t, L);
  // na fase glitch os logs invadem a tela
  if (st.phase === 'glitch') {
    const g = t - st.gl, n = Math.min(H - 2, Math.floor(L.logRows + g * 8));
    const show = st.logs.slice(-n);
    show.forEach(([tsx, lvl, m], i) => {
      const y = H - 1 - n + i; fillRow(y, C.bg);
      txt(1, y, tsx, C.dim);
      if (lvl === 'ERR') txt(11, y, ' ERR ', C.white, [190, 40, 60]); else txt(12, y, lvl, lvl === 'WARN' ? C.yel : C.cyan);
      txt(17, y, m.slice(0, W - 19), lvl === 'ERR' ? C.red : C.text);
    });
  }
  overlays(t, L);
  if (st.phase === 'glitch') glitch();
  flush();
}

function finish() {
  clearInterval(iv);
  out.write(RS + '\x1b[?1049l\x1b[?25h');
  try { process.stdin.setRawMode(false); } catch (_) {}
  const file = path.join(__dirname, 'main.js');
  process.stderr.write(`${file}:47
    throw new SigFomeError('geladeira venceu na ' + rodada + 'ª segunda');
    ^

SigFomeError: geladeira venceu na 48ª segunda
    at Segunda.comecar (${file}:47:11)
    at Dieta.run (${file}:112:5)
    at Cozinha.<anonymous> (${file}:203:9)
    at Geladeira.emit (node:events:519:28)
    at process.processTicksAndRejections (node:internal/process/task_queues:105:5) {
  code: 'ERR_DIETA_ADIADA',
  proximaTentativa: 'segunda que vem',
  calorias: Infinity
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
    st.input = true;
    const sc = layout.sc;
    if (d === '\x1b[D' || d === 'a' || d === 'A') { st.x -= 4 * sc; st.lastMove = now(); }
    if (d === '\x1b[C' || d === 'd' || d === 'D') { st.x += 3 * sc; st.lastMove = now(); }
    if (d === ' ') {
      st.water++; st.fome = Math.max(0, st.fome - 7);
      st.floats.push({ txt: '+ água', x: Math.floor(st.x / 1) + 2, y: AREA_Y + Math.floor((layout.floorY - 16 * sc) / 2) - 1, t: now() });
      log('INFO', `água: +1 copo · total ${st.water}`);
      if (st.water === 3) log('WARN', 'água: meta 3L · 3 copos detectados');
    }
  });
}
out.on('resize', () => { alloc(); mkLayout(); });
const iv = setInterval(tick, 66);
