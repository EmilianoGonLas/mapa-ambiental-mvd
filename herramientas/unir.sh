#!/usr/bin/env bash
# Une las escenas grabadas (partes/<formato>-<escena>/c*.jpg) y arma video y GIF en media/.
set -euo pipefail
sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg >/dev/null
mkdir -p media
for f in ${FORMATOS:-horizontal cuadrado}; do
  ls -d partes/$f-* >/dev/null 2>&1 || continue
  d="todo-$f"; mkdir -p "$d"; n=0; : > "$d/escenas.txt"
  for e in vuelo playas fecha contenedores; do
    [ -d "partes/$f-$e" ] || { echo "falta $f-$e"; continue; }
    echo "$e $n" >> "$d/escenas.txt"
    for c in $(ls partes/$f-$e/c*.jpg | sort); do cp "$c" "$(printf '%s/c%04d.jpg' "$d" "$n")"; n=$((n+1)); done
  done
  echo "fin $n" >> "$d/escenas.txt"
  if [ $f = horizontal ]; then A=960; else A=720; fi
  bash herramientas/codificar.sh "$d" "media/mapa-$f" 20 "$A"
  cp "$d/c0150.jpg" "media/mapa-$f-cuadro.jpg"
done
