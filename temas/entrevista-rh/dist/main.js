#!/usr/bin/env node
// entrevista-rh v1.0.0 — entrevista de emprego com o RH, em pixel art no terminal.
// Controles: 1 falar do Claude · 2 pretensão salarial · 3 maior defeito · 4 pedir home office · Ctrl+C sai
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const R = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'roteiro.json'), 'utf8'));
const SPEED = parseFloat(process.env.SPEED || '1');
const MAXT = parseFloat(process.env.MAXT || '30');
const out = process.stdout;

let W = out.columns || +process.env.COLS || 80, H = out.rows || +process.env.ROWS || 32;
const RS = '\x1b[0m';
const T0 = Date.now();
const now = () => ((Date.now() - T0) / 1000) * SPEED;
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const fmt = (n) => Math.round(n).toLocaleString('pt-BR');

// ---------- buffer de células ----------
let CH, FG, BG;
function alloc() { W = out.columns || +process.env.COLS || 80; H = out.rows || +process.env.ROWS || 32; CH = new Array(W * H); FG = new Array(W * H); BG = new Array(W * H); }
alloc();
const C = {
  bg: [12, 14, 22], bar: [24, 26, 38], text: [205, 208, 220], dim: [105, 110, 130], green: [78, 186, 101], red: [255, 90, 110],
  yel: [240, 200, 90], orange: [235, 140, 70], pink: [255, 126, 182], cyan: [100, 200, 255], white: [240, 240, 240],
  caixa: [20, 22, 34], opc: [44, 30, 80], vermelho: [170, 25, 45],
};
function cls() { for (let i = 0; i < W * H; i++) { CH[i] = ' '; FG[i] = C.text; BG[i] = C.bg; } }
function txt(x, y, s, fg = C.text, bg = null) {
  if (y < 0 || y >= H) return;
  for (let i = 0; i < s.length; i++) {
    const xx = x + i; if (xx < 0 || xx >= W) continue;
    const k = y * W + xx; CH[k] = s[i]; FG[k] = fg; if (bg) BG[k] = bg;
  }
}
function fillRow(y, bg) { if (y < 0 || y >= H) return; for (let x = 0; x < W; x++) { const k = y * W + x; CH[k] = ' '; BG[k] = bg; } }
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
// ruído fixo por posição: dá o ar de "foto pixelizada" em vez de cor chapada
const noise = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const shade = (c, n, f = 1) => c.map((v) => Math.max(0, Math.min(255, Math.round(v * f + (n - 0.5) * 30))));

// ---------- sprites ----------
const RH = [
  '     hhhhhh     ', '    hhhhhhhh    ', '   hhhhhhhhhh   ', '   hssssssssh   ', '   hggggggggh   ', '   hglEggElgh   ',
  '   hssssssssh   ', '    ssmmmmss    ', '     ssssss     ', '      ssss      ', '   bbbwwwwbbb   ', '  bbbbwwwwbbbb  ',
  ' bbbbbwwwwbbbbb ', ' bbbbbbwwbbbbbb ', ' bbbbbbbbbbbbbb ', ' bbbbccccccbbbb ', ' sbbbcppppcbbbs ', '  bbbcppppcbbb  ',
];
const VOCE = [
  '   hhhhh    ', '  hhhhhhh   ', '  hhssssss  ', '  hsssEsss  ', '  hsssssss  ', '   sssmss   ', '    ssss    ',
  '  JJJtJJJ   ', '  JJJtJJJJ  ', ' JJJJtJJJJJ ', ' JJJJJJJJsJ ', ' JJJJJJJJJ  ', ' JJJJJJJJJ  ', ' pppppppppp ',
  ' pppppppppp ', '       pp   ', '       pp   ', '      kkkk  ',
];
const PAL = {
  h: [72, 48, 36], s: [222, 172, 134], g: [30, 30, 34], l: [205, 225, 240], E: [25, 25, 25], m: [170, 60, 70], b: [92, 52, 110], w: [240, 240, 240],
  c: [150, 100, 60], p: [245, 245, 235], J: [34, 44, 74], t: [200, 40, 50], k: [25, 20, 20],
};
function sprite(S, x, y, sc, caos = 0, t = 0) {
  for (let j = 0; j < S.length; j++) {
    // no caos as linhas do sprite se soltam
    const dx = caos ? Math.round((noise(j, Math.floor(t * 9)) - 0.5) * caos * 16) : 0;
    const dy = caos && j < 9 ? -Math.round(caos * 6 * noise(j + 3, 1)) : 0;
    for (let i = 0; i < S[j].length; i++) {
      const c = PAL[S[j][i]]; if (!c) continue;
      const borda = Math.abs(i - S[j].length / 2) / (S[j].length / 2);
      for (let v = 0; v < sc; v++) for (let u = 0; u < sc; u++) {
        const X = x + i * sc + u + dx, Y = y + j * sc + v + dy;
        px(X, Y, shade(c, noise(Math.floor(X / 2), Math.floor(Y / 2)), 1.05 - borda * 0.25));
      }
    }
  }
}

