#!/usr/bin/env Rscript
# ---------------------------------------------------------------------------
# Mapa ambiental de Montevideo: descarga y prepara las capas del mapa.
#
# Fuente: datos abiertos de la Intendencia de Montevideo (IM), publicados en
# catalogodatos.gub.uy y servidos desde ckan-data.montevideo.gub.uy.
#
# Salida: un GeoJSON por capa en docs/data/ y docs/data/meta.json con la
# fecha de actualización y el estado de cada capa. La página docs/index.html
# lee esos archivos.
#
# Uso:  Rscript R/actualizar.R      (desde la carpeta raíz del repositorio)
# Requiere: paquetes sf y jsonlite.
# ---------------------------------------------------------------------------

suppressPackageStartupMessages({
  library(sf)
  library(jsonlite)
})

options(timeout = 300, warn = 1)
invisible(Sys.setlocale("LC_ALL", "C.UTF-8"))
Sys.setenv(TZ = "America/Montevideo")

IM      <- "https://ckan-data.montevideo.gub.uy"
CATALOG <- "https://catalogodatos.gub.uy/api/3/action/package_show?id="
OUT     <- file.path("docs", "data")
dir.create(OUT, showWarnings = FALSE, recursive = TRUE)

ahora <- Sys.time()
estado <- list()

# ---- utilidades -------------------------------------------------------------

descargar <- function(url) {
  tf <- tempfile(fileext = ".csv")
  download.file(url, tf, quiet = TRUE, mode = "wb",
                headers = c("User-Agent" = "mapa-ambiental-mvd (datos abiertos)"))
  tf
}

leer_csv <- function(url, ...) {
  f <- descargar(url)
  read.csv(f, encoding = "UTF-8", stringsAsFactors = FALSE,
           na.strings = c("", "NA", "null"), check.names = FALSE, ...)
}

num <- function(x) suppressWarnings(as.numeric(x))

# Fecha-hora en hora de Montevideo
fh <- function(x) as.POSIXct(substr(x, 1, 19), tz = "America/Montevideo",
                             tryFormats = c("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M"))

guardar <- function(capa, nombre, n_desc = NULL, fecha_datos = NULL) {
  ruta <- file.path(OUT, paste0(nombre, ".geojson"))
  if (file.exists(ruta)) file.remove(ruta)
  st_write(capa, ruta, driver = "GeoJSON", quiet = TRUE,
           layer_options = c("COORDINATE_PRECISION=6", "RFC7946=YES"))
  estado[[nombre]] <<- list(ok = TRUE, n = nrow(capa),
                            fecha_datos = fecha_datos, nota = n_desc)
  message(sprintf("  ok  %-12s %5d elementos", nombre, nrow(capa)))
}

capa <- function(nombre, expr) {
  message("Capa: ", nombre)
  tryCatch(expr, error = function(e) {
    message("  ERROR en ", nombre, ": ", conditionMessage(e))
    estado[[nombre]] <<- list(ok = FALSE, error = conditionMessage(e))
  })
}

puntos <- function(df, lon = "longitud", lat = "latitud") {
  df <- df[!is.na(num(df[[lon]])) & !is.na(num(df[[lat]])), , drop = FALSE]
  df[[lon]] <- num(df[[lon]]); df[[lat]] <- num(df[[lat]])
  st_as_sf(df, coords = c(lon, lat), crs = 4326)
}

# Último recurso CSV de un dataset del catálogo (los archivos de aire se
# publican por cuatrimestre y cambian de dirección).
ultimo_recurso <- function(dataset) {
  meta <- fromJSON(paste0(CATALOG, dataset))
  r <- meta$result$resources
  r <- r[toupper(r$format) == "CSV" & grepl("\\d{2}-\\d{4}", r$name), ]
  # el nombre termina en "MM-AAAA": ordenar por año y mes final
  fin <- regmatches(r$name, regexpr("\\d{2}-\\d{4}\\s*$", r$name))
  orden <- order(substr(fin, 4, 7), substr(fin, 1, 2), decreasing = TRUE)
  r$url[orden[1]]
}

# Lluvia de un día a partir de los registros de una estación, en orden de hora.
# Los equipos no informan lo caído en cada intervalo: informan un acumulado que sube con
# cada vuelco del pluviómetro (0,254 mm) y se reinicia cada tanto. Por eso la lluvia del
# día es la suma de las subidas entre un registro y el siguiente.
lluvia_dia <- function(v) {
  v <- v[!is.na(v)]
  if (length(v) < 2) return(if (length(v)) 0 else NA_real_)
  d <- diff(v)
  sum(d[d > 0 & d < 30])
}

# ---- 1. Lluvia de hoy (15 pluviómetros, cada 5 minutos) --------------------
capa("lluvia", {
  d <- leer_csv(paste0(IM, "/vistas/pluviometros_dia_actual?format=csv"))
  d <- d[d$estado_medida != "DESCARTADA", ]
  t <- fh(d$fecha_medida)
  # la lectura de las 00:00 corresponde al intervalo que cierra el día anterior
  d <- d[format(t, "%H:%M:%S") != "00:00:00", ]
  d$mm <- num(d$precipitacion)
  d <- d[order(d$estacion_id, d$fecha_medida), ]
  ag <- do.call(rbind, lapply(split(d, d$estacion_id), function(x) data.frame(
    id = x$estacion_id[1], estacion = x$estacion_descripcion[1],
    lon = x$ubicacion_lon[1], lat = x$ubicacion_lat[1],
    lluvia_mm_hoy = round(lluvia_dia(x$mm), 1), ultima_medida = max(x$fecha_medida))))
  ag$lluvia_mm_hoy[is.na(ag$lluvia_mm_hoy)] <- 0
  guardar(puntos(ag, "lon", "lat"), "lluvia",
          "Lluvia acumulada desde las 00:00 de hoy (mm)",
          max(ag$ultima_medida))
})

