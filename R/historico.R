#!/usr/bin/env Rscript
# ---------------------------------------------------------------------------
# Histórico diario de las capas del mapa (para el selector de fecha).
#
#   Rscript R/historico.R completo   reconstruye todo desde 2024
#   Rscript R/historico.R completo lluvia,pm25   reconstruye solo esas capas
#   Rscript R/historico.R            actualiza solo el período en curso
#                                    (lo llama R/actualizar.R en cada corrida)
#
# Fuentes: archivos por cuatrimestre o por año de la IM (config/fuentes_historicas.csv)
# y los datos de playas, que traen toda la serie desde 2011.
#
# Salida en docs/data/historico/:
#   indice.json                 rango de fechas disponible por capa
#   pm25.json, ozono.json       promedio y máximo diario por estación
#   lluvia.json                 lluvia diaria por pluviómetro (mm)
#   limnigrafos.json            último, mínimo y máximo diario por sensor (m)
#   playas.json                 muestras de cada punto (la página calcula la media geométrica)
#   contenedores_ubic.json      ubicación de cada contenedor
#   contenedores_resumen.json   total y demorados (> 3 días) por día
#   contenedores/AAAA-MM-DD.json  contenedores con 4 días o más sin levantar
# ---------------------------------------------------------------------------

suppressPackageStartupMessages({
  library(jsonlite)
  library(data.table)
})
options(timeout = 900, warn = 1)
invisible(Sys.setlocale("LC_ALL", "C.UTF-8"))
Sys.setenv(TZ = "America/Montevideo")

args    <- commandArgs(trailingOnly = TRUE)
COMPLETO <- length(args) > 0 && args[1] == "completo"
DESDE   <- as.Date("2024-01-01")
HOY     <- Sys.Date()
H       <- file.path("docs", "data", "historico")
dir.create(file.path(H, "contenedores"), recursive = TRUE, showWarnings = FALSE)
IM      <- "https://ckan-data.montevideo.gub.uy"
CATALOG <- "https://catalogodatos.gub.uy/api/3/action/package_show?id="
DATASET <- c(pm25 = "intendencia-montevideo-datos-por-estacion-pm-2-5",
             ozono = "intendencia-montevideo-calidad-del-aire-ozono-o3",
             lluvia = "intendencia-montevideo-informacion-pluviometrica",
             limnigrafos = "intendencia-montevideo-limnigrafo",
             contenedores = "intendencia-montevideo-informacion-de-levantes-de-contenedores-domiciliarios")

# ---- utilidades -------------------------------------------------------------

leer <- function(url) {
  tf <- tempfile(fileext = ".csv")
  on.exit(unlink(tf))
  for (i in 1:3) {
    ok <- tryCatch({ download.file(url, tf, quiet = TRUE, mode = "wb"); TRUE },
                   error = function(e) { message("  reintento ", i, ": ", conditionMessage(e)); FALSE })
    if (ok) break
    Sys.sleep(10 * i)
  }
  if (!ok) stop("no se pudo descargar ", url)
  fread(tf, encoding = "UTF-8", na.strings = c("", "NA", "null"), showProgress = FALSE)
}

leer_json <- function(f, defecto) if (file.exists(f)) fromJSON(f, simplifyVector = FALSE) else defecto
escribir  <- function(x, f) write_json(x, f, auto_unbox = TRUE, digits = NA, null = "null")
redondear <- function(x, d = 1) round(as.numeric(x), d)

# Archivos a procesar por capa: todos (modo completo) o el último publicado.
fuentes <- local({
  f <- fread("config/fuentes_historicas.csv")
  f <- f[as.Date(paste0(hasta, "-28")) >= DESDE]
  if (!COMPLETO) {
    f <- f[, .SD[.N], by = capa]          # el último de cada capa según la lista
    # por si la IM publicó un cuatrimestre nuevo que no está en la lista
    for (k in names(DATASET)) {
      nuevo <- tryCatch({
        r <- fromJSON(paste0(CATALOG, DATASET[[k]]))$result$resources
        r <- r[toupper(r$format) == "CSV" & !grepl("/vistas/", r$url), ]
        r$url[which.max(as.POSIXct(r$created, format = "%Y-%m-%dT%H:%M:%OS"))]
      }, error = function(e) NA_character_)
      if (!is.na(nuevo) && !nuevo %in% f$url) {
        message("  archivo nuevo en el catálogo para ", k, ": ", nuevo)
        f <- rbind(f, data.table(capa = k, desde = "", hasta = "", url = nuevo))
      }
    }
  }
  f
})
urls <- function(k) fuentes$url[fuentes$capa == k]

