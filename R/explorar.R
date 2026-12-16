# Muestra las primeras líneas y el tamaño de los archivos históricos de la IM.
suppressPackageStartupMessages(library(jsonlite))
CATALOG <- "https://catalogodatos.gub.uy/api/3/action/package_show?id="
ds <- c("intendencia-montevideo-informacion-de-levantes-de-contenedores-domiciliarios",
        "intendencia-montevideo-informacion-pluviometrica",
        "intendencia-montevideo-limnigrafo",
        "intendencia-montevideo-datos-por-estacion-pm-2-5")
for (d in ds) {
  r <- fromJSON(paste0(CATALOG, d))$result$resources
  for (i in which(toupper(r$format) == "CSV")[c(1, sum(toupper(r$format) == "CSV"))]) {
    cat("\n==", r$name[i], "\n", r$url[i], "\n")
    h <- tryCatch(curlGetHeaders(r$url[i]), error = function(e) "")
    cat(grep("content-length", h, ignore.case = TRUE, value = TRUE), "\n")
    con <- url(r$url[i]); cat(readLines(con, n = 4, warn = FALSE), sep = "\n"); close(con)
  }
}
