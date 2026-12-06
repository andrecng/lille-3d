#!/usr/bin/env bash
# Rendu des plans du film sur un gros serveur SANS GPU (crédits UpCloud utilisables) : rendu logiciel réparti
# sur plusieurs Chrome en parallèle, puis encodage. À coller (URL) dans « Initialization script » d'un serveur
# Ubuntu 24.04, plan High CPU le plus gros autorisé. Suivi : ssh root@IP tail -f /var/log/odyssee-render.log
# Résultats : http://IP:8090/film/  (ouvrir le port TCP 8090 dans le pare-feu, ou récupérer en scp)
set -uo pipefail
exec > >(tee -a /var/log/odyssee-render.log) 2>&1
W="${W:-1920}"; H="${H:-1080}"; FPS="${FPS:-30}"
CORES="$(nproc)"; WORKERS="${WORKERS:-$(( CORES / 4 > 1 ? CORES / 4 : 1 ))}"
APP=/opt/odyssee
export DEBIAN_FRONTEND=noninteractive
apt-get update -y -qq && apt-get install -y -qq curl git ffmpeg ca-certificates > /dev/null
command -v node >/dev/null || { curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null; apt-get install -y -qq nodejs >/dev/null; }
command -v google-chrome >/dev/null || { curl -fsSL https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb -o /tmp/c.deb; apt-get install -y -qq /tmp/c.deb >/dev/null; }
rm -rf "$APP" && git clone -q --branch odyssee https://github.com/andrecng/lille-3d "$APP" && cd "$APP"
npm ci --no-audit --no-fund --silent && npm run build --silent
nohup npx vite preview --host 127.0.0.1 --port 4173 --strictPort > /var/log/odyssee-preview.log 2>&1 &
mkdir -p captures/film && (cd captures && nohup python3 -m http.server 8090 >/dev/null 2>&1 &)
sleep 5
echo "== $CORES cœurs, $WORKERS Chrome en parallèle, ${W}x${H} @ ${FPS} i/s"
# SHOTS="01-aube-grandplace 03-balises-crepuscule" : ce serveur ne rend que ces plans (un serveur par plan = plus vite).
SHOTS="${SHOTS:-}"
[ -n "$SHOTS" ] || SHOTS="$(node -e "console.log(JSON.parse(require('fs').readFileSync('tools/film-shots.json')).shots.map(s=>s.id).join(' '))")"
for shot in $SHOTS; do
  echo "== $shot"
  for k in $(seq 0 $((WORKERS - 1))); do
    CHROME_PATH=/usr/bin/google-chrome node tools/render-film.mjs http://127.0.0.1:4173 --software --w="$W" --h="$H" --fps="$FPS" --only="$shot" --part="$k/$WORKERS" > "/var/log/odyssee-$shot-$k.log" 2>&1 &
  done
  wait
  ffmpeg -y -loglevel error -framerate "$FPS" -i "captures/film/$shot/%05d.png" -c:v libx264 -preset slow -crf 14 -pix_fmt yuv420p "captures/film/$shot.mp4" && echo "ok $shot.mp4"
done
echo "TERMINÉ — http://$(curl -fsS https://api.ipify.org)/film/ (port 8090)"