// ---------- falas ----------
const PERGUNTAS = [
  'Fale um pouco sobre você.', 'Onde você se vê daqui a 5 anos?', 'Por que devemos contratar você?',
  'Você tem 5 anos de experiência numa IA de 2025?', 'Topa trabalhar sábado "de vez em quando"?',
  'Aqui somos uma família. Tudo bem pra você?', 'Você sabe Excel avançado?', 'Qual é o seu maior defeito?',
];
const OPCOES = {
  '1': { rotulo: 'falar do Claude', eu: ['eu orquestro 50 agentes de IA', 'meu time é o Claude', 'faço 10x mais com IA'], rh: ['Então pra que contratar você?', 'O Claude pode vir na próxima entrevista?', 'A vaga é pro Claude, então.'], dano: 0.12, humor: 'confuso' },
  '2': { rotulo: 'pretensão salarial', eu: ['R$ 8 mil', 'o piso da categoria', 'a combinar'], rh: ['A vaga paga R$ 1.800 e VR de R$ 12.', 'Temos frutas na copa.', 'Pagamos em experiência.'], dano: 0.14, humor: 'ofendido' },
  '3': { rotulo: 'maior defeito', eu: ['sou perfeccionista', 'trabalho demais', 'sou sincero demais'], rh: ['Clichê detectado.', 'Anotado: arrogante.', 'Mesma resposta de 4.096 candidatos.'], dano: 0.1, humor: 'entediado' },
  '4': { rotulo: 'pedir home office', eu: ['dá pra ser home office?'], rh: ['A vaga é 100% presencial.'], dano: 1, humor: 'chocado' },
};

