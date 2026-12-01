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

S3 privado + CloudFront (HTTPS), criados por `infra/template.yaml`.

```bash
aws configure        # ou: aws login
./deploy.sh          # testa, cria/atualiza a stack, envia os arquivos e imprime a URL
```

Variáveis opcionais: `STACK` (padrão `pontos`) e `AWS_REGION` (padrão `us-east-1`).
A primeira criação do CloudFront leva alguns minutos. Para publicar mudanças, rode `./deploy.sh` de novo.

### Remover tudo

```bash
BUCKET=$(aws cloudformation describe-stacks --stack-name pontos \
  --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" --output text)
aws s3 rm "s3://$BUCKET" --recursive
aws cloudformation delete-stack --stack-name pontos
```

## Backup

Os pontos ficam só no navegador onde você marca. Limpar os dados do navegador apaga tudo,
então use **Ajustes → Exportar backup** de vez em quando (e **Importar backup** para restaurar).
