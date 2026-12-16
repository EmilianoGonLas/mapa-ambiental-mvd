# Mapa ambiental de Montevideo

Mapa interactivo con variables ambientales de Montevideo a partir de los **datos abiertos de la Intendencia de Montevideo (IM)**, que se actualiza solo todos los días.

**Página:** https://emilianogonlas.github.io/mapa-ambiental-mvd/ *(se activa al habilitar GitHub Pages, ver abajo)*

## Capas

| Capa | Fuente (IM) | Actualización de la fuente |
|---|---|---|
| Aire: PM2.5 | Monitoreo de material particulado PM2.5 | diaria (datos minutales) |
| Aire: ozono | Ozono (O3) | diaria (datos minutales) |
| Playas: calidad del agua | Monitoreo de agua de playas + media geométrica de enterococos | semanal en temporada |
| Lluvia de hoy | Información pluviométrica (vista de 24 h) | cada 5 minutos |
| Nivel de agua | Limnígrafos (vista de 24 h) | cada pocos minutos |
| Contenedores | Levantes de contenedores domiciliarios (vista de 24 h) | diaria |
| Límites de municipios | SIG de la IM | estática |

Los colores de aire y playas usan como referencia guías de la OMS (PM2.5 24 h: 15 µg/m³; ozono 8 h: 100 µg/m³; enterococos, categorías de 2003). Son indicativos y no reemplazan la habilitación oficial de playas.

## Cómo funciona

```
Datos abiertos IM ──► R/actualizar.R ──► docs/data/*.geojson ──► docs/index.html (MapLibre 3D)
                         ▲                                              │
       GitHub Actions (08:00 y 18:00)                         GitHub Pages (gratis)
```

1. `R/actualizar.R` descarga los datos, calcula los indicadores y guarda un GeoJSON por capa en `docs/data/`, más `meta.json` con la fecha y el estado de cada capa. Si una capa falla, las demás se actualizan igual y la página lo avisa.
2. `.github/workflows/actualizar.yml` corre el script dos veces por día y sube los cambios.
3. GitHub Pages publica la carpeta `docs/`.

## La página

- `docs/index.html`, `docs/estilo.css` y `docs/app.js`: mapa en 3D hecho con [MapLibre GL JS](https://maplibre.org/), con el mapa de fondo de [OpenFreeMap](https://openfreemap.org/) (gratis y sin API key; si no responde, usa OpenStreetMap).
- Al abrir, la cámara vuela hacia Montevideo con el mapa inclinado y gira despacio. Los botones de abajo a la izquierda pausan el giro, pasan de 3D a 2D y vuelven a centrar.
- Lluvia en columnas 3D que crecen con los milímetros, estaciones de aire con un pulso más rápido cuanto peor es el aire, playas con un halo que late, mapa de calor de contenedores demorados y edificios en 3D al acercarse.
- Arriba, cuatro indicadores del día; al tocarlos, el mapa va a esa capa.

Para correrlo a mano: `Rscript R/actualizar.R` desde la raíz del repositorio (requiere los paquetes `sf` y `jsonlite`).

## Puesta en marcha (una sola vez)

1. **Activar la página:** *Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main`, carpeta `/docs` → Save.*
2. **Probar la actualización:** *Actions → Actualizar datos del mapa → Run workflow.* Si termina en verde, la actualización automática funciona.

## Respaldo: la PC del club

Si GitHub no logra descargar los datos de la IM (por ejemplo, si la IM bloquea conexiones desde fuera de Uruguay), la PC del club puede hacer la actualización:

1. Instalar [R](https://cran.r-project.org/) y en R correr `install.packages(c("sf", "jsonlite"))`.
2. Instalar [Git](https://git-scm.com/) y clonar este repositorio, con permiso para hacer `push`.
3. Revisar en `club/actualizar_mapa.bat` que la ruta a `Rscript.exe` coincida con la versión instalada.
4. En el **Programador de tareas** de Windows: *Crear tarea básica → Diariamente → 08:00 → Iniciar un programa →* elegir `club\actualizar_mapa.bat`. Repetir para las 18:00 si se quiere.
5. Desactivar el workflow de GitHub (*Actions → Actualizar datos del mapa → ⋯ → Disable workflow*) para que no se pisen.

## Pendientes conocidos

- La ubicación de los puntos de playa (`config/puntos_playas.csv`) es **aproximada**: conviene corregirla con las coordenadas de la IM.
- Capas a sumar: calidad de arroyos (falta georreferenciar las estaciones), islas de calor (raster), ecocentros, áreas liberadas.
