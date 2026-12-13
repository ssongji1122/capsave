#!/bin/sh
# 시안을 Cloudflare Pages(scrave-design)에 올립니다. 키·암호가 든 *.local.*, 기획 문서, 로컬 서버는 올리지 않습니다.
# 분석 함수(functions/)는 wrangler가 함께 묶어 올립니다. 비밀값은 `wrangler pages secret put`으로 따로 넣습니다.
# 올릴 묶음은 dist/(저장소에 올리지 않음)에 모으고, 지운 파일이 남지 않게 rsync --delete로 맞춥니다. 설정은 wrangler.toml을 씁니다.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
WRANGLER_VERSION=4.170.0
PROJECT=scrave-design
OUT=dist
cd "$ROOT"
mkdir -p "$OUT"
rsync -a --delete --delete-excluded --exclude '*.local.*' --exclude '*.md' --exclude 'tools/' --exclude 'functions/' --exclude 'node_modules/' \
  --exclude 'dist/' --exclude 'package*.json' --exclude 'wrangler.toml' --exclude '.gitignore' --exclude 'reference-poster-cards.png' --exclude '.DS_Store' ./ "$OUT/"
if find "$OUT" -name '*.local.*' | grep -q .; then echo '키 파일이 섞였습니다. 멈춥니다.' >&2; exit 1; fi
npx -y "wrangler@$WRANGLER_VERSION" pages deploy --project-name "$PROJECT" --branch main --commit-dirty=true
