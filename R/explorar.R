# Muestra las primeras líneas y el tamaño de los archivos históricos de la IM.
f <- read.csv("config/fuentes_historicas.csv", stringsAsFactors = FALSE)
for (k in unique(f$capa)) {
  x <- f[f$capa == k, ]
  for (u in unique(c(x$url[1], x$url[nrow(x)]))) {
    cat("\n==", k, "\n", u, "\n")
    h <- tryCatch(curlGetHeaders(u), error = function(e) conditionMessage(e))
    cat(grep("content-length|^HTTP", h, ignore.case = TRUE, value = TRUE), "\n")
    tryCatch({ con <- url(u); cat(readLines(con, n = 4, warn = FALSE), sep = "\n"); close(con) },
             error = function(e) cat("ERROR", conditionMessage(e), "\n"))
  }
}
