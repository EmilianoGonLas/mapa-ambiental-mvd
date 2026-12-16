#!/usr/bin/env bash
# Arma video y GIF a partir de los cuadros que deja grabar.js
# Uso: herramientas/codificar.sh <carpeta_cuadros> <prefijo_salida> <fps> <ancho_gif>
# La carpeta tiene c0000.jpg, c0001.jpg... y escenas.txt ("escena cuadro_inicial" por línea, más "fin N").
set -euo pipefail
DIR="$1"; OUT="$2"; FPS="$3"; ANCHO="$4"
ini() { awk -v e="$1" '$1==e{print $2}' "$DIR/escenas.txt"; }

ffmpeg -loglevel error -y -framerate "$FPS" -i "$DIR/c%04d.jpg" -c:v libx264 -preset slow -crf 20 \
  -pix_fmt yuv420p -movflags +faststart "${OUT}.mp4"

gif() { # gif <desde> <hasta> <salida>
  local n=$(( $2 - $1 ))
  ffmpeg -loglevel error -y -framerate "$FPS" -start_number "$1" -i "$DIR/c%04d.jpg" -frames:v "$n" \
    -vf "fps=12,scale=${ANCHO}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=192:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" \
    -loop 0 "$3"
}
gif "$(ini vuelo)" "$(ini playas)" "${OUT}-vuelo.gif"
gif "$(ini fecha)" "$(ini ciudad)" "${OUT}-fecha.gif"
gif "$(ini ciudad)" "$(ini fin)" "${OUT}-ciudad.gif"
ls -la "${OUT}"*
