#!/bin/sh
# Runs every test of the chat app's page. Needs node 22+, python3, ffmpeg and
# Playwright with Chromium (`npm i -g playwright && npx playwright install chromium`).
# (web/notebook.js, run with the other web tests, brings its own server on port 8781.)
cd "$(dirname "$0")" || exit 1
mkdir -p out
[ -f out/scene.jpg ] || ffmpeg -v error -f lavfi -i testsrc2=size=900x600 -frames:v 1 out/scene.jpg
export NODE_PATH="${NODE_PATH:-$(npm root -g)}"
failed=0
run() { # name, command...
  name=$1; shift
  if output=$("$@" 2>&1) && ! printf '%s' "$output" | grep -qE '^ *FAIL|FAILED|^errors: \[ *[^] ]'; then
    printf 'ok    %s\n' "$name"
  else
    printf 'FAIL  %s\n%s\n' "$name" "$(printf '%s' "$output" | grep -E 'FAIL|Error|errors' | head -12)"
    failed=1
  fi
}
for test in unit/*.mjs; do run "$test" node "$test"; done
python3 -m http.server 8765 --bind 127.0.0.1 --directory ../chatbot >out/server.log 2>&1 &
server=$!
trap 'kill $server' EXIT
sleep 1
# (web/wikipedia.js brings its own server on port 8785.)
# (web/net.js brings its own small page and server, on port 8782.)
# (web/now.js brings its own small page and server, on port 8787.)
# (web/tools.js brings its own server on port 8789.)
for test in web/*.js; do run "$test" node "$test"; done
exit $failed