// ---------- estado ----------
const st = {
  phase: 'play', fala: null, eu: null, aderencia: 1, nervos: 0.2, humor: 'neutro', cand: 1, logs: [], agenda: [], input: false,
  esperando: false, motivo: '', corrupt: 0, logIdx: 0, perg: 0, timeouts: 0,
};
function ts() { const t = now() + 3291.7; const h = 9 + Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = Math.floor(t % 60), ms = Math.floor((t * 1000) % 1000); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`; }
function log(lvl, msg) { st.logs.push([ts(), lvl, msg]); if (st.logs.length > 300) st.logs.shift(); }
const agenda = (dt, fn) => st.agenda.push([now() + dt, fn]);
log('INFO', 'player   spawn · sala de reunião 4B · cadeira 1/1');
log('INFO', 'rh       online · cargo: Analista de Talentos Sr.');

function perguntar() {
  if (st.phase !== 'play') return;
  const p = PERGUNTAS[st.perg++ % PERGUNTAS.length];
  st.fala = { quem: 'rh', txt: p, t: now() };
  st.esperando = true;
  log('INFO', `rh       pergunta · "${p.slice(0, 40)}"`);
  if (!st.input) agenda(3.2, () => { if (st.esperando && !st.input) responder(pick(['1', '2', '3'])); });
}
function responder(k) {
  if (st.phase !== 'play' || !st.esperando) return;
  const o = OPCOES[k]; st.esperando = false;
  st.eu = { txt: pick(o.eu), t: now() };
  st.nervos = Math.min(1, st.nervos + 0.12);
  log('INFO', `player   resposta · "${st.eu.txt}"`);
  agenda(1.3, () => {
    if (st.phase !== 'play') return;
    st.fala = { quem: 'rh', txt: pick(o.rh), t: now() };
    st.humor = o.humor;
    st.aderencia = Math.max(0, st.aderencia - o.dano);
    st.cand *= 8;
    log(k === '4' ? 'ERR' : 'WARN', `rh       humor: ${o.humor} · aderência ${Math.round(st.aderencia * 100)}%`);
    log('WARN', `fila     candidatos: ${fmt(st.cand)} · vagas: 1`);
    if (k === '4') { st.motivo = 'pediu home office'; agenda(1.6, () => caos()); return; }
    if (st.aderencia <= 0) { st.motivo = 'perfil não aderente à vaga'; agenda(1.6, () => caos()); return; }
    agenda(2.4, perguntar);
  });
}
function caos() {
  if (st.phase !== 'play') return;
  st.phase = 'caos'; st.tc = now();
  if (!st.motivo) st.motivo = pick(['superqualificado para a vaga', 'perfil não aderente à vaga']);
  st.fala = { quem: 'rh', txt: 'Obrigada. A gente te dá um retorno.', t: now() };
  log('ERR', 'physics  joint cadeira.encosto broke · impulse 4.1e3 N·s');
  log('ERR', 'render   frame split at x=114 · sprite rh detached');
}

// ---------- cena ----------
function cena(t, L) {
  const { sc, chao } = L;
  const caosN = st.phase === 'caos' ? Math.min(1, (t - st.tc) / 2.4) : 0;
  // parede com textura leve
  for (let y = 0; y < chao; y++) for (let x = 0; x < PW; x++) px(x, y, shade([188, 196, 210], noise(x >> 1, y >> 1), 1 - y / chao * 0.12));
  // janela com a cidade
  const jx = Math.floor(PW * 0.05), jy = 3, jw = Math.floor(PW * 0.3), jh = Math.floor(chao * 0.5);
  rect(jx - 1, jy - 1, jw + 2, jh + 2, [90, 95, 110]);
  for (let y = 0; y < jh; y++) rect(jx, jy + y, jw, 1, [120 + y * 2, 170 + y, 230]);
  for (let i = 0; i < jw; i += 5) { const bh = 5 + Math.floor(noise(i, 7) * jh * 0.7); rect(jx + i, jy + jh - bh, 4, bh, shade([70, 82, 110], noise(i, 3))); for (let w = 2; w < bh - 2; w += 3) if (noise(i, w) > 0.5) px(jx + i + 1 + (w % 2), jy + jh - bh + w, [250, 230, 150]); }
  rect(jx + Math.floor(jw / 2), jy, 1, jh, [90, 95, 110]);
  // relógio
  const rx = Math.floor(PW * 0.47), ry = 4;
  rect(rx, ry, 6, 6, [240, 240, 240]); rect(rx + 3, ry + 1, 1, 3, [30, 30, 30]); rect(rx + 3, ry + 3, 2, 1, [200, 40, 40]);
  // quadro branco com gráfico descendo
  const qx = Math.floor(PW * 0.6), qy = 3, qw = Math.floor(PW * 0.3), qh = Math.floor(chao * 0.38);
  rect(qx - 1, qy - 1, qw + 2, qh + 2, [140, 145, 160]); rect(qx, qy, qw, qh, [250, 250, 250]);
  for (let i = 0; i < qw - 4; i++) px(qx + 2 + i, qy + 3 + Math.floor((i / qw) * (qh - 6)) + (i % 7 < 3 ? 1 : 0), [210, 50, 60]);
  // planta
  const plx = PW - 6;
  rect(plx, chao - 8, 5, 8, [150, 90, 60]);
  for (let i = 0; i < 14; i++) px(plx + 2 + Math.round(Math.sin(i * 1.7) * 3), chao - 9 - Math.floor(i / 2) - (Math.floor(t * 2 + i) % 2), [60, 150 + (i % 3) * 20, 70]);
  // chão (carpete)
  for (let y = chao; y < PH; y++) for (let x = 0; x < PW; x++) px(x, y, shade([82, 86, 104], noise(x, y)));
  // RH atrás da mesa
  const mesaY = chao - 7 * sc;
  const rhX = Math.floor(PW * 0.68) - 8 * sc, rhY = mesaY - 13 * sc + (Math.floor(t * 1.5) % 2);
  sprite(RH, rhX, rhY, sc, caosN, t);
  // mesa e notebook
  const mx = Math.floor(PW * 0.44), mw = Math.floor(PW * 0.5);
  rect(mx, mesaY, mw, 2 * sc, [120, 80, 50]);
  for (let y = mesaY + 2 * sc; y < chao + 2 * sc; y++) rect(mx + 2, y, mw - 4, 1, shade([96, 62, 38], noise(y, 2)));
  const nx = mx + 3 * sc;
  rect(nx, mesaY - 5 * sc, 8 * sc, 5 * sc, [160, 165, 175]); rect(nx + sc, mesaY - 4 * sc, 6 * sc, 3 * sc, [60, 120, 220]);
  rect(nx + 3 * sc, mesaY - 3 * sc, 2 * sc, sc, [235, 150, 90]);
  // caneca "SOMOS UMA FAMÍLIA"
  rect(mx + mw - 6 * sc, mesaY - 3 * sc, 3 * sc, 3 * sc, [240, 240, 240]);
  // você na cadeira (de lado, olhando pra RH)
  const vx = Math.floor(PW * 0.2), vy = chao + 2 * sc - VOCE.length * sc;
  rect(vx - 2 * sc, vy + 7 * sc, 2 * sc, 11 * sc, [40, 40, 48]); // encosto
  rect(vx - sc, chao - 2 * sc, 12 * sc, 2 * sc, [40, 40, 48]);
  sprite(VOCE, vx, vy, sc, caosN, t + 1);
  // gotas de suor
  const ng = Math.floor(st.nervos * 4);
  for (let i = 0; i < ng; i++) { const gy = (Math.floor(t * 6) + i * 3) % 6; px(vx + 9 * sc + i, vy + sc + gy, [120, 200, 255]); }
  return { euX: vx + 6 * sc, euTopo: vy };
}

function hud(t, L) {
  const caos = st.phase === 'caos';
  // barra do topo: nome · cena e fps
  fillRow(0, C.bar);
  txt(1, 0, '● entrevista-rh · sala de reunião 4B · 09:00', C.yel, C.bar);
  const g = caos ? t - st.tc : 0;
  const fps = caos ? Math.max(3, Math.round(60 - g * 24)) : 59 + (Math.floor(t * 3) % 2);
  const fr = `${fps} fps · ${(1000 / fps).toFixed(1)}ms`;
  txt(W - fr.length - 1, 0, fr, fps > 40 ? C.green : fps > 15 ? C.yel : C.red, C.bar);
  // linha de estado
  fillRow(1, C.bg);
  txt(1, 1, `rh: online · humor: ${st.humor}`, C.text);
  const cd = `vaga 1 · candidatos ${fmt(st.cand)}`;
  txt(W - cd.length - 1, 1, cd, st.cand > 1e4 ? C.red : C.dim);
  const bw = Math.max(8, Math.floor(W / 2) - 16);
  fillRow(2, C.bg);
  txt(1, 2, 'NERVOSISMO ', C.dim);
  txt(12, 2, '█'.repeat(Math.round(bw * st.nervos)).padEnd(bw, '░'), st.nervos > 0.6 ? C.red : C.yel);
  const ad = `${'█'.repeat(Math.round(bw * st.aderencia)).padStart(bw, '░')} ADERÊNCIA`;
  txt(W - ad.length - 1, 2, ad, st.aderencia > 0.35 ? C.green : C.red);
  // caixa de diálogo com máquina de escrever
  const dy = L.dialY;
  fillRow(dy, C.caixa); fillRow(dy + 1, C.caixa);
  if (st.fala) {
    const n = Math.floor((t - st.fala.t) * 34);
    txt(1, dy, ` ${st.fala.quem} `, C.white, [150, 60, 120]);
    txt(2, dy + 1, st.fala.txt.slice(0, n).slice(0, W - 4), C.white, C.caixa);
    if (n < st.fala.txt.length && Math.floor(t * 8) % 2) txt(2 + Math.min(n, W - 5), dy + 1, '▌', C.white, C.caixa);
  }
  fillRow(dy + 2, C.opc);
  if (st.phase === 'play') {
    let x = 1;
    for (const [k, o] of Object.entries(OPCOES)) { const s = `[${k}] ${o.rotulo}`; txt(x, dy + 2, s, st.esperando ? C.white : C.dim, C.opc); x += s.length + 2; }
  } else txt(1, dy + 2, 'aguardando retorno do RH…', C.dim, C.opc);
  // console
  const cy = dy + 3;
  fillRow(cy, C.bg);
  txt(0, cy, '─ console · npm start ' + '─'.repeat(W), C.dim);
  st.logs.slice(-L.logRows).forEach(([tsx, lvl, m], i) => linhaLog(cy + 1 + i, tsx, lvl, m));
  fillRow(H - 1, C.bar);
  txt(1, H - 1, '[entrevista-rh] 0:agents 1:zsh*', C.green, C.bar);
  txt(W - 18, H - 1, 'node dist/main.js', C.dim, C.bar);
}
function linhaLog(y, tsx, lvl, m) {
  fillRow(y, C.bg);
  if (lvl === 'RAW') { txt(1, y, m.slice(0, W - 2), m.startsWith('    at') ? C.dim : C.red); return; }
  txt(1, y, tsx, C.dim);
  if (lvl === 'ERR') txt(14, y, ' ERR ', C.white, [190, 40, 60]); else txt(15, y, lvl, lvl === 'WARN' ? C.yel : C.cyan);
  txt(20, y, m.slice(0, W - 21), lvl === 'ERR' ? C.red : C.text);
}

const GLITCH = '█▓▒░#@%&$*+=?!<>/\\|';
const RANDC = () => [Math.floor(Math.random() * 255), Math.floor(Math.random() * 255), Math.floor(Math.random() * 255)];
function glitch(n) {
  for (let i = 0; i < Math.floor(n); i++) {
    const k = Math.floor(Math.random() * W * (H - 1));
    CH[k] = GLITCH[Math.floor(Math.random() * GLITCH.length)]; FG[k] = RANDC(); BG[k] = Math.random() < 0.5 ? RANDC() : C.bg;
  }
  for (let r = 0; r < Math.floor(n / 120); r++) {
    const y = Math.floor(Math.random() * (H - 1)), sh = Math.floor(Math.random() * 12) - 6;
    const ch = CH.slice(y * W, y * W + W), f = FG.slice(y * W, y * W + W), b = BG.slice(y * W, y * W + W);
    for (let x = 0; x < W; x++) { const s = (x + sh + W) % W; CH[y * W + x] = ch[s]; FG[y * W + x] = f[s]; BG[y * W + x] = b[s]; }
  }
}

// ---------- tela do crash: erros reais com o tema ----------
const user = os.userInfo().username, cwd = process.cwd().replace(/\\/g, '/');
const REAIS = [
  ['ERR', 'player   TypeError: Cannot read properties of undefined (reading \'salario\')'],
  ['RAW', `    at negociar (${cwd}/src/salario.ts:14:27)`],
  ['RAW', `    at Entrevista.onResposta (${cwd}/src/entrevista.ts:88:9)`],
  ['RAW', `remote: Permission to voce/carreira.git denied to ${user}.`],
  ['RAW', 'fatal: unable to access \'https://github.com/voce/carreira.git/\': The requested URL returned error: 403'],
  ['RAW', 'API Error: 403 {"type":"error","error":{"type":"permission_error","message":"perfil não aderente à vaga"}}'],
  ['RAW', 'Request timeout for icmp_seq 629'],
  ['RAW', 'Request timeout for icmp_seq 630'],
  ['RAW', 'ssh: connect to host vagas.empresa.com.br port 22: Connection refused'],
  ['RAW', `${user}@vagas.empresa.com.br: Permission denied (publickey).`],
  ['RAW', 'zsh: permission denied: trabalhar'],
  ['RAW', 'Request timeout for icmp_seq 631'],
];
function telaReprovado(t) {
  const g = t - st.tr;
  const want = Math.floor(g * 14);
  while (st.logIdx < want) {
    const i = st.logIdx++;
    if (i % 2 === 0 && REAIS[i / 2]) { const [l, m] = REAIS[i / 2]; log(l, m); }
    else { const lg = R.logs[Math.floor(i / 2) % R.logs.length]; log(lg.nivel, lg.msg.padEnd(8)); }
    st.timeouts += 97 + Math.floor(Math.random() * 120);
  }
  st.cand = g < 1 ? 1048576 : 4294967296;
  cls();
  fillRow(0, C.vermelho); fillRow(1, [40, 8, 16]);
  txt(1, 0, ' REPROVADO · pelo RH ', C.white, [230, 50, 70]);
  const mt = `motivo: ${st.motivo}`;
  txt(W - mt.length - 1, 0, mt, C.white, C.vermelho);
  txt(1, 1, 'duração: permanente · recurso: não permitido · retorno: "a gente te liga"', [255, 170, 180], [40, 8, 16]);
  const n = H - 3;
  st.logs.slice(-n).forEach(([tsx, lvl, m], i) => linhaLog(2 + i, tsx, lvl, m));
  fillRow(H - 1, C.vermelho);
  txt(1, H - 1, `✗ vaga encerrada · candidatos: ${fmt(st.cand)} · você: arquivado`, C.white, C.vermelho);
  const to = `timeouts ${fmt(st.timeouts)}`;
  txt(W - to.length - 1, H - 1, to, C.white, C.vermelho);
  glitch(Math.max(0, (g - 1.2) * (g - 1.2) * 300));
}

// ---------- tela final: o "app" do tema ----------
const PORTAL = [
  ['12/03', 'Dev Júnior', 'Acme Tech', 'NÃO FOI DESSA VEZ', [200, 40, 60]],
  ['19/05', 'Estagiário de IA', 'Startup X', 'EXIGE 5 ANOS DE XP', [200, 120, 30]],
  ['02/07', 'Dev Pleno', 'Banco Y', 'VAGA CONGELADA', [50, 110, 200]],
  ['14/08', 'Trainee', 'Varejo Z', 'VISUALIZADA (há 3 anos)', [120, 120, 130]],
  ['30/09', 'Prompt Engineer', 'Agência K', 'PREENCHIDA PELO CLAUDE', [140, 70, 200]],
  ['05/12', 'Dev Júnior', 'Sala 4B', 'REPROVADO', [230, 30, 50]],
];
function telaPortal(t) {
  const g = t - st.tp;
  cls();
  const y0 = Math.max(1, Math.floor(H / 2) - 7);
  const x0 = Math.max(1, Math.floor((W - 72) / 2));
  txt(x0, y0, ' PORTAL DE VAGAS ', [20, 20, 20], C.yel);
  txt(x0 + 18, y0, '· minhas candidaturas', C.yel);
  txt(x0 + 60, y0, '09:31', C.yel);
  txt(x0, y0 + 2, 'DATA   VAGA               EMPRESA      STATUS', C.dim);
  PORTAL.forEach(([d, v, e, s, cor], i) => {
    if (g < 0.3 + i * 0.28) return;
    const y = y0 + 3 + i;
    const ult = i === PORTAL.length - 1;
    txt(x0, y, d, C.text); txt(x0 + 7, y, v.padEnd(18), C.white); txt(x0 + 26, y, e.padEnd(12), C.text);
    txt(x0 + 39, y, ` ${s} `, C.white, (!ult || Math.floor(t * 3) % 2) ? cor : C.bg);
  });
  if (g > 2.2) {
    txt(x0, y0 + 11, `*Você tem ${fmt(4294967296)} candidaturas em análise.`, C.dim);
    txt(x0, y0 + 12, `*Motivo da última: ${st.motivo}. Retorno estimado: nunca.`, C.dim);
  }
}

// ---------- layout e loop ----------
let L = null;
function mkLayout() {
  const logRows = Math.max(3, Math.min(6, Math.floor(H * 0.15)));
  const areaRows = Math.max(8, H - 3 - 3 - 1 - logRows - 1);
  AREA_Y = 3;
  pxAlloc(areaRows);
  const sc = Math.max(1, Math.round(PH / 40));
  L = { sc, chao: Math.floor(PH * 0.84), logRows, dialY: 3 + areaRows };
}
mkLayout();
agenda(0.8, perguntar);
let nextLog = 1.5;

function tick() {
  const t = now();
  st.agenda.sort((a, b) => a[0] - b[0]);
  while (st.agenda.length && st.agenda[0][0] <= t) st.agenda.shift()[1]();
  if (st.phase === 'play') {
    if (t >= nextLog) {
      nextLog = t + 1.2 + Math.random();
      log(pick(['INFO', 'INFO', 'WARN']), pick(['rh       anotando no caderno', 'rh       olhou o relógio', 'player   suor · 2 gotas/s', 'rh       "hmm" · tom: neutro', 'ar-cond  17°C · player tremendo', 'cadeira  rangeu · 72 dB', 'rh       clicou a caneta 14x', 'player   ajeitou a gravata']));
    }
    if (t >= MAXT) caos();
  } else if (st.phase === 'caos') {
    if (t - st.tc > 3) { st.phase = 'reprovado'; st.tr = t; }
  } else if (st.phase === 'reprovado') {
    if (t - st.tr > 4) { st.phase = 'portal'; st.tp = t; }
  } else if (st.phase === 'portal') {
    if (t - st.tp > 5) return finish();
  }

  if (st.phase === 'reprovado') { telaReprovado(t); return flush(); }
  if (st.phase === 'portal') { telaPortal(t); return flush(); }
  cls();
  const P = cena(t, L);
  blitPixels();
  hud(t, L);
  if (st.eu && t - st.eu.t < 2.4) {
    const s = ` ${st.eu.txt} `, y = AREA_Y + Math.max(0, Math.floor(P.euTopo / 2) - 2);
    txt(Math.max(0, Math.min(W - s.length, P.euX - Math.floor(s.length / 2))), y, s, [20, 20, 20], [240, 240, 240]);
  }
  if (st.phase === 'caos') glitch((t - st.tc) * 90);
  flush();
}

function finish() {
  clearInterval(iv);
  out.write(RS + '\x1b[?1049l\x1b[?25h');
  try { process.stdin.setRawMode(false); } catch (_) {}
  const file = path.join(__dirname, 'main.js');
  process.stderr.write(`${file}:142
    throw new HiringError('não foi dessa vez');
    ^

HiringError: não foi dessa vez
    at RH.darRetorno (${file}:142:11)
    at Entrevista.encerrar (${file}:207:5)
    at Candidato.responder (${file}:88:9)
    at Fila.emit (node:events:519:28)
    at process.processTicksAndRejections (node:internal/process/task_queues:105:5) {
  code: 'ERR_PERFIL_NAO_ADERENTE',
  motivo: '${st.motivo}',
  retorno: 'a gente te liga',
  candidatos: 4294967296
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
    if (!OPCOES[d]) return;
    st.input = true;
    responder(d);
  });
}
out.on('resize', () => { alloc(); mkLayout(); });
const iv = setInterval(tick, 66);
