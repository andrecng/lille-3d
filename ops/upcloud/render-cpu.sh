#!/usr/bin/env bash
# Rendu des plans du film sur un gros serveur SANS GPU (crédits UpCloud utilisables) : rendu logiciel réparti
# sur plusieurs Chrome en parallèle, puis encodage. À coller (URL) dans « Initialization script » d'un serveur
# Ubuntu 24.04, plan High CPU le plus gros autorisé. Suivi : ssh root@IP tail -f /var/log/odyssee-render.log
# Résultats : http://IP:8090/film/  (ouvrir le port TCP 8090 dans le pare-feu, ou récupérer en scp)
set -uo pipefail
exec > >(tee -a /var/log/odyssee-render.log) 2>&1
W="${W:-3840}"; H="${H:-2160}"; FPS="${FPS:-30}"; SEGMENT="${SEGMENT:-0/1}"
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
# Plusieurs serveurs créés d'un coup (hostname terminé par -1, -2, …) : PER_SHOT=2 → le serveur n rend la tranche
# ((n-1) % 2) du plan n° ((n-1) / 2). 12 serveurs = 6 plans × 2 tranches.
N="$(hostname | grep -oE '[0-9]+$' || true)"
# SPLITS="2,1,2,2,1,2" : nombre de serveurs par plan (dans l'ordre de film-shots.json) ; sinon PER_SHOT pour tous.
if { [ -n "${PER_SHOT:-}" ] || [ -n "${SPLITS:-}" ]; } && [ -n "$N" ] && [ -z "${SHOTS:-}" ]; then
  IDX=$(( 10#$N - 1 ))
  read -r SHOTS SEGMENT <<<"$(node -e "
    const s=JSON.parse(require('fs').readFileSync('tools/film-shots.json')).shots;
    const sp=(process.env.SPLITS||'').split(',').filter(Boolean).map(Number);
    const tasks=[]; s.forEach((x,i)=>{const m=sp[i]||Number(process.env.PER_SHOT)||1; for(let k=0;k<m;k++) tasks.push(x.id+' '+k+'/'+m);});
    console.log(tasks[$IDX]||'');")"
  [ -n "$SHOTS" ] || { echo "rien à rendre pour le serveur $N"; exit 0; }
  echo "== serveur $N : $SHOTS, tranche $SEGMENT"
fi
# SHOTS="01-aube-grandplace 03-balises-crepuscule" : ce serveur ne rend que ces plans (un serveur par plan = plus vite).
SHOTS="${SHOTS:-}"
[ -n "$SHOTS" ] || SHOTS="$(node -e "console.log(JSON.parse(require('fs').readFileSync('tools/film-shots.json')).shots.map(s=>s.id).join(' '))")"
for shot in $SHOTS; do
  echo "== $shot"
  for k in $(seq 0 $((WORKERS - 1))); do
    CHROME_PATH=/usr/bin/google-chrome node tools/render-film.mjs http://127.0.0.1:4173 --software --w="$W" --h="$H" --fps="$FPS" --only="$shot" --part="$k/$WORKERS" --segment="$SEGMENT" > "/var/log/odyssee-$shot-$k.log" 2>&1 &
  done
  wait
  # Tranche i/m : on encode les images de ce serveur ; les tranches se recollent bout à bout au montage
  # (ou: ffmpeg -f concat). Nom : <plan>.partie-<i+1>-sur-<m>.mp4
  first="$(ls captures/film/$shot/*.png | head -1 | xargs -n1 basename | sed 's/.png//')"
  name="$shot"; [ "$SEGMENT" != "0/1" ] && name="$shot.partie-$(( ${SEGMENT%/*} + 1 ))-sur-${SEGMENT#*/}"
  ffmpeg -y -loglevel error -framerate "$FPS" -start_number "$((10#$first))" -i "captures/film/$shot/%05d.png" -c:v libx264 -preset slow -crf 12 -pix_fmt yuv420p "captures/film/$name.mp4" && echo "ok $name.mp4"
done
echo "TERMINÉ — http://$(curl -fsS https://api.ipify.org)/film/ (port 8090)"
