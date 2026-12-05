#!/usr/bin/env node
// Sessão roteirizada no visual do Claude Code (para gravar reel). Sem dependências. v2: painel tmux de 10 colunas, @agente, synchronize-panes e saída para shell.
// Uso: node claude.js   (SPEED=1.3 node claude.js para acelerar)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'roteiro.json'), 'utf8'));
const SPEED = parseFloat(process.env.SPEED || '1');
const out = process.stdout;
const W = () => Math.max(40, (out.columns || +process.env.COLS || 80));
const Hh = () => Math.max(20, (out.rows || +process.env.ROWS || 30));

// ---------- cores ----------
const rgb = (r, g, b) => `\x1b[38;2;${r};${g};${b}m`;
const bgc = (r, g, b) => `\x1b[48;2;${r};${g};${b}m`;
const RS = '\x1b[0m', B = '\x1b[1m', DIMS = '\x1b[2m', INV = '\x1b[7m';
const ORANGE = rgb(215, 119, 87), GRAY = rgb(136, 136, 136), DARK = rgb(90, 90, 90);
const GREEN = rgb(78, 186, 101), RED = rgb(255, 107, 128), WHITE = rgb(230, 230, 230);
const BLUE = rgb(122, 170, 255), PURPLE = rgb(190, 140, 255), YEL = rgb(229, 192, 123);
const BG_ADD = bgc(22, 70, 36), BG_DEL = bgc(92, 28, 40), BG_USER = bgc(55, 55, 60);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms / SPEED));
const jit = (ms, j = 0.35) => ms * (1 - j + Math.random() * 2 * j);
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

// comprimento visível (sem ANSI)
const vis = (s) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
function clip(s, w) {
  // corta string com ANSI mantendo códigos
  let n = 0, o = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\x1b') { const m = s.slice(i).match(/^\x1b\[[0-9;?]*[A-Za-z]/); if (m) { o += m[0]; i += m[0].length - 1; continue; } }
    if (n >= w) break;
    o += s[i]; n++;
  }
  return o + RS;
}
const pad = (s, w) => { const v = vis(s).length; return v >= w ? clip(s, w) : s + ' '.repeat(w - v); };

// ---------- verbos do spinner ----------
const GER = R.gerundios || {};
const PROJ = R.projeto || path.basename(__dirname);
const GLYPH = ['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢'];
const glyph = (t) => GLYPH[Math.floor(t * 8) % GLYPH.length];
const fmtTok = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.floor(n)));
const fmtDur = (s) => (s >= 60 ? `${Math.floor(s / 60)}m ${Math.floor(s % 60)}s` : `${Math.floor(s)}s`);

// ---------- região viva (spinner + caixa de input) ----------
let liveH = 0;
const live = { spinner: null, input: '', hint: '? for shortcuts', mode: 'input' };
const T0 = Date.now();
const now = () => (Date.now() - T0) / 1000;

function liveLines() {
  const w = W() - 1, L = [];
  if (live.spinner) {
    const s = live.spinner, el = now() - s.start;
    const tok = s.tok0 + el * s.rate;
    L.push(`${ORANGE}${glyph(now())} ${s.verb}…${RS} ${GRAY}(${fmtDur(el)} · ↓ ${fmtTok(tok)} tokens · esc to interrupt)${RS}`);
    L.push('');
  }
  L.push(DARK + '─'.repeat(w) + RS);
  const txt = live.input, cw = w - 2;
  const parts = [];
  for (let i = 0; i < txt.length || i === 0; i += cw) parts.push(txt.slice(i, i + cw));
  parts.forEach((p, i) => {
    let line = (i === 0 ? `${WHITE}> ${RS}` : '  ') + WHITE + p + RS;
    if (i === parts.length - 1 && live.mode === 'input') line += INV + ' ' + RS;
    L.push(line);
  });
  L.push(DARK + '─'.repeat(w) + RS);
  L.push(`  ${GRAY}${live.hint}${RS}`);
  return L;
}
function clearLive() {
  if (liveH > 0) out.write(`\x1b[${liveH}A`);
  out.write('\r\x1b[J');
  liveH = 0;
}
function drawLive() {
  clearLive();
  const L = liveLines().map((l) => clip(l, W() - 1));
  out.write(L.join('\r\n'));
  liveH = L.length - 1;
}
function print(lines) {
  clearLive();
  for (const l of [].concat(lines)) out.write(clip(l, W() - 1) + '\r\n');
  drawLive();
}
let ticker = setInterval(() => { if (live.spinner) drawLive(); }, 90);

