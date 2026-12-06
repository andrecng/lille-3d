#!/usr/bin/env bash
# Odyssée sur une machine GPU UpCloud : l'appli tourne sur le serveur, l'ordinateur de démo ne fait qu'afficher
# le flux vidéo (navigateur Chrome distant servi par neko en WebRTC). La même machine rend les plans 4K du film.
#
# Prérequis : serveur GPU UpCloud (RTX Pro 6000 recommandé : encodeur vidéo matériel + cœurs de rendu),
# modèle « GPU Ubuntu » (pilotes NVIDIA, Docker et NVIDIA Container Toolkit déjà installés).
# Pare-feu : ouvrir TCP 8080 (neko), TCP 8090 (téléchargement des vidéos), UDP 52000-52100 (WebRTC).
#
# usage (en root, sur le serveur) : curl -fsSL https://raw.githubusercontent.com/andrecng/lille-3d/odyssee/ops/upcloud/setup.sh | NEKO_PASSWORD=xxx bash
set -euo pipefail
BRANCH="${BRANCH:-odyssee}"
# Sans NEKO_PASSWORD, un mot de passe est tiré au hasard et gardé dans /root/neko-password.txt (lire avec SSH).
if [ -z "${NEKO_PASSWORD:-}" ]; then
  NEKO_PASSWORD="$(cat /root/neko-password.txt 2>/dev/null || tr -dc 'a-zA-Z0-9' </dev/urandom | head -c 20)"
fi
echo "$NEKO_PASSWORD" > /root/neko-password.txt && chmod 600 /root/neko-password.txt
exec > >(tee -a /var/log/odyssee-setup.log) 2>&1
NEKO_ADMIN_PASSWORD="${NEKO_ADMIN_PASSWORD:-$NEKO_PASSWORD-admin}"
PUBLIC_IP="$(curl -fsS https://api.ipify.org || hostname -I | awk '{print $1}')"
APP=/opt/odyssee

echo "== 1/6 Paquets (Node 22, ffmpeg, Chrome, Xvfb)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl git ffmpeg xvfb ca-certificates gnupg
command -v node >/dev/null || { curl -fsSL https://deb.nodesource.com/setup_22.x | bash -; apt-get install -y nodejs; }
command -v google-chrome >/dev/null || {
  curl -fsSL https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb -o /tmp/chrome.deb
  apt-get install -y /tmp/chrome.deb
}
nvidia-smi --query-gpu=name,driver_version,memory.total --format=csv

echo "== 2/6 Code"
if [ -d "$APP/.git" ]; then git -C "$APP" fetch -q origin "$BRANCH" && git -C "$APP" checkout -q "$BRANCH" && git -C "$APP" reset -q --hard "origin/$BRANCH"
else git clone -q --branch "$BRANCH" https://github.com/andrecng/lille-3d "$APP"; fi
cd "$APP"
npm ci --no-audit --no-fund

echo "== 3/6 Ville pré-téléchargée (OpenStreetMap → public/osm/)"
[ -f public/osm/index.json ] || node tools/bake-osm.mjs

echo "== 4/6 Build + service de l'appli (port 4173, local)"
npm run build
cat >/etc/systemd/system/odyssee.service <<UNIT
[Unit]
Description=Odyssee (vite preview + api)
After=network.target
[Service]
WorkingDirectory=$APP
ExecStart=/usr/bin/npx vite preview --host 127.0.0.1 --port 4173 --strictPort
Restart=always
Environment=NODE_ENV=production
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload && systemctl enable --now odyssee
sleep 3 && curl -fsS -o /dev/null http://127.0.0.1:4173/ && echo "appli OK sur 127.0.0.1:4173"

echo "== 5/6 Navigateur distant neko (Chrome sur le GPU, flux WebRTC H.264)"
docker rm -f neko >/dev/null 2>&1 || true
docker run -d --name neko --restart unless-stopped --gpus all --network host --shm-size=4g \
  -e NEKO_DESKTOP_SCREEN=1920x1080@60 \
  -e NEKO_MEMBER_PROVIDER=multiuser \
  -e NEKO_MEMBER_MULTIUSER_USER_PASSWORD="$NEKO_PASSWORD" \
  -e NEKO_MEMBER_MULTIUSER_ADMIN_PASSWORD="$NEKO_ADMIN_PASSWORD" \
  -e NEKO_CAPTURE_VIDEO_CODEC=h264 \
  -e NEKO_WEBRTC_EPR=52000-52100 \
  -e NEKO_WEBRTC_ICELITE=1 \
  -e NEKO_WEBRTC_NAT1TO1="$PUBLIC_IP" \
  -e NEKO_SERVER_BIND=:8080 \
  ghcr.io/m1k1o/neko/nvidia-google-chrome:latest

echo "== 6/6 Dossier de téléchargement des rendus (port 8090)"
mkdir -p "$APP/captures"
cat >/etc/systemd/system/odyssee-files.service <<UNIT
[Unit]
Description=Odyssee rendus
[Service]
WorkingDirectory=$APP/captures
ExecStart=/usr/bin/python3 -m http.server 8090
Restart=always
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload && systemctl enable --now odyssee-files

cat <<MSG

Prêt.
- Démo fluide : ouvrir http://$PUBLIC_IP:8080 sur l'ordinateur de démo (mot de passe : /root/neko-password.txt),
  puis dans le Chrome distant aller sur http://127.0.0.1:4173/?quality=high
- Plans du film 4K : cd $APP && xvfb-run -a -s "-screen 0 3840x2160x24" env HEADFUL=1 CHROME_PATH=/usr/bin/google-chrome node tools/render-film.mjs http://127.0.0.1:4173
- Rendus à télécharger : http://$PUBLIC_IP:8090/film/
MSG