# Serie por estación: {estaciones: [{n, c}], dias: {fecha: [[i, ...], ...]}}
# Se fusiona con lo que ya hay: las fechas nuevas reemplazan a las viejas.
fusionar_series <- function(archivo, d, valores) {
  # d: data.table con columnas estacion, lon, lat, dia y las de `valores`
  ant <- leer_json(archivo, list(estaciones = list(), dias = list()))
  est <- vapply(ant$estaciones, `[[`, "", "n")
  coords <- lapply(ant$estaciones, `[[`, "c")
  nuevas <- unique(d[, .(estacion, lon, lat)], by = "estacion")
  for (j in seq_len(nrow(nuevas))) {
    if (!nuevas$estacion[j] %in% est && !is.na(nuevas$lon[j])) {
      est <- c(est, nuevas$estacion[j])
      coords <- c(coords, list(c(round(nuevas$lon[j], 6), round(nuevas$lat[j], 6))))
    }
  }
  d <- d[estacion %in% est]
  d[, i := match(estacion, est) - 1L]
  dias <- ant$dias
  for (k in split(d, by = "dia")) {
    dias[[as.character(k$dia[1])]] <- lapply(seq_len(nrow(k)), function(r)
      c(list(k$i[r]), unname(as.list(k[r, ..valores]))))
  }
  dias <- dias[order(names(dias))]
  escribir(list(estaciones = lapply(seq_along(est), function(j) list(n = est[j], c = coords[[j]])),
                dias = dias), archivo)
  message(sprintf("  %s: %d días (%s a %s)", basename(archivo), length(dias),
                  names(dias)[1], names(dias)[length(dias)]))
}

SOLO <- if (length(args) > 1) strsplit(args[2], ",")[[1]] else NULL   # p. ej. "completo lluvia"
capa <- function(nombre, expr) {
  if (!is.null(SOLO) && !nombre %in% SOLO) return(invisible())   # expr no se evalúa
  message("Histórico: ", nombre)
  tryCatch(expr, error = function(e) message("  ERROR en ", nombre, ": ", conditionMessage(e)))
}

# Lluvia de un día a partir de los registros de una estación.
# Los equipos informan un acumulado, no lo caído en cada intervalo. La mayoría lo reinicia
# a medianoche (el registro de las 00:00 trae el total del día anterior) y alguno, como
# Colón, acumula sin reiniciar. En los dos casos la lluvia del día es el máximo menos el
# mínimo de los registros del día.
lluvia_dia <- function(v) {
  v <- v[!is.na(v)]
  if (!length(v)) return(NA_real_)
  max(v) - min(v)
}

# ---- aire: PM2.5 y ozono (datos minutales) ----------------------------------
aire <- function(nombre, columna) capa(nombre, {
  # si la IM dio de baja un archivo de la lista, se sigue con los demás
  leer_si_esta <- function(u) tryCatch(leer(u), error = function(e) { message("  se omite: ", conditionMessage(e)); NULL })
  d <- rbindlist(lapply(urls(nombre), function(u) {
    x <- leer_si_esta(u)
    if (is.null(x)) return(NULL)
    x[, .(t = as.POSIXct(substr(fecha, 1, 19), tz = "America/Montevideo"),
          v = as.numeric(get(columna)), estacion, lon = as.numeric(longitud), lat = as.numeric(latitud))]
  }))
  if (!nrow(d)) stop("no se pudo descargar ningún archivo")
  d <- d[!is.na(v) & !is.na(t)]
  d[, dia := as.Date(t, tz = "America/Montevideo")]
  d <- d[dia >= DESDE & dia <= HOY]
  # un día cuenta si tiene al menos 6 horas de datos
  r <- d[, .(n = .N, prom = round(mean(v), 1), max = round(max(v), 0),
             lon = lon[1], lat = lat[1]), by = .(estacion, dia)][n >= 360]
  fusionar_series(file.path(H, paste0(nombre, ".json")), r, c("prom", "max"))
})
aire("pm25", "pm2_5")
aire("ozono", "o3")

