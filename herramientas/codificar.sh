#!/usr/bin/env bash
# Arma video y GIF a partir de los cuadros que deja grabar.js
# Uso: herramientas/codificar.sh <carpeta_cuadros> <prefijo_salida> <fps> <ancho_gif>
set -euo pipefail
DIR="$1"; OUT="$2"; FPS="$3"; ANCHO="$4"
ini() { awk -v e="$1" '$1==e{print $2}' "$DIR/escenas.txt"; }
V=$(ini vuelo); P=$(ini playas); C=$(ini ciudad); R=$(ini regreso); F=$(ini fin)

# video completo
ffmpeg -loglevel error -y -framerate "$FPS" -i "$DIR/c%04d.jpg" -c:v libx264 -preset slow -crf 20 \
  -pix_fmt yuv420p -movflags +faststart "${OUT}.mp4"

gif() { # gif <desde> <hasta> <salida> <fps_gif>
  local n=$(( $2 - $1 ))
  ffmpeg -loglevel error -y -framerate "$FPS" -start_number "$1" -i "$DIR/c%04d.jpg" -frames:v "$n" \
    -vf "fps=$4,scale=${ANCHO}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=192:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" \
    -loop 0 "$3"
}
gif "$V" "$P" "${OUT}-vuelo.gif" 12
gif "$P" "$R" "${OUT}-recorrido.gif" 12
ls -la "${OUT}"*
