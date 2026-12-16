# Exploración puntual de un archivo histórico (se edita según lo que haga falta revisar).
suppressPackageStartupMessages(library(data.table))
options(width = 200)
f <- fread("config/fuentes_historicas.csv")
u <- f[capa == "lluvia"]$url
x <- fread(u[length(u) - 1])   # mayo a agosto de 2026
for (dia in c("2026-07-10", "2026-07-18")) {
  for (est in c("Centro", "Malvín", "Colón")) {
    y <- x[substr(fecha_medida, 1, 10) == dia & grepl(est, estacion_descripcion)][order(fecha_medida)]
    cat("\n==", dia, est, "registros:", nrow(y), " >0:", sum(y$precipitacion > 0, na.rm = TRUE), "\n")
    z <- y[precipitacion > 0]
    print(head(z[, .(fecha_medida, precipitacion_crudo, precipitacion)], 25))
    cat("valores distintos:", head(sort(unique(y$precipitacion)), 30), "\n")
  }
}
