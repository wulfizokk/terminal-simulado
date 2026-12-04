#!/usr/bin/env node
// Sessão roteirizada no visual do Claude Code (para gravar reel). Sem dependências.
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
const GER = {
  geladeira: 'Vasculhando a geladeira', calorias: 'Contando calorias', balanca: 'Calibrando a balança', agua: 'Hidratando',
  marmita: 'Empilhando marmitas', frango: 'Grelhando', batata: 'Assando batata doce', lanche: 'Trocando o biscoito',
  academia: 'Matriculando', treino: 'Montando a ficha', alarme: 'Agendando sofrimento', desculpas: 'Deletando desculpas',
  delivery: 'Desinstalando delivery', salada: 'Versionando alface', whey: 'Lendo o rótulo', doce: 'Caçando brigadeiro',
  pao: 'Banindo o pão', selfie: 'Posando', motivacao: 'Se motivando', linkedin: 'Postando no LinkedIn', feira: 'Fazendo a feira',
  roupa: 'Prendendo a respiração', fome: 'Ignorando a fome', aniversario: 'Recusando festa', playlist: 'Escolhendo funk',
  grupo: 'Criando grupo fit', cafe: 'Amargando o café', espelho: 'Polindo o espelho', sono: 'Dormindo cedo', contrato: 'Jurando',
  satelite: 'Orbitando', clonagem: 'Clonando você', padaria: 'Lacrando a padaria', cheiro: 'Filtrando cheiro de pão',
  avo: 'Negociando com a vó', lei: 'Legislando', economia: 'Inflacionando coxinha', mae: 'Negociando com a mãe',
  relogio: 'Removendo as 23h', sonho: 'Censurando sonhos', tempo: 'Esticando a segunda', genetica: 'Editando DNA',
  reflexo: 'Afinando reflexo', multiverso: 'Atravessando o multiverso', orbita: 'Empurrando a Lua', fisica: 'Reescrevendo a física',
  universo: 'Reiniciando o universo', paraiso: 'Contratando anjo', alma: 'Sincronizando a alma',
};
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