// ---------- blocos no estilo Claude Code ----------
const tool = (name, arg, ok = true) => `${ok ? GREEN : RED}●${RS} ${B}${WHITE}${name}${RS}${WHITE}(${arg})${RS}`;
const res = (txt) => `  ${GRAY}⎿  ${txt}${RS}`;
const cont = (txt) => `     ${GRAY}${txt}${RS}`;
const say = (txt) => `${WHITE}●${RS} ${WHITE}${txt}${RS}`;
const add = (n, txt) => `     ${BG_ADD}${GREEN}${String(n).padStart(3)} +${RS}${BG_ADD}${WHITE} ${txt}${' '.repeat(60)}${RS}`;
const del = (n, txt) => `     ${BG_DEL}${RED}${String(n).padStart(3)} -${RS}${BG_DEL}${WHITE} ${txt}${' '.repeat(60)}${RS}`;
const ctx = (n, txt) => `     ${GRAY}${String(n).padStart(3)}   ${txt}${RS}`;

async function stream(txt) {
  // texto do assistente chegando em pedaços
  const words = txt.split(' ');
  let acc = '';
  clearLive();
  for (let i = 0; i < words.length; i++) {
    acc += (i ? ' ' : '') + words[i];
    out.write('\r\x1b[2K' + clip(say(acc), W() - 1));
    await sleep(jit(38));
  }
  out.write('\r\n');
  drawLive();
}
async function spin(verb, ms, rate = 900, tok0 = 0) {
  live.spinner = { verb, start: now(), rate, tok0 };
  drawLive();
  await sleep(jit(ms, 0.2));
}
const stop = () => { live.spinner = null; drawLive(); };

// ---------- banner ----------
function banner() {
  const home = os.homedir();
  let cwd = process.cwd();
  if (cwd.toLowerCase().startsWith(home.toLowerCase())) cwd = '~' + cwd.slice(home.length);
  out.write('\r\n');
  out.write(` ${ORANGE}▐▛███▜▌${RS}   ${B}Claude Code${RS} ${GRAY}v2.3.14${RS}\r\n`);
  out.write(`${ORANGE}▝▜█████▛▘${RS}  ${GRAY}Opus 5.5 · Claude Max${RS}\r\n`);
  out.write(`  ${ORANGE}▘▘ ▝▝${RS}    ${GRAY}${cwd}${RS}\r\n\r\n`);
}

// ---------- painel ULTRACODE no tmux: 10 colunas (fable em cima, astra embaixo) ----------
let dashKey = null; // teclado durante o painel
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function wrapTxt(s, w) {
  const L = []; let line = '';
  for (const word of String(s).split(' ')) {
    if (!line) line = word;
    else if ((line + ' ' + word).length <= w) line += ' ' + word;
    else { L.push(line); line = word; }
    while (line.length > w) { L.push(line.slice(0, w)); line = line.slice(w); }
  }
  L.push(line);
  return L;
}
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function relogio() {
  const d = new Date(), z = (n) => String(n).padStart(2, '0');
  return `${z(d.getHours())}:${z(d.getMinutes())} ${z(d.getDate())}-${MES[d.getMonth()]}-${String(d.getFullYear()).slice(2)}`;
}

