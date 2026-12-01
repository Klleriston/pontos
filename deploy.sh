#!/usr/bin/env bash
# Cria/atualiza a infra (S3 privado + CloudFront com OAC) via AWS CLI e publica o site.
# Idempotente: reaproveita bucket, OAC e distribuição que já existirem.
# (Sem CloudFormation: a organização da conta bloqueia o serviço por SCP.)
set -euo pipefail
cd "$(dirname "$0")"

NAME=${NAME:-pontos}
REGION=${AWS_REGION:-us-east-1}
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET=${BUCKET:-$NAME-site-$ACCOUNT}
OAC_NAME="$NAME-oac"
DIST_COMMENT="$NAME-site"
CACHE_POLICY=658327ea-f89d-4fab-a63d-7e88639e58f6 # Managed-CachingOptimized

npm test >/dev/null && echo "✓ testes"

# ---- Bucket privado ----
if aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null; then
  echo "✓ bucket $BUCKET já existe"
else
  if [[ "$REGION" == "us-east-1" ]]; then
    aws s3api create-bucket --bucket "$BUCKET" --region "$REGION" >/dev/null
  else
    aws s3api create-bucket --bucket "$BUCKET" --region "$REGION" \
      --create-bucket-configuration "LocationConstraint=$REGION" >/dev/null
  fi
  echo "✓ bucket $BUCKET criado"
fi
aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

# ---- Origin Access Control ----
OAC_ID=$(aws cloudfront list-origin-access-controls \
  --query "OriginAccessControlList.Items[?Name=='$OAC_NAME'].Id | [0]" --output text)
if [[ -z "$OAC_ID" || "$OAC_ID" == "None" ]]; then
  OAC_ID=$(aws cloudfront create-origin-access-control --origin-access-control-config \
    "Name=$OAC_NAME,SigningProtocol=sigv4,SigningBehavior=always,OriginAccessControlOriginType=s3" \
    --query OriginAccessControl.Id --output text)
  echo "✓ OAC criado"
fi

# ---- Distribuição CloudFront ----
DIST_ID=$(aws cloudfront list-distributions \
  --query "DistributionList.Items[?Comment=='$DIST_COMMENT'].Id | [0]" --output text)
if [[ -z "$DIST_ID" || "$DIST_ID" == "None" ]]; then
  DIST_ID=$(aws cloudfront create-distribution --query Distribution.Id --output text \
    --distribution-config "$(cat <<JSON
{
  "CallerReference": "$NAME-$(date +%s)",
  "Comment": "$DIST_COMMENT",
  "Enabled": true,
  "DefaultRootObject": "index.html",
  "HttpVersion": "http2and3",
  "PriceClass": "PriceClass_100",
  "Origins": {
    "Quantity": 1,
    "Items": [{
      "Id": "s3",
      "DomainName": "$BUCKET.s3.$REGION.amazonaws.com",
      "OriginAccessControlId": "$OAC_ID",
      "S3OriginConfig": { "OriginAccessIdentity": "" }
    }]
  },
  "DefaultCacheBehavior": {
    "TargetOriginId": "s3",
    "ViewerProtocolPolicy": "redirect-to-https",
    "CachePolicyId": "$CACHE_POLICY",
    "Compress": true
  }
}
JSON
)")
  echo "✓ distribuição CloudFront criada (a propagação leva alguns minutos)"
fi
DOMAIN=$(aws cloudfront get-distribution --id "$DIST_ID" --query Distribution.DomainName --output text)

# ---- Só o CloudFront (desta distribuição) lê o bucket ----
aws s3api put-bucket-policy --bucket "$BUCKET" --policy "$(cat <<JSON
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Service": "cloudfront.amazonaws.com" },
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::$BUCKET/*",
    "Condition": { "StringEquals": { "AWS:SourceArn": "arn:aws:cloudfront::$ACCOUNT:distribution/$DIST_ID" } }
  }]
}
JSON
)"

# ---- Arquivos ----
# no-cache: o navegador revalida a cada visita, então nunca mistura versões antigas e novas dos módulos JS
aws s3 sync site/ "s3://$BUCKET" --delete --region "$REGION" \
  --exclude '.DS_Store' --cache-control 'no-cache' --only-show-errors
aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths '/*' >/dev/null
echo "✓ arquivos enviados"

echo "Publicado em: https://$DOMAIN"