# ---- lluvia (registros cada 5 minutos) --------------------------------------
capa("lluvia", {
  d <- rbindlist(lapply(urls("lluvia"), function(u) {
    x <- leer(u)
    x <- x[is.na(estado_medida) | estado_medida != "DESCARTADA"]
    x[, .(t = as.POSIXct(substr(fecha_medida, 1, 19), tz = "America/Montevideo"),
          mm = as.numeric(precipitacion),
          estacion = sub("^(Estación Meteorológica|Pluviómetro) - ", "", estacion_descripcion),
          lon = as.numeric(ubicacion_lon), lat = as.numeric(ubicacion_lat))]
  }))
  d <- d[!is.na(t)]
  # la lectura de las 00:00 cierra el día anterior
  d[, dia := as.Date(t - 1, tz = "America/Montevideo")]
  d <- d[dia >= DESDE & dia <= HOY]
  r <- d[, .(mm = round(lluvia_dia(mm), 1), lon = lon[1], lat = lat[1]), by = .(estacion, dia)]
  r <- r[!is.na(mm) & mm <= 250]          # más de 250 mm en un día: dato no confiable
  fusionar_series(file.path(H, "lluvia.json"), r, "mm")
})

# ---- limnígrafos -----------------------------------------------------------
capa("limnigrafos", {
  d <- rbindlist(lapply(urls("limnigrafos"), function(u) {
    x <- leer(u)
    x[, .(t = as.POSIXct(substr(fecha, 1, 19), tz = "America/Montevideo"), nivel = as.numeric(nivel),
          estacion = nombre, lon = as.numeric(longitud), lat = as.numeric(latitud))]
  }))
  d <- d[!is.na(nivel) & !is.na(t)]
  d[, dia := as.Date(t, tz = "America/Montevideo")]
  d <- d[dia >= DESDE & dia <= HOY]
  setorder(d, estacion, t)
  r <- d[, .(ultimo = round(nivel[.N], 2), min = round(min(nivel), 2), max = round(max(nivel), 2),
             lon = lon[1], lat = lat[1]), by = .(estacion, dia)]
  fusionar_series(file.path(H, "limnigrafos.json"), r, c("ultimo", "min", "max"))
})

