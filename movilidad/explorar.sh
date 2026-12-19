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
baja desc_uptu    "https://www.montevideo.gub.uy/sites/default/files/datos_abiertos/descripcion_uptu_0.txt"
baja pasada_desc  "$D/uptu_pasada_variante.txt"
baja pasada       "$D/uptu_pasada_variante.zip"
baja recargas     "$D/Locales_recargas_stm.zip"
baja recargas_desc "$D/Locales_recargas_stm.txt"
baja vel_meta     "$C/d1f03efc-cf65-40cb-9426-9f5f63798648/resource/38897a33-bb8a-476d-80cd-2ec658da2917/download/metadata.txt"
baja vel_2026_11  "$C/d1f03efc-cf65-40cb-9426-9f5f63798648/resource/d96cd756-7d24-4c0c-ba1f-35e8d6163bbf/download/velocidad_promedio_noviembre_2026.zip"
baja conteo_meta  "$C/a2b2243b-358f-4f03-b7bc-0a32c25ed10c/resource/e52cacfd-9817-427c-a240-3cfd374534ce/download/metadata_conteo.txt"
baja conteo_2026_11 "$C/a2b2243b-358f-4f03-b7bc-0a32c25ed10c/resource/41cec958-71f1-42e9-8066-cebc3f32dd2b/download/conteo_noviembre_2026.zip"
baja sensores     "$C/159475cc-6584-48d3-961c-b6fa71e14cba/resource/17e9f10c-8d5e-4984-82ce-d19531b1acdb/download/detector_latitud_longitud.csv"
baja radares_2026_11 "$C/159475cc-6584-48d3-961c-b6fa71e14cba/resource/5dec765c-529e-45aa-8bd7-1fbb9797f432/download/ubicacion_de_radares_noviembre_2026.csv"
baja cicl_2026    "$C/15a3de29-2353-4d5f-9bae-e1617fa9e974/resource/cbf468d7-90f9-4037-bfa9-313dbceaf8ac/download/conteo_ciclovia_2026.csv"
baja sin_meta    "$C/d8b39296-5fcf-4a8e-ac9f-d02a24698b97/resource/e26fc1e0-63d7-4d94-9321-31a2e0080c37/download/metadata-siniestros.txt"
baja sens_meta   "$C/159475cc-6584-48d3-961c-b6fa71e14cba/resource/5c7c6c13-ccff-4738-8e7a-d9de4ad22740/download/metadata_ubicaciones_puntos"
baja bici_desc   "$C/d8b30b0f-50c9-4d0c-aa06-a16e3a1c65c0/resource/cf645354-a4a5-406d-9d31-51fe1a524a7e/download/descripcion-de-campos.txt"
baja siniestros   "$C/d8b39296-5fcf-4a8e-ac9f-d02a24698b97/resource/f1157e84-9577-4d8f-b2f3-92c1d720ae93/download/siniestros2022.csv"
baja viajes_desc  "$C/1205fc5c-b1b5-4478-b43e-c7411949ff15/resource/83bc8b63-553e-4cc4-9061-d4a9b1e04f56/download/descripcion_de_los_atributos-1.ods"
baja viajes_2026_11 "$C/1205fc5c-b1b5-4478-b43e-c7411949ff15/resource/d344f4fa-4cf7-4865-a29d-b1badf56dc86/download/viajes_noviembre_de_2026.zip"
echo "listo" >> "$INF"
