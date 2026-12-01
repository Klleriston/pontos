# Pontos — placar diário dos irmãos (design)

## Por quê
O usuário marca as tarefas diárias que os 2 irmãos mais novos cumprem. Cada tarefa vale pontos; ao atingir a meta do dia, o irmão é **liberado para usar o computador**. Hoje não há ferramenta — a ideia é tornar a regra visível e divertida.

## Objetivos
- Só o usuário usa o site (sem login, sem acesso dos irmãos).
- 2 irmãos, cada um com **meta diária configurável**.
- Marcar/desmarcar tarefas do dia por irmão; pontuação e status (🔒 bloqueado / ✅ liberado) em tempo real.
- Zera automaticamente a cada novo dia (data local); dias anteriores ficam no histórico.
- Visual **rosa retrô estilo videogame**.
- Hospedado no free tier da AWS.

## Não-objetivos
- Sincronizar entre aparelhos, contas, multiusuário.
- Saldo acumulado / troca de pontos por tempo.

## Anti-objetivos
- Perder os pontos do dia por engano (precisa ter backup e desfazer fácil).
- Ficar cansativo de usar no celular (precisa ser mobile-first, poucos toques).

## Abordagens consideradas
- **A) Estático + localStorage (S3 + CloudFront)** — ✅ escolhida pelo usuário. Custo zero, simples. Dados presos ao navegador → mitigado com exportar/importar JSON.
- B) Estático + Lambda + DynamoDB — sincroniza entre aparelhos, mas exige senha e mais peças. Descartada: só um usuário, um aparelho.
- Amplify Hosting — equivalente a A com menos controle; descartada.

## Design (decisões minhas, corrigíveis)
- **Telas** (uma página só):
  - **Hoje**: um card por irmão com nome, barra de XP `80/100`, status 🔒/✅, e a lista de tarefas com checkbox e `+pts`. Ao bater a meta: animação "LEVEL UP / LIBERADO!" + som 8-bit (Web Audio, com botão de mudo).
  - **Histórico**: últimos 14 dias por irmão, ✅/❌ por dia e sequência (streak) de dias liberados.
  - **Ajustes**: nomes dos irmãos, meta diária de cada um, lista de tarefas de cada irmão (nome + pontos; adicionar/editar/remover), exportar/importar backup JSON.
- **Tarefas**: cada irmão tem **sua própria lista** (quantidade e pontos diferentes — decidido pelo usuário). Cada tarefa pode ser marcada uma vez por dia. Em Ajustes, ao criar uma tarefa, opção "adicionar para os dois" para agilizar.
- **Dados** (`localStorage`, chave única versionada): `{ version, kids:[{id,name,goal,tasks:[{id,name,points}]}], days:{ "YYYY-MM-DD": { [kidId]: [taskId,...] } } }`. Pontos são calculados, não armazenados. Editar pontos de uma tarefa afeta o cálculo do histórico — aceitável. Histórico guarda o máximo de 90 dias.
- **Visual**: fundo rosa escuro/magenta, neon rosa claro, fonte `Press Start 2P` (Google Fonts) para títulos e `VT323` para texto, bordas pixeladas, efeito de scanline CRT sutil.
- **Tecnologia**: HTML + CSS + JS puro (sem build). Lógica de pontos/datas em módulo separado (`logic.js`) testado com `node --test`.
- **Deploy**: CloudFormation com bucket S3 privado + CloudFront (OAC, HTTPS no domínio `*.cloudfront.net`). Script `deploy.sh` cria/atualiza a stack, faz `aws s3 sync` e invalida o cache. Requer `aws configure` pelo usuário.

## Fica para quem constrói
Layout fino, paleta exata, sons, textos da interface (em português).