# ---- contenedores (una foto diaria a las 06:00 con el último levante) -------
capa("contenedores", {
  f_ubic <- file.path(H, "contenedores_ubic.json")
  ubic <- leer_json(f_ubic, list())
  claves <- vapply(ubic, `[[`, "", 1)
  lon <- vapply(ubic, function(x) as.numeric(x[[2]]), 0)
  lat <- vapply(ubic, function(x) as.numeric(x[[3]]), 0)
  # ubicaciones de hoy (la vista de 24 h siempre trae coordenadas)
  hoy <- tryCatch(leer(paste0(IM, "/vistas/levantes-contenedores?format=csv")), error = function(e) NULL)
  agregar_ubic <- function(k, x, y) {
    nuevo <- !k %in% claves & !is.na(x) & !is.na(y)
    k <- k[nuevo]; x <- x[nuevo]; y <- y[nuevo]
    u <- !duplicated(k)
    claves <<- c(claves, k[u]); lon <<- c(lon, x[u]); lat <<- c(lat, y[u])
  }
  if (!is.null(hoy)) agregar_ubic(paste(hoy$cod_recorrido, hoy$posicion, sep = "#"),
                                  as.numeric(hoy$longitud), as.numeric(hoy$latitud))
  resumen <- leer_json(file.path(H, "contenedores_resumen.json"), list())
  for (u in urls("contenedores")) {
    x <- leer(u)
    x <- x[is.na(cod_motivo_inactiva) | cod_motivo_inactiva == 0]
    x[, clave := paste(cod_recorrido, posicion, sep = "#")]
    agregar_ubic(x$clave, as.numeric(x$longitud), as.numeric(x$latitud))
    x[, `:=`(dia = as.Date(substr(fecha_datos, 1, 10)),
             dias = as.integer(floor(as.numeric(difftime(
               as.POSIXct(substr(fecha_datos, 1, 19), tz = "America/Montevideo"),
               as.POSIXct(substr(ult_levante, 1, 19), tz = "America/Montevideo"), units = "days")))))]
    # más de 60 días sin levantar: casi seguro fuera de servicio (la vista del día no los muestra)
    x <- x[!is.na(dias) & dias >= 0 & dias <= 60 & dia >= DESDE & dia <= HOY]
    for (k in split(x, by = "dia")) {
      fecha <- as.character(k$dia[1])
      resumen[[fecha]] <- c(nrow(k), sum(k$dias > 3))
      dem <- k[dias >= 4]
      idx <- match(dem$clave, claves) - 1L
      ok <- !is.na(idx)
      escribir(unname(cbind(idx[ok], dem$dias[ok])), file.path(H, "contenedores", paste0(fecha, ".json")))
    }
    message(sprintf("  %s: %d días", basename(u), length(unique(x$dia))))
    rm(x); gc(verbose = FALSE)
  }
  escribir(lapply(seq_along(claves), function(j) list(claves[j], round(lon[j], 5), round(lat[j], 5))), f_ubic)
  escribir(resumen[order(names(resumen))], file.path(H, "contenedores_resumen.json"))
})

# ---- playas (toda la serie viene en un solo archivo) -------------------------
capa("playas", {
  base <- paste0(IM, "/dataset/b51c24fd-ee40-4eec-a84c-0c4f064859b0/resource/")
  m <- leer(paste0(base, "b143b5d2-5721-4efd-8ac5-9edb6e1ae3ac/download/datos_de_calidad_de_agua_en_playas.csv"))
  pts <- fread("config/puntos_playas.csv", encoding = "UTF-8")
  m <- m[desc_abreviada_punto %in% pts$codigo & substr(fecha_muestra, 1, 10) >= "2023-01-01"]
  setorder(m, desc_abreviada_punto, fecha_muestra)
  muestras <- lapply(split(m, by = "desc_abreviada_punto"), function(k) lapply(seq_len(nrow(k)), function(r)
    list(substr(k$fecha_muestra[r], 1, 16), as.numeric(k$enterococos[r]), redondear(k$temperatura[r]),
         if (is.na(k$cianobacterias[r])) NULL else k$cianobacterias[r], k$tipo[r])))
  escribir(list(puntos = lapply(seq_len(nrow(pts)), function(j)
                  list(codigo = pts$codigo[j], nombre = pts$nombre[j], c = c(pts$lon[j], pts$lat[j]))),
                muestras = muestras), file.path(H, "playas.json"))
  message(sprintf("  playas.json: %d muestras", nrow(m)))
})

# ---- índice ----------------------------------------------------------------
rango <- function(f) {
  x <- leer_json(file.path(H, f), NULL)
  if (is.null(x)) return(NULL)
  n <- if (!is.null(x$dias)) names(x$dias) else names(x)
  if (!length(n)) return(NULL)
  list(desde = min(n), hasta = max(n))
}
capas <- list(pm25 = rango("pm25.json"), ozono = rango("ozono.json"), lluvia = rango("lluvia.json"),
              limnigrafos = rango("limnigrafos.json"), contenedores = rango("contenedores_resumen.json"),
              playas = list(desde = "2023-01-01", hasta = as.character(HOY)))
capas <- capas[!vapply(capas, is.null, TRUE)]
escribir(list(desde = as.character(DESDE), hasta = as.character(HOY),
              actualizado = format(Sys.time(), "%Y-%m-%d %H:%M"), capas = capas),
         file.path(H, "indice.json"))
message("Índice listo.")
