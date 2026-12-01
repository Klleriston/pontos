#!/usr/bin/env bash
# Cria/atualiza a infra (S3 + CloudFront) e publica o site.
set -euo pipefail
cd "$(dirname "$0")"

STACK=${STACK:-pontos}
REGION=${AWS_REGION:-us-east-1}

npm test

aws cloudformation deploy \
  --template-file infra/template.yaml \
  --stack-name "$STACK" \
  --region "$REGION" \
  --no-fail-on-empty-changeset

output() {
  aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}

BUCKET=$(output BucketName)
DIST=$(output DistributionId)
URL=$(output SiteUrl)

aws s3 sync site/ "s3://$BUCKET" --delete --region "$REGION"
aws cloudfront create-invalidation --distribution-id "$DIST" --paths '/*' >/dev/null

echo "Publicado em: $URL"
