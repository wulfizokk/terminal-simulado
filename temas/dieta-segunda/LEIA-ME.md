# dieta-segunda: reel "gameplay no terminal"

Tudo roda de verdade no terminal do VS Code (tema Abyss). Você grava a tela e a sua reação.

## Roteiro de gravação

1. Abra esta pasta no VS Code. Deixe o terminal grande: maximize o painel ou use **Terminal: Create New Terminal in Editor Area**. Use fonte de 16 a 18 para ficar legível no celular; o ideal é entre 70 e 90 colunas.
2. Para digitar `claude` como no vídeo dele, crie um apelido válido só nesse terminal:
   - Git Bash: `alias claude='node claude.js'`
   - PowerShell: `function claude { node "$PWD\claude.js" }`
3. Digite `claude --ultracode`, depois escreva o pedido (ex.: *Claude, monta minha dieta pra começar segunda. Agora vai, sério*) e aperte Enter.
4. O painel ULTRACODE abre sozinho, com o lead Opus 5.5 e 30 Fable 5.2 + 20 Astra 6.2 em 6 painéis. No fim ele volta e diz para rodar `npm start`.
5. Aperte **Ctrl+C duas vezes** para sair do "Claude" e digite `npm start`.
6. O jogo: **← ou A** foge da geladeira, **espaço** bebe água e **→ ou D** anda. A geladeira sempre vence: vem o glitch, a chuva de erros, o stack trace e o `npm error` de verdade.

## Ajustes

| Variável | O que faz | Exemplo |
|---|---|---|
| `SPEED` | acelera ou desacelera tudo | `SPEED=1.4 node claude.js` |
| `MAXT` | duração máxima do jogo em segundos (padrão 24) | `MAXT=18 npm start` |
| `DEMO` | digita o pedido sozinho, com ritmo humano e um erro de digitação | `DEMO="monta minha dieta" node claude.js` |

Para trocar o tema, edite `data/roteiro.json`: agentes, balões, logs e chat.
