#!/usr/bin/env bash
# Arma video y GIF a partir de los cuadros que deja grabar.js
# Uso: herramientas/codificar.sh <carpeta_cuadros> <prefijo_salida> <fps> <ancho_gif>
# La carpeta tiene c0000.jpg, c0001.jpg... y escenas.txt ("escena cuadro_inicial" por línea, y "fin N" al final).
# Hace un video con todo y un GIF por escena (vuelo, fecha y ciudad, las que estén).
set -euo pipefail
DIR="$1"; OUT="$2"; FPS="$3"; ANCHO="$4"

ffmpeg -loglevel error -y -framerate "$FPS" -i "$DIR/c%04d.jpg" -c:v libx264 -preset slow -crf 20 \
  -pix_fmt yuv420p -movflags +faststart "${OUT}.mp4"

# escena, inicio y fin de cada una
paste <(awk '{print $1, $2}' "$DIR/escenas.txt") <(awk 'NR>1{print $2}' "$DIR/escenas.txt") | while read -r e a b; do
  [ -z "${b:-}" ] && continue
  case "$e" in vuelo|fecha|contenedores) ;; *) continue ;; esac
  ffmpeg -nostdin -loglevel error -y -framerate "$FPS" -start_number "$a" -i "$DIR/c%04d.jpg" -frames:v "$((b - a))" \
    -vf "fps=12,scale=${ANCHO}:-1:flags=lanczos,split[x][y];[x]palettegen=max_colors=192:stats_mode=diff[p];[y][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" \
    -loop 0 "${OUT}-${e}.gif"
done
ls -la "${OUT}"*