async function dashboard() {
  out.write('\x1b[?1049h\x1b[?25l');
  const fab = R.fable.slice(0, 30).map((a) => ({ ...a, kind: 'fable' }));
  const ast = R.astra.slice(0, 20).map((a) => ({ ...a, kind: 'astra' }));
  const N = 5, panes = [];
  for (let k = 0; k < N; k++) panes.push({ id: `fable-${k + 1}`, kind: 'fable', fila: fab.filter((_, i) => i % N === k), hist: [], evts: [], extra: [], cur: null, pausa: 0 });
  for (let k = 0; k < N; k++) panes.push({ id: `astra-${k + 1}`, kind: 'astra', fila: ast.filter((_, i) => i % N === k), hist: [], evts: [], extra: [], cur: null, pausa: 0 });
  const total = fab.length + ast.length;
  let done = 0, adds = 0, dels = 0, tokTotal = 0, idx = 0;
  const start = now();
  let fase = 'work', faseT = 0, typed = '', focus = 0, demoTyped = false;
  const nums = () => 10 + Math.floor(rnd() * 180);
  const CAOS = R.caos || ['✗ CONFLICT: main', 'Error: 0 passed · 48 failed', 'API Error: 529 overloaded', 'merge failed', '✗ rollback failed'];

  function plan(a, i) {
    // [tempo, cor, marcador, texto, +adds, -dels]
    const L = []; let t = 0.1 + rnd() * 0.3;
    const nome = a.acao.split('(')[0], arg = (a.acao.match(/\((.*)\)/) || [, ''])[1];
    L.push([t, GREEN, '●', `${nome}(${arg})`]); t += 0.35 + rnd() * 0.4;
    L.push([t, GRAY, '└', ['Read ' + nums() + ' lines', 'Found 3 matches', 'Exit code 0', 'Wrote ' + nums() + ' lines'][i % 4]]); t += 0.3 + rnd() * 0.4;
    L.push([t, GREEN, '●', `Update(${a.nome}.${a.kind === 'astra' ? 'rs' : 'ts'})`]); t += 0.25;
    const ad = 2 + Math.floor(rnd() * 40), dl = Math.floor(rnd() * 12);
    L.push([t, GRAY, '└', `+${ad} -${dl}`, ad, dl]); t += 0.3 + rnd() * 0.4;
    if (i % 2 === 0) { L.push([t, GREEN, '●', 'Bash(vitest run)']); t += 0.35; L.push([t, GREEN, '└', `${5 + Math.floor(rnd() * 60)} passed`]); t += 0.3; }
    t += 0.15 + rnd() * 0.35;
    L.push([t, WHITE, '●', a.resultado]);
    return { evts: L, dur: t + 0.25 };
  }
  function proximo(p, t) {
    if (!p.fila.length) { p.cur = null; return; }
    const a = p.fila.shift(), pl = plan(a, idx++);
    p.cur = { a, start: t, dur: pl.dur * (a.kind === 'astra' ? 0.85 : 1), rate: 2500 + rnd() * 6000 };
    p.evts = pl.evts.slice();
  }
  panes.forEach((p, k) => proximo(p, start + k * 0.12));
  const push = (p, cor, m, texto) => { p.hist.push([cor, m, texto]); if (p.hist.length > 80) p.hist.shift(); };

  function alvo() {
    if (fase === 'sync') return 'todos';
    const m = typed.match(/^@((?:fable|astra)-\d+)/i);
    const p = m && panes.find((x) => x.id === m[1].toLowerCase());
    return p ? panes.indexOf(p) : focus;
  }
  function mandar(texto, t) {
    if (fase === 'sync') {
      panes.forEach((p) => push(p, WHITE, '>', texto));
      fase = 'fix'; faseT = t;
      panes.forEach((p, k) => { p.extra = [[t + 0.3 + k * 0.08, WHITE, '●', pick(['Consertado.', 'Resolvido. Desculpa.', 'Feito. Não vai acontecer de novo.'])], [t + 0.9 + k * 0.08, GREEN, '└', `${20 + Math.floor(rnd() * 40)} passed`]]; });
      return;
    }
    const m = texto.match(/^@((?:fable|astra)-\d+)\s*(.*)$/i);
    const p = m ? panes.find((x) => x.id === m[1].toLowerCase()) : panes[focus];
    if (!p) return;
    push(p, WHITE, '>', m ? m[2] : texto);
    p.extra.push([t + 0.6, WHITE, '●', pick(['Entendido. Ajustando agora.', 'Boa. Refazendo.', 'Feito. Rodando os testes de novo.'])],
      [t + 1.0, GREEN, '●', 'Bash(vitest run)'], [t + 1.4, GREEN, '└', `${10 + Math.floor(rnd() * 40)} passed`]);
  }
  dashKey = (d) => {
    if (d === '\r' || d === '\n') { const s = typed.trim(); typed = ''; if (s) mandar(s, now()); return; }
    if (d === '\x7f' || d === '\b') { typed = typed.slice(0, -1); return; }
    if (d === '\t') { focus = (focus + 1) % panes.length; return; }
    if (d.startsWith('\x1b')) return;
    typed += d.replace(/[\x00-\x1f]/g, '');
  };

  function render(p, k, w, h, t) {
    const col = p.kind === 'astra' ? PURPLE : BLUE;
    const L = [];
    const g = fase === 'chaos' || fase === 'sync' ? `${RED}✗` : p.cur ? `${ORANGE}${glyph(t + k * 0.3)}` : `${GREEN}✓`;
    const nm = k === focus && fase === 'work' ? `${INV}${col}${B}${p.id}${RS}` : `${col}${B}${p.id}${RS}`;
    const dir = ` ${GRAY}claude ${p.kind}${RS}`;
    const head = `${g}${RS} ${nm}`;
    L.push(vis(head).length + vis(dir).length <= w ? pad(head, w - vis(dir).length) + dir : head);
    const body = [];
    for (const [cor, m, texto] of p.hist) {
      const ww = wrapTxt(texto, Math.max(4, w - 2));
      ww.forEach((l, i) => {
        if (m === '>') body.push(`${BG_USER}${WHITE}${i ? '  ' : '> '}${l}${RS}`);
        else body.push(i ? `  ${cor === GRAY ? GRAY : WHITE}${l}${RS}` : `${cor}${m}${RS} ${cor === GRAY ? GRAY : WHITE}${l}${RS}`);
      });
    }
    const bh = h - 3;
    const vb = body.slice(-bh);
    while (vb.length < bh) vb.unshift('');
    L.push(...vb);
    let sp;
    if (fase === 'chaos' || fase === 'sync') sp = `${RED}✗ ${pick(['Failed', 'Error', 'Conflict'])}…${RS}`;
    else if (fase === 'fix') sp = `${GREEN}✓ ok${RS}`;
    else if (p.cur) {
      const el = Math.max(0, t - p.cur.start);
      const verb = GER[p.cur.a.nome] || GER[p.id] || 'Trabalhando';
      sp = `${ORANGE}${glyph(t + k * 0.3)} ${verb}…${RS} ${GRAY}(${fmtDur(el + 600 + k * 47)})${RS}`;
    } else sp = `${GRAY}waiting on lead${RS}`;
    L.push(sp);
    const a = alvo();
    const mostra = a === 'todos' || a === k;
    L.push(mostra && typed ? `${WHITE}> ${typed}${INV} ${RS}` : `${WHITE}>${RS} ${DARK}Ask Claude…${RS}`);
    return L.map((l) => pad(l, w));
  }

  return new Promise((resolve) => {
    const iv = setInterval(() => {
      const t = now();
      const w = W(), h = Hh();
      for (const p of panes) {
        if (p.cur && fase === 'work') {
          const el = Math.max(0, t - p.cur.start);
          while (p.evts.length && p.evts[0][0] <= el) {
            const e = p.evts.shift(); push(p, e[1], e[2], e[3]);
            if (e[4]) { adds += e[4]; dels += e[5]; }
          }
          if (el >= p.cur.dur) { done++; tokTotal += el * p.cur.rate; p.cur = null; p.pausa = t; }
        }
        if (!p.cur && fase === 'work' && p.fila.length && t - p.pausa > 0.45 / SPEED) proximo(p, t);
        while (p.extra.length && p.extra[0][0] <= t) { const e = p.extra.shift(); push(p, e[1], e[2], e[3]); }
      }
      if (fase === 'work' && done >= total) { fase = 'chaos'; faseT = t; }
      if (fase === 'chaos') {
        if (rnd() < 0.45) { const p = pick(panes); push(p, RED, '✗', pick(CAOS)); }
        if (t - faseT > 2.6 / SPEED) { fase = 'sync'; faseT = t; }
      }
      if (fase === 'sync') {
        if (rnd() < 0.2) { const p = pick(panes); push(p, RED, '✗', pick(CAOS)); }
        const sync = R.sync_texto || 'CONSERTA TUDO';
        if (process.env.DEMO && !demoTyped && t - faseT > 1.2 / SPEED) {
          demoTyped = true;
          (async () => { for (const c of sync) { typed += c; await sleep(jit(110, 0.5)); } await sleep(500); mandar(typed.trim(), now()); typed = ''; })();
        }
        if (t - faseT > 14 / SPEED && !typed) mandar(sync, t);
      }
      const running = panes.reduce((acc, p) => acc + (p.cur ? Math.max(0, t - p.cur.start) * p.cur.rate : 0), 0);
      const tokNow = tokTotal + running + (t - start) * 3000;
      const cost = (tokNow / 1e6) * 75 + 12.4;

      // grade 5 × 2
      const pw = Math.floor((w - (N - 1)) / N), lastW = w - pw * (N - 1) - (N - 1);
      const ph1 = Math.floor((h - 2) / 2), ph2 = h - 2 - ph1;
      const rows = [];
      for (const [r, ph] of [[0, ph1], [1, ph2]]) {
        const cols = [];
        for (let c = 0; c < N; c++) { const k = r * N + c; cols.push(render(panes[k], k, c === N - 1 ? lastW : pw, ph, t)); }
        for (let i = 0; i < ph; i++) rows.push(cols.map((cl) => cl[i]).join(`${DARK}│${RS}`));
        if (r === 0) rows.push(DARK + Array.from({ length: N }, (_, c) => '─'.repeat(c === N - 1 ? lastW : pw)).join('┼') + RS);
      }
      // barra do tmux
      const GBG = bgc(78, 186, 101), K = rgb(10, 20, 10);
      const sync = fase === 'sync' || fase === 'fix';
      const bl = `${GBG}${K}[${PROJ}] 0:agents* 1:zsh-  ${ORANGE}✻${K} opus 5.5 lead · ${done}/${total} done` + (sync || w < 110 ? ' ' : ` +${adds.toLocaleString('pt-BR')} -${dels.toLocaleString('pt-BR')} `);
      const br = `${GBG}${K}${sync ? 'synchronize-panes  ' : ''}$${cost.toFixed(2)} · ${relogio()} `;
      rows.push(GBG + pad(bl, w - vis(br).length) + br + RS);

      let buf = '\x1b[?2026h\x1b[H';
      rows.slice(0, h).forEach((r, i) => { buf += `\x1b[${i + 1};1H` + clip(r, w) + '\x1b[K'; });
      buf += '\x1b[?2026l';
      out.write(buf);

      if (fase === 'fix' && t - faseT > 3 / SPEED) {
        clearInterval(iv);
        dashKey = null;
        out.write('\x1b[?1049l');
        resolve({ tok: tokNow, cost, adds, dels });
      }
    }, 70);
  });
}


