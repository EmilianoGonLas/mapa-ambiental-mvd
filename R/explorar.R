# Exploración puntual de un archivo histórico (se edita según lo que haga falta revisar).
suppressPackageStartupMessages(library(data.table))
f <- fread("config/fuentes_historicas.csv")
u <- f[capa == "lluvia"]$url
x <- fread(u[length(u) - 1])   # mayo a agosto de 2026
x[, dia := substr(fecha_medida, 1, 10)]
cat("Columnas:", names(x), "\n")
cat("Estados:\n"); print(table(x$estado_medida, useNA = "ifany"))
d <- x[dia == "2026-08-28"]
cat("\nResumen del 28/08/2026 por estación:\n")
print(d[, .(n = .N, suma = sum(precipitacion, na.rm = TRUE), max = max(precipitacion, na.rm = TRUE),
            suma_crudo = sum(precipitacion_crudo, na.rm = TRUE), max_crudo = max(precipitacion_crudo, na.rm = TRUE),
            descartadas = sum(estado_medida == "DESCARTADA", na.rm = TRUE)), by = estacion_descripcion])
cat("\nCentro, 28/08/2026, registros con lluvia:\n")
print(head(d[grepl("Centro", estacion_descripcion) & precipitacion > 0,
             .(fecha_medida, precipitacion_crudo, precipitacion, estado_medida, observacion)], 40))
cat("\nValores más altos del cuatrimestre:\n")
print(head(x[order(-precipitacion), .(estacion_descripcion, fecha_medida, precipitacion_crudo, precipitacion, estado_medida)], 15))
cat("\nIntervalo típico entre registros (min):\n")
y <- x[grepl("Centro", estacion_descripcion)][order(fecha_medida)]
print(summary(as.numeric(diff(as.POSIXct(y$fecha_medida, tz = "UTC")), units = "mins")))
