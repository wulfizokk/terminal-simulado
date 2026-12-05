# terminal-simulado

Simulações de terminal para reels no formato "gameplay no terminal": uma sessão **fake** do Claude Code que roda de verdade no seu terminal e, no fim, um jogo em pixel art que abre com `npm start` e termina em caos (glitch, chuva de logs e stack trace).

Node puro, sem dependências. É humor: os modelos, o painel ULTRACODE e os 50 agentes são encenação, nada aqui chama API nenhuma.

## Como funciona

1. `node claude.js` abre a imitação do Claude Code: banner, caixa de input, spinner, `Read`, `Bash`, `Update Todos`, diff colorido.
2. Você digita o pedido. A sessão roda e liga o **ULTRACODE**: lead Opus 5.5 + 30 Fable 5.2 + 20 Astra 6.2 em painéis estilo tmux, com custo e tokens subindo.
3. Você digita `npm start` na mesma caixa. Ele mostra `! npm start` e roda o jogo (`dist/main.js`) de verdade.
4. O jogo é interativo, desenhado em meio-bloco `▀` truecolor, e sempre acaba mal.

## Temas

| Pasta | Pedido | Jogo do `npm start` |
|---|---|---|
| [`temas/entrevista-rh`](temas/entrevista-rh) **(motor v2)** | me arrumar um emprego | entrevista com o RH na sala 4B; teclas 1–4; termina REPROVADO e no portal de vagas |
| [`temas/tio-do-zap`](temas/tio-do-zap) | ganhar uma discussão com o tio no grupo da família | luta no ringue VOCÊ vs TIO DO ZAP; teclas 1–4 (fonte, print, áudio, sair do grupo) |
| [`temas/namorada-virtual`](temas/namorada-virtual) | montar uma namorada virtual | encontro no restaurante com a Luna; teclas 1–4; ela termina com você |
| [`temas/dieta-segunda`](temas/dieta-segunda) | começar a dieta na segunda | fugir da geladeira (setas e espaço) |

## Motor v2 (entrevista-rh)

Feito depois de estudar os reels mais vistos do formato:

- painel no estilo **tmux com 10 colunas** (fable-1…5 em cima, astra-1…5 embaixo), cada uma uma mini sessão do Claude;
- **`@fable-3 mensagem`** fala com um agente; no caos, `synchronize-panes` e o texto digitado aparece em todos os painéis;
- `npm start` sai para um shell (`[detached (from session …)]`) e roda um **build realista** antes do jogo;
- o jogo tem barra de **fps**, caixa de diálogo com **máquina de escrever**, **console de log** embaixo e um **contador que dobra**;
- o crash usa **erros reais com o tema** (git 403, ping timeout, `API Error: 403`, `zsh: permission denied`) e termina numa tela de "app" do tema.

## Rodar

Precisa de Node 18+ e um terminal com truecolor (VS Code, Windows Terminal, iTerm2...).

```bash
cd temas/entrevista-rh
node claude.js
```

Digite o pedido, espere o "Claude" terminar e digite `npm start` ali mesmo. `Ctrl+C` sai.

| Variável | O que faz | Exemplo |
|---|---|---|
| `SPEED` | acelera ou desacelera tudo | `SPEED=1.4 node claude.js` |
| `MAXT` | duração máxima do jogo em segundos | `MAXT=18 npm start` |
| `DEMO` | digita o pedido sozinho, com ritmo humano | `DEMO="me ajuda com meu tio" node claude.js` |

Para gravar: `alias claude='node claude.js'` no terminal, fonte 16–18 e umas 80 colunas para ficar legível no celular. Cada tema tem um `LEIA-ME.md` com o roteiro de gravação.

## Criar um tema novo

Copie `temas/namorada-virtual` (ou `tio-do-zap`). O `claude.js` dessas pastas é genérico: tudo o que o "Claude" faz vem de `data/roteiro.json`.

- `sessao`: os passos (`spin`, `say`, `tool`, `todos`, `diff`, `ultracode`, `sleep`);
- `projeto`, `lead_verbo` e `gerundios`: nomes e verbos que aparecem no spinner e nos painéis;
- `fable`, `astra`, `baloes`, `logs`: os 50 agentes, as falas e os erros do final.

Depois troque a cena em `dist/main.js`: sprites, cenário, placar e o erro que derruba o processo.

## Licença

MIT
