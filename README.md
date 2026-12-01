# Pontos

Placar diário dos irmãos: marque as tarefas do dia; ao bater a meta, o computador está liberado.
Site estático (HTML/CSS/JS puro). Os dados ficam no `localStorage` do navegador.

## Rodar localmente

```bash
python3 -m http.server 8080 -d site   # abra http://localhost:8080
npm test                              # testes da lógica (Node 20+)
```

> Abrir `site/index.html` direto pelo arquivo não funciona: ES modules precisam de um servidor HTTP.

## Publicar (GitHub Pages)

Cada `git push` na branch `main` roda os testes e publica a pasta `site/` via GitHub Actions
(`.github/workflows/pages.yml`) em https://klleriston.github.io/pontos/.

### Alternativa: AWS (S3 + CloudFront)

`./deploy.sh` cria a infra pela AWS CLI e publica (requer `aws login` numa conta que permita
criar bucket S3 e distribuição CloudFront). Variáveis opcionais: `NAME`, `AWS_REGION`, `BUCKET`.

## Backup

Os pontos ficam só no navegador onde você marca. Limpar os dados do navegador apaga tudo,
então use **Ajustes → Exportar backup** de vez em quando (e **Importar backup** para restaurar).
