#!/usr/bin/env bash
# Explora los datasets de transporte de la IM: baja cada archivo, muestra
# tamaño, columnas y primeras filas, y deja muestras en movilidad/_explorar/.
set -u
OUT=movilidad/_explorar
TMP=$(mktemp -d)
mkdir -p "$OUT"
INF="$OUT/informe.txt"
: > "$INF"
UA="mapa-ambiental-mvd (datos abiertos)"
G="https://intgis.montevideo.gub.uy/sit/php/common/datos/generar_zip2.php"
C="https://ckan-data.montevideo.gub.uy/dataset"
D="https://datos-abiertos.montevideo.gub.uy"

baja() { # nombre url
  local n=$1 u=$2 f="$TMP/$1"
  echo "=================== $n" >> "$INF"
  echo "$u" >> "$INF"
  if ! curl -sSL --max-time 900 -A "$UA" -o "$f" "$u" 2>>"$INF"; then echo "FALLO descarga" >> "$INF"; return; fi
  if grep -aq "formito action" "$f" 2>/dev/null; then
    local z; z=$(grep -ao "action = '[^']*'" "$f" | sed "s/action = '//;s/'//")
    echo "segundo paso: $z" >> "$INF"
    curl -sSL --max-time 900 -A "$UA" -o "$f" "https://intgis.montevideo.gub.uy$z" 2>>"$INF"
  fi
  ls -la "$f" | awk '{print "bytes:",$5}' >> "$INF"
  file "$f" >> "$INF"
  if file "$f" | grep -qi zip; then
    mkdir -p "$TMP/x_$n"; unzip -o -q "$f" -d "$TMP/x_$n"
    ls -laR "$TMP/x_$n" | head -30 >> "$INF"
    for shp in $(find "$TMP/x_$n" -iname '*.shp'); do
      ogrinfo -so -al "$shp" 2>&1 | head -60 >> "$INF"
      ogr2ogr -f GeoJSON -t_srs EPSG:4326 -lco COORDINATE_PRECISION=6 "$OUT/${n}.geojson" "$shp" 2>>"$INF"
      ls -la "$OUT/${n}.geojson" >> "$INF"
    done
    for csv in $(find "$TMP/x_$n" -iname '*.csv' -o -iname '*.txt'); do
      echo "--- $csv ($(wc -l < "$csv") líneas)" >> "$INF"
      head -8 "$csv" | cut -c1-400 >> "$INF"
      head -3000 "$csv" > "$OUT/${n}_$(basename "$csv")"
    done
  else
    echo "líneas: $(wc -l < "$f")" >> "$INF"
    head -8 "$f" | cut -c1-500 >> "$INF"
    head -3000 "$f" > "$OUT/${n}.txt"
  fi
}

baja paradas      "$G?nom_tab=v_uptu_paradas&tipo=gis"
baja lsv          "$G?nom_tab=v_uptu_lsv&tipo=gis"
baja controles    "$G?nom_tab=v_uptu_controles&tipo=gis"
baja destinos     "$G?nom_tab=v_uptu_lsv_destinos&tipo=gis"
baja circulares   "$G?nom_tab=v_uptu_variantes_circulares&tipo=gis"
baja nomaximal    "$G?nom_tab=uptu_variante_no_maximal&tipo=gis"
baja bicicircuitos "$G?nom_tab=v_bi_bicicircuitos&tipo=gis"
baja bicicletarios "$G?nom_tab=v_bi_bicicletarios&tipo=gis"
baja cargas       "$G?nom_shp=/inetpub/wwwroot/sit/mapserv/data/tran_cargas&tipo=shp"
baja jerarquia    "$G?nom_shp=/inetpub/wwwroot/sit/mapserv/data/2_jerarq_vial&tipo=shp"
baja recargas     "$D/Locales_recargas_stm.zip"
echo "listo" >> "$INF"
