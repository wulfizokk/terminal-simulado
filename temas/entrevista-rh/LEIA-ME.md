# entrevista-rh: reel "gameplay no terminal" (motor v2)

"Pedi pro Claude me arrumar um emprego." Roda de verdade no terminal (VS Code, tema Abyss). Você grava a tela e a sua reação.

## Roteiro de gravação

1. Terminal grande, fonte 16 a 18, entre 90 e 110 colunas. No Git Bash: `alias claude='node claude.js'`.
2. Digite `claude --ultracode` e o pedido: *Claude, me arruma um emprego. Tenho entrevista amanhã 9h com o RH*.
3. O Claude lê a vaga, faz o diff no currículo e abre o **painel tmux**: 10 colunas (fable-1…5 em cima, astra-1…5 embaixo) reciclando os 50 agentes.
   - Durante o painel você pode mandar mensagem a um agente: `@fable-3 caprichar na foto` + Enter. Tab troca o painel em destaque.
   - No fim tudo dá errado (CONFLICT, 48 failed). A barra mostra `synchronize-panes`: digite `CONSERTA TUDO` + Enter e o texto aparece nos 10 painéis ao mesmo tempo.
4. Digite `npm start` na caixa do Claude (ou Ctrl+C duas vezes). A tela mostra `[detached (from session entrevista-rh)]`, o prompt do shell, e roda o build de verdade (tsc, pack sprites, audio...).
5. O jogo: sala de reunião 4B. **1** falar do Claude · **2** pretensão salarial · **3** maior defeito · **4** pedir home office (reprovação na hora). Os candidatos dobram a cada resposta; no fim o fps despenca, os sprites se desmontam, sobe a pílula **REPROVADO · pelo RH** com erros reais (git 403, ping timeout, API Error 403) e o portal de vagas. Termina com `HiringError` e o `npm error` de verdade.

## Ajustes

| Variável | O que faz | Exemplo |
|---|---|---|
| `SPEED` | acelera ou desacelera tudo | `SPEED=1.4 node claude.js` |
| `MAXT` | duração máxima da entrevista em segundos (padrão 30) | `MAXT=20 npm start` |
| `DEMO` | digita o pedido sozinho, com ritmo humano | `DEMO="me arruma um emprego" node claude.js` |
| `DEMO_NPM` | no DEMO, já sai pro shell e roda o npm start no fim | `DEMO=... DEMO_NPM=1 node claude.js` |

Para outro tema: copie esta pasta, troque `data/roteiro.json` (sessão, agentes, `caos`, `sync_texto`, logs) e a cena em `dist/main.js`.
