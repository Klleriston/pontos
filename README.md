# Pontos

Placar diário dos irmãos: marque as tarefas do dia; ao bater a meta, o computador está liberado.
Site estático (HTML/CSS/JS puro). Os dados ficam no `localStorage` do navegador.

## Rodar localmente

```bash
python3 -m http.server 8080 -d site   # abra http://localhost:8080
npm test                              # testes da lógica (Node 20+)
```

> Abrir `site/index.html` direto pelo arquivo não funciona: ES modules precisam de um servidor HTTP.

## Publicar na AWS (free tier)

S3 privado + CloudFront (HTTPS), criados direto pela AWS CLI (sem CloudFormation).
O script é idempotente: reaproveita bucket, OAC e distribuição que já existirem.

```bash
aws login            # ou: aws configure
./deploy.sh          # testa, cria/reaproveita a infra, envia os arquivos e imprime a URL
```

Variáveis opcionais: `NAME` (padrão `pontos`), `AWS_REGION` (padrão `us-east-1`) e
`BUCKET` (padrão `pontos-site-<id da conta>`). A primeira criação do CloudFront leva alguns
minutos para propagar. Para publicar mudanças, rode `./deploy.sh` de novo.

Custo: dentro do free tier (CloudFront: 1 TB/10 mi de requisições por mês sempre grátis;
o site ocupa ~60 KB no S3).

### Remover tudo

1. CloudFront → desabilite e depois exclua a distribuição `pontos-site`; exclua o OAC `pontos-oac`.
2. `aws s3 rb s3://pontos-site-<id da conta> --force`

## Backup

Os pontos ficam só no navegador onde você marca. Limpar os dados do navegador apaga tudo,
então use **Ajustes → Exportar backup** de vez em quando (e **Importar backup** para restaurar).