// ---------- roteiro da sessão ----------
async function session(prompt) {
  live.mode = 'busy';
  live.input = '';
  live.hint = '? for shortcuts';
  clearLive();
  out.write(`${BG_USER}${WHITE}> ${prompt}${' '.repeat(Math.max(0, W() - 3 - prompt.length))}${RS}\r\n\r\n`);
  drawLive();
  const md = (s) => s.replace(/\*\*(.+?)\*\*/g, `${B}$1${RS}${WHITE}`);
  for (const p of R.sessao) {
    if (p.t === 'spin') { await spin(p.verb, p.ms || 2000, p.rate || 500); stop(); }
    else if (p.t === 'say') { await stream(md(p.text)); await sleep(jit(p.pausa || 450)); }
    else if (p.t === 'tool') {
      print(tool(p.name, p.arg));
      await spin(p.spin || 'Trabalhando', p.ms || 1100, 800, 1500 + rnd() * 3000);
      stop();
      print([...(p.res || []).map((l, i) => (i === 0 ? res(l) : cont(l))), '']);
      await sleep(jit(400));
    } else if (p.t === 'todos') {
      print(tool('Update Todos', '').replace('()', ''));
      print([...p.items.map((it, i) => (i === 0 ? res('☐ ' + it) : cont('☐ ' + it))), '']);
      await sleep(jit(700));
    } else if (p.t === 'diff') {
      print(tool('Update', p.file));
      await spin(p.spin || 'Editando', p.ms || 1300, 900, 4100);
      stop();
      const n0 = p.start || 10;
      print([
        res(`Updated ${B}${p.file}${RS}${GRAY} with ${GREEN}${p.add.length} additions${GRAY} and ${RED}${p.del.length} removals${RS}`),
        ctx(n0 - 1, p.antes || ''),
        ...p.del.map((l, i) => del(n0 + i, l)),
        ...p.add.map((l, i) => add(n0 + i, l)),
        ctx(n0 + p.add.length, p.depois || ''), '',
      ]);
      await sleep(jit(600));
    } else if (p.t === 'ultracode') {
      print(tool('Ultracode', 'fable ×30 · astra ×20 · effort max'));
      await spin('Convocando 50 agentes', 1800, 3000, 6200);
      stop();
      print([res(`Launching ${B}50${RS}${GRAY} agents in parallel (ctrl+o to watch)`), '']);
      await sleep(700);
      clearLive();
      const st = await dashboard();
      drawLive();
      print([
        tool('Ultracode', 'fable ×30 · astra ×20 · effort max'),
        res(`Done (50 agents · 1.204 tool uses · ${fmtTok(st.tok)} tokens · 14m 47s)`),
        cont(`${GREEN}+${st.adds.toLocaleString('en-US')}${GRAY} ${RED}-${st.dels.toLocaleString('en-US')}${GRAY} · $${st.cost.toFixed(2)}`), '',
      ]);
      await sleep(500);
    } else if (p.t === 'sleep') { await sleep(p.ms); }
  }
  live.mode = 'input';
  live.hint = '? for shortcuts';
  drawLive();
}