// ---------- painel ULTRACODE (tela alternativa) ----------
async function dashboard() {
  out.write('\x1b[?1049h\x1b[?25l');
  const agents = [
    ...R.fable.slice(0, 30).map((a, i) => ({ ...a, id: `fable-${i + 1}`, kind: 'fable' })),
    ...R.astra.slice(0, 20).map((a, i) => ({ ...a, id: `astra-${i + 1}`, kind: 'astra' })),
  ];
  const SLOTS = 6;
  const slots = Array(SLOTS).fill(null);
  let next = 0, done = 0, adds = 0, dels = 0, tokTotal = 0;
  const start = now();
  const nums = () => 10 + Math.floor(rnd() * 180);

  function plan(a, i) {
    // linha do tempo de eventos de cada agente
    const L = [];
    let t = 0.15 + rnd() * 0.25;
    const ext = a.kind === 'astra' ? '.rs' : '.ts';
    L.push([t, tool(a.acao.split('(')[0], (a.acao.match(/\((.*)\)/) || [, ''])[1])]);
    t += 0.4 + rnd() * 0.4;
    L.push([t, res(['Read ' + nums() + ' lines', 'Found 3 matches', 'Exit code 0', 'Wrote ' + nums() + ' lines'][i % 4])]);
    t += 0.3 + rnd() * 0.5;
    const n = nums();
    L.push([t, tool('Update', `src/${a.nome}${ext}`)]);
    t += 0.25;
    L.push([t, del(n, `${a.nome}: pendente`)]);
    L.push([t + 0.05, add(n, `${a.nome}: ${a.resultado}`)]);
    t += 0.4 + rnd() * 0.5;
    if (i % 3 === 0) {
      L.push([t, tool('Bash', 'npm test')]);
      t += 0.35;
      L.push([t, res(`${GREEN}✓${GRAY} ${5 + Math.floor(rnd() * 60)} passed`)]);
      t += 0.3;
    }
    t += 0.2 + rnd() * 0.6;
    L.push([t, say(a.resultado)]);
    return { evts: L, dur: t };
  }

  function assign(k) {
    if (next >= agents.length) { slots[k] = null; return; }
    const a = agents[next];
    const p = plan(a, next);
    slots[k] = { a, idx: next, start: now(), dur: p.dur * (a.kind === 'astra' ? 0.85 : 1), evts: p.evts, log: [], fin: null, rate: 2500 + rnd() * 6000 };
    next++;
  }
  for (let k = 0; k < SLOTS; k++) { assign(k); slots[k] && (slots[k].start += k * 0.18); }

  function boxPane(s, w, h, t) {
    const L = [];
    const inner = w - 2;
    let title = '', right = '', col = BLUE;
    if (s) {
      col = s.a.kind === 'astra' ? PURPLE : BLUE;
      const g = s.fin ? `${GREEN}✓` : `${ORANGE}${glyph(t + s.idx)}`;
      title = ` ${g} ${col}${B}${s.a.id}${RS} `;
      right = ` ${GRAY}${s.a.kind} ${s.a.kind === 'astra' ? '6.2' : '5.2'} · ${s.a.nome}${RS} `;
    }
    const fill = Math.max(0, inner - vis(title).length - vis(right).length);
    L.push(`${DARK}╭${RS}${title}${DARK}${'─'.repeat(fill)}${RS}${right}${DARK}╮${RS}`);
    const body = [];
    if (s) {
      const el = Math.max(0, t - s.start);
      const shown = s.evts.filter((e) => e[0] * 1 <= el).map((e) => e[1]);
      body.push(...shown);
      if (!s.fin) {
        const tok = el * s.rate;
        const verb = (s.a.kind === 'astra' && s.a.nome === 'geladeira') ? 'Trancando a geladeira' : (GER[s.a.nome] || 'Trabalhando');
        body.push('');
        body.push(`${ORANGE}${glyph(t + s.idx * 0.3)} ${verb}…${RS} ${GRAY}(${fmtDur(el)} · ↓ ${fmtTok(tok)})${RS}`);
      } else {
        body.push('');
        body.push(`${GRAY}waiting on lead${RS}`);
      }
    } else {
      body.push(`${GRAY}idle${RS}`);
    }
    const ch = h - 2;
    const vis2 = body.slice(-ch);
    while (vis2.length < ch) vis2.push('');
    for (const b of vis2) L.push(`${DARK}│${RS}${pad(' ' + b, inner)}${DARK}│${RS}`);
    L.push(`${DARK}╰${'─'.repeat(inner)}╯${RS}`);
    return L;
  }

  let finished = false, finAt = 0;
  return new Promise((resolve) => {
    const iv = setInterval(() => {
      const t = now();
      const w = W(), h = Hh();
      // atualizar agentes
      for (let k = 0; k < SLOTS; k++) {
        const s = slots[k];
        if (!s) continue;
        const el = Math.max(0, t - s.start);
        if (!s.fin && el >= s.dur) {
          s.fin = t; done++; adds += 20 + Math.floor(rnd() * 240); dels += Math.floor(rnd() * 60);
          tokTotal += el * s.rate;
        }
        if (s.fin && t - s.fin > 0.8 / SPEED) assign(k);
      }
      if (!finished && done >= agents.length) { finished = true; finAt = t; }
      const running = slots.reduce((acc, s) => acc + (s && !s.fin ? Math.max(0, t - s.start) * s.rate : 0), 0);
      const tokNow = tokTotal + running + (t - start) * 3000;
      const cost = (tokNow / 1e6) * 75 + 12.4;
      const nF = Math.min(30, agents.slice(0, 30).length), fableDone = Math.min(done, 30);

      const rows = [];
      const hl = `${ORANGE}✻${RS} ${WHITE}opus 5.5${RS} ${GRAY}lead + ${BLUE}30 × fable 5.2${GRAY} + ${PURPLE}20 × astra 6.2${GRAY} · ~/code/dieta-segunda${RS}`;
      const hr = `${YEL}$${cost.toFixed(2)}${RS}`;
      rows.push(pad(hl, w - vis(hr).length - 1) + hr);
      // faixa do lead
      const leadIn = w - 2;
      const lt = `${DARK}╭${RS} ${ORANGE}✻${RS} ${WHITE}${B}opus-5.5${RS} ${bgc(215, 119, 87)}\x1b[38;2;20;20;20m lead ${RS} `;
      const lr = ` ${GRAY}claude ultracode · 50 subagents${RS} ${DARK}╮${RS}`;
      rows.push(lt + DARK + '─'.repeat(Math.max(0, w - vis(lt).length - vis(lr).length)) + RS + lr);
      const fase = done < 30 ? `● Dispatching ${BLUE}fable ×30${WHITE} · ${fableDone}/${nF} merged` : `● Fable merged. Escalando ${PURPLE}astra ×20${WHITE} · ${done - 30}/20 merged`;
      rows.push(`${DARK}│${RS}${pad(' ' + WHITE + fase + RS, leadIn)}${DARK}│${RS}`);
      const lv = finished ? `${GREEN}✓ Orquestração concluída${RS}` : `${ORANGE}${glyph(t)} Orquestrando a segunda-feira…${RS} ${GRAY}(${fmtDur(t - start + 2112)} · ↓ ${fmtTok(tokNow)} tokens)${RS}`;
      rows.push(`${DARK}│${RS}${pad(' ' + lv, leadIn)}${DARK}│${RS}`);
      rows.push(`${DARK}╰${'─'.repeat(leadIn)}╯${RS}`);
      // grade de painéis
      const cols = w >= 70 ? 2 : 1;
      const prow = Math.ceil(SLOTS / cols);
      const avail = h - rows.length - 1;
      const ph = Math.max(5, Math.floor(avail / prow));
      const pw = Math.floor(w / cols);
      for (let r = 0; r < prow; r++) {
        const panes = [];
        for (let c = 0; c < cols; c++) panes.push(boxPane(slots[r * cols + c], c === cols - 1 ? w - pw * (cols - 1) : pw, ph, t));
        for (let i = 0; i < ph; i++) rows.push(panes.map((p) => p[i]).join(''));
      }
      while (rows.length < h - 1) rows.push('');
      const fl = finished
        ? `${bgc(22, 70, 36)}${GREEN} ✓ 50/50 merged · dieta-segunda v1.0.0 ready ${RS}`
        : `${GREEN}[dieta-segunda]${RS} ${GRAY}0:agents* 1:zsh${RS}`;
      const fr = `${finished ? GREEN : ORANGE}●${RS} ${WHITE}${done}/50 done${RS}  ${GREEN}+${adds.toLocaleString('en-US')}${RS} ${RED}-${dels.toLocaleString('en-US')}${RS} `;
      rows.push(pad(fl, w - vis(fr).length) + fr);

      let buf = '\x1b[?2026h\x1b[H';
      rows.slice(0, h).forEach((r, i) => { buf += `\x1b[${i + 1};1H` + clip(r, w) + '\x1b[K'; });
      buf += '\x1b[?2026l';
      out.write(buf);

      if (finished && t - finAt > 2.2 / SPEED) {
        clearInterval(iv);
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
  await spin('Pensando na segunda-feira', 2600, 420);
  stop();
  await stream('Bora. Antes de montar a dieta, deixa eu ver o que tem na cozinha.');
  await sleep(500);
  print(tool('Read', 'geladeira.json'));
  await spin('Abrindo a geladeira', 1100, 800, 1800);
  stop();
  print([res('Read 4 lines'), '']);
  await sleep(350);
  print(tool('Bash', 'ls ~/cozinha'));
  await spin('Vasculhando armários', 900, 700, 2600);
  stop();
  print([res('geladeira  armario  freezer  pote_de_sorvete_com_feijao'), cont('pote_de_brigadeiro_escondido  biscoito_recheado'), cont('… +12 lines (ctrl+o to expand)'), '']);
  await sleep(400);
  await stream('Achei 3 brigadeiros escondidos e nenhuma salada. Situação crítica.');
  await sleep(450);
  print(tool('Update Todos', '').replace('()', ''));
  print([
    res('☐ Remover tentações da cozinha'),
    cont('☐ Montar cardápio de segunda a domingo'),
    cont('☐ Configurar treino e alarme das 5h'),
    cont('☐ Garantir que a dieta sobreviva ao fim de semana'), '',
  ]);
  await sleep(700);
  print(tool('Update', 'dieta/segunda.ts'));
  await spin('Reescrevendo o café da manhã', 1300, 900, 4100);
  stop();
  print([
    res(`Updated ${B}dieta/segunda.ts${RS}${GRAY} with ${GREEN}2 additions${GRAY} and ${RED}2 removals${RS}`),
    ctx(11, 'export const segunda = {'),
    del(12, "  cafe: 'pão na chapa + café com leite',"),
    del(13, "  almoco: 'pf com batata frita',"),
    add(12, "  cafe: 'ovo cozido + café sem açúcar',"),
    add(13, "  almoco: 'frango grelhado + salada',"),
    ctx(14, '}'), '',
  ]);
  await sleep(600);
  await stream('Um agente só não dá conta dessa missão. Vou ligar o modo ultracode.');
  await sleep(500);
  print(tool('Ultracode', 'fable ×30 · astra ×20 · effort max'));
  await spin('Convocando 50 agentes', 1800, 3000, 6200);
  stop();
  print([res(`Launching ${B}50${RS}${GRAY} agents in parallel (ctrl+o to watch)`), '']);
  await sleep(700);
  clearLive();
  const st = await dashboard();
  // de volta à sessão
  drawLive();
  print([
    tool('Ultracode', 'fable ×30 · astra ×20 · effort max'),
    res(`Done (50 agents · 1.204 tool uses · ${fmtTok(st.tok)} tokens · 14m 47s)`),
    cont(`${GREEN}+${st.adds.toLocaleString('en-US')}${GRAY} ${RED}-${st.dels.toLocaleString('en-US')}${GRAY} · $${st.cost.toFixed(2)}`), '',
  ]);
  await sleep(500);
  await stream('Pronto. A dieta está compilada, testada e blindada contra o fim de semana.');
  await stream(`Pra começar a segunda-feira, roda: ${B}npm start${RS}`);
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
  if (process.env.DEMO_EXIT) { await sleep(1500); quit(); }
}

// ---------- entrada do teclado ----------
let busy = false, ctrlC = 0;
function quit() {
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
    if (busy) return;
    if (d === '\r' || d === '\n') {
      const p = live.input.trim();
      if (!p) return;
      busy = true;
      await session(p);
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