# ---- 2. Limnígrafos (nivel de agua) ----------------------------------------
capa("limnigrafos", {
  d <- leer_csv(paste0(IM, "/vistas/limnigrafos?format=csv"))
  d$nivel <- num(d$nivel)
  d <- d[!is.na(d$nivel), ]
  d <- d[order(d$nombre, d$fecha, decreasing = TRUE), ]
  res <- do.call(rbind, lapply(split(d, d$nombre), function(x) {
    data.frame(nombre = x$nombre[1], longitud = x$longitud[1], latitud = x$latitud[1],
               nivel = x$nivel[1], fecha = x$fecha[1],
               nivel_min_24h = min(x$nivel), nivel_max_24h = max(x$nivel))
  }))
  guardar(puntos(res), "limnigrafos", "Último nivel medido (m)", max(res$fecha))
})

# ---- 3. Contenedores: días sin levantar -------------------------------------
capa("contenedores", {
  d <- leer_csv(paste0(IM, "/vistas/levantes-contenedores?format=csv"))
  d$dias <- as.integer(num(d$dias_sin_levantar))
  fecha <- max(d$fecha_datos)
  d <- d[, c("cod_recorrido", "posicion", "dias", "longitud", "latitud")]
  guardar(puntos(d), "contenedores", "Días sin levantar por contenedor", fecha)
})

# ---- 4 y 5. Calidad de aire: PM2.5 y ozono ----------------------------------
aire <- function(nombre, dataset, columna, etiqueta) {
  capa(nombre, {
    d <- leer_csv(ultimo_recurso(dataset))
    d$valor <- num(d[[columna]])
    d$t <- fh(d$fecha)
    d <- d[!is.na(d$valor), ]
    if (nrow(d) == 0) stop("sin datos válidos")
    res <- do.call(rbind, lapply(split(d, d$estacion), function(x) {
      tmax <- max(x$t)
      u24  <- x[x$t > tmax - 24 * 3600, ]
      data.frame(estacion = x$estacion[1], longitud = x$longitud[1], latitud = x$latitud[1],
                 ultimo = x$valor[which.max(x$t)],
                 promedio_24h = round(mean(u24$valor), 1),
                 maximo_24h = max(u24$valor),
                 fecha = format(tmax, "%Y-%m-%d %H:%M"))
    }))
    guardar(puntos(res), nombre, etiqueta, max(res$fecha))
  })
}
aire("pm25", "intendencia-montevideo-datos-por-estacion-pm-2-5", "pm2_5",
     "PM2.5 (µg/m³): promedio de las últimas 24 h con datos")
aire("ozono", "intendencia-montevideo-calidad-del-aire-ozono-o3", "o3",
     "Ozono (µg/m³): promedio de las últimas 24 h con datos")

# ---- 6. Playas: último muestreo y media geométrica ---------------------------
capa("playas", {
  base <- paste0(IM, "/dataset/b51c24fd-ee40-4eec-a84c-0c4f064859b0/resource/")
  m <- leer_csv(paste0(base, "b143b5d2-5721-4efd-8ac5-9edb6e1ae3ac/download/datos_de_calidad_de_agua_en_playas.csv"))
  e <- leer_csv(paste0(base, "01e9385e-1b1f-4070-81ed-e288fe71f0d4/download/media_geometrica_de_enterococos_en_playas.csv"))
  pts <- read.csv(file.path("config", "puntos_playas.csv"), encoding = "UTF-8",
                  stringsAsFactors = FALSE)

  m <- m[order(m$fecha_muestra, decreasing = TRUE), ]
  ult <- m[!duplicated(m$desc_abreviada_punto), ]
  ult <- ult[, c("desc_abreviada_punto", "playa", "fecha_muestra", "enterococos",
                 "coliformes", "cianobacterias", "temperatura", "tipo")]

  e <- e[order(e$fecha_hasta, decreasing = TRUE), ]
  e <- e[!duplicated(e$desc_abreviada_punto), c("desc_abreviada_punto", "fecha_hasta", "mg5")]
  names(e) <- c("desc_abreviada_punto", "mg_hasta", "mg_enterococos")
  e$mg_enterococos <- round(num(e$mg_enterococos), 0)

  res <- merge(pts, ult, by.x = "codigo", by.y = "desc_abreviada_punto", all.x = TRUE)
  res <- merge(res, e, by.x = "codigo", by.y = "desc_abreviada_punto", all.x = TRUE)
  guardar(puntos(res, "lon", "lat"), "playas",
          "Último muestreo y media geométrica de enterococos (UFC/100 ml)",
          max(res$fecha_muestra, na.rm = TRUE))
})

# ---- meta.json --------------------------------------------------------------
meta <- list(actualizado = format(ahora, "%Y-%m-%d %H:%M"),
             zona_horaria = "America/Montevideo",
             capas = estado)
write_json(meta, file.path(OUT, "meta.json"), auto_unbox = TRUE, pretty = TRUE, null = "null")

n_ok <- sum(vapply(estado, function(x) isTRUE(x$ok), logical(1)))
message(sprintf("Listo: %d de %d capas actualizadas.", n_ok, length(estado)))
if (n_ok == 0) quit(status = 1)