// ---------- digitação automática com ritmo humano (DEMO="texto") ----------
async function demo(text) {
  await sleep(1200);
  const typo = Math.floor(text.length * 0.55);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (i === typo && /[a-z]/i.test(c)) {
      // erra uma tecla e apaga
      live.input += 'çx'[i % 2]; live.hint = ''; drawLive(); await sleep(jit(140));
      await sleep(jit(260));
      live.input = live.input.slice(0, -1); drawLive(); await sleep(jit(120));
    }
    live.input += c; live.hint = ''; drawLive();
    let d = jit(70, 0.5);
    if (c === ' ') d += jit(60);
    if (/[.,!?]/.test(c)) d += jit(320);
    if (rnd() < 0.06) d += jit(400);
    await sleep(d);
  }
  await sleep(700);
  const p = live.input.trim();
  await session(p);
  if (process.env.DEMO_NPM) { await sleep(1200); return shellFalso(true); }
  if (process.env.DEMO_EXIT) { await sleep(1500); quit(); }
}

// ---------- entrada do teclado ----------
let busy = false, ctrlC = 0, sessaoFeita = false;

// sai do "Claude" para um shell falso (como o tmux detach do vídeo) e roda o npm start de verdade
async function shellFalso(autoNpm) {
  live.mode = 'busy'; live.input = '';
  clearInterval(ticker);
  clearLive();
  process.stdin.removeAllListeners('data');
  out.write('\x1b[2J\x1b[3J\x1b[H\x1b[?25h');
  out.write(`[detached (from session ${PROJ})]\r\n`);
  const u = os.userInfo().username, hn = os.hostname().split('.')[0];
  const prompt = () => out.write(`${u}@${hn} ${PROJ} % `);
  prompt();
  const roda = (cmd) => {
    try { process.stdin.setRawMode(false); } catch (_) {}
    process.stdin.pause();
    process.stdin.removeAllListeners('data');
    const { spawn } = require('child_process');
    const ch = spawn(cmd, { cwd: __dirname, stdio: 'inherit', shell: true });
    ch.on('exit', (code) => process.exit(code || 0));
  };
  if (autoNpm) {
    await new Promise((r) => setTimeout(r, 700));
    for (const c of 'npm start') { out.write(c); await new Promise((r) => setTimeout(r, 70 + Math.random() * 110)); }
    await new Promise((r) => setTimeout(r, 400));
    out.write('\r\n');
    return roda('npm start');
  }
  let linha = '';
  process.stdin.on('data', (d) => {
    if (d === '\x03') { out.write('^C\r\n'); linha = ''; return prompt(); }
    if (d === '\x04') { out.write('\r\n'); process.exit(0); }
    if (d === '\r' || d === '\n') {
      out.write('\r\n');
      const c = linha.trim(); linha = '';
      if (!c) return prompt();
      if (c === 'exit') process.exit(0);
      if (/^(npm|node|ls|dir|clear|cls|git)\b/.test(c)) return roda(c);
      out.write(`zsh: command not found: ${c.split(' ')[0]}\r\n`);
      return prompt();
    }
    if (d === '\x7f' || d === '\b') { if (linha) { linha = linha.slice(0, -1); out.write('\b \b'); } return; }
    if (d.startsWith('\x1b')) return;
    const s = d.replace(/[\x00-\x1f]/g, ''); linha += s; out.write(s);
  });
}
function quit() {
  if (!process.env.DEMO_EXIT && process.stdin.isTTY) return shellFalso(false);
  clearInterval(ticker);
  clearLive();
  out.write('\x1b[?25h' + RS + '\r\n');
  try { process.stdin.setRawMode(false); } catch (_) {}
  process.exit(0);
}
function main() {
  out.write('\x1b[?25l');
  banner();
  drawLive();
  if (process.env.DEMO) return demo(process.env.DEMO);
  if (!process.stdin.isTTY) { console.error('precisa de um terminal interativo'); process.exit(1); }
  process.stdin.setRawMode(true);
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', async (d) => {
    if (d === '\x03') {
      ctrlC++;
      if (ctrlC >= 2) return quit();
      live.hint = 'Press Ctrl-C again to exit';
      drawLive();
      setTimeout(() => { ctrlC = 0; live.hint = '? for shortcuts'; drawLive(); }, 1500);
      return;
    }
    if (dashKey) return dashKey(d);
    if (busy) return;
    if (d === '\r' || d === '\n') {
      const p = live.input.trim();
      if (!p) return;
      busy = true;
      if (/^\/(exit|quit)$/i.test(p)) return quit();
      if (/^!?\s*npm (run )?start$/i.test(p)) return shellFalso(true);
      if (sessaoFeita) {
        // depois da sessão, não reinicia: responde curto
        live.mode = 'busy'; live.input = ''; live.hint = '? for shortcuts';
        clearLive();
        out.write(`${BG_USER}${WHITE}> ${p}${' '.repeat(Math.max(0, W() - 3 - p.length))}${RS}\r\n\r\n`);
        drawLive();
        await spin('Pensando', 1200, 400); stop();
        await stream(`Já tá tudo pronto. Digita ${B}npm start${RS}${WHITE} que eu rodo pra você.`);
        live.mode = 'input'; drawLive();
        busy = false;
        return;
      }
      await session(p);
      sessaoFeita = true;
      busy = false;
      return;
    }
    if (d === '\x7f' || d === '\b') { live.input = live.input.slice(0, -1); }
    else if (d.startsWith('\x1b')) { return; }
    else { live.input += d.replace(/[\x00-\x1f]/g, ''); }
    live.hint = live.input ? '' : '? for shortcuts';
    drawLive();
  });
  out.on('resize', () => drawLive());
}
main();
