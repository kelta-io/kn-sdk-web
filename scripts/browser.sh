#!/usr/bin/env bash
# Runs `pnpm run test:browser` in the pinned Playwright image, as CI's Browser job does (the
# visual baselines are made there). Streams the working tree (without node_modules and .git)
# into a container and copies the snapshots and the report back.
#
#   scripts/browser.sh                     # check
#   scripts/browser.sh --update-snapshots  # rewrite the baselines (say why in the PR)
set -euo pipefail

# Keep equal to ts-ci.yml's browser-image default and to @playwright/test in package.json.
image="mcr.microsoft.com/playwright:v1.64.1-noble@sha256:2f05f8a734509a7b3f26a912639488ee08f58a7b292d14d62271bcff9038768f"
id="kn-sdk-web-browser-$$"
trap 'docker rm -f "$id" > /dev/null 2>&1 || true' EXIT

docker create --name "$id" -w /work -e CI=true "$image" \
  bash -c "npm install -g --silent pnpm@$(node -p "require(\"./package.json\").packageManager.split(\"@\")[1]") && pnpm install --frozen-lockfile > /dev/null && pnpm run test:browser $*" > /dev/null
tar -c --exclude=./node_modules --exclude='./packages/*/node_modules' --exclude=./.git --exclude=./build \
  --exclude=./test-results --exclude=./playwright-report --transform='s,^\.,work,' -f - . | docker cp - "$id:/"
status=0
docker start -a "$id" || status=$?
rm -rf playwright-report test-results
docker cp "$id:/work/tests/browser/stories.spec.ts-snapshots" tests/browser/ > /dev/null 2>&1 || true
docker cp "$id:/work/playwright-report" . > /dev/null 2>&1 || true
docker cp "$id:/work/test-results" . > /dev/null 2>&1 || true
exit "$status"
