# Montevideo ambiental · mapa en vivo

![Vuelo sobre el mapa 3D de Montevideo con playas, aire, lluvia y contenedores](media/mapa-vuelo.gif)

**[Ver el mapa →](https://emilianogonlas.github.io/mapa-ambiental-mvd/)**

Un mapa en 3D que reúne en un solo lugar los datos ambientales abiertos de la Intendencia de Montevideo. Se actualiza solo, todos los días a las 8:00 y a las 18:00, y permite elegir cualquier día desde enero de 2024.

## Qué muestra

| Capa | Qué se ve |
|---|---|
| Playas | Calidad del agua en 21 playas, según la media geométrica de enterococos |
| Aire | PM2.5 y ozono en las estaciones automáticas; el pulso es más rápido cuanto peor está el aire |
| Lluvia | Milímetros acumulados en el día en 15 pluviómetros, en columnas que crecen con la lluvia |
| Nivel de agua | Último nivel de los limnígrafos |
| Contenedores | Mapa de calor de los contenedores con más días sin levantar |
| Municipios | Límites de los ocho municipios |

![Selector de fecha: un día de lluvia, con columnas que crecen según los milímetros](media/mapa-fecha.gif)

## Cómo está hecho

- **Datos:** [Catálogo Nacional de Datos Abiertos](https://catalogodatos.gub.uy/organization/intendencia-montevideo), Intendencia de Montevideo.
- **Procesamiento:** un script en R (`R/actualizar.R`) descarga los datos y arma una capa GeoJSON por tema; otro (`R/historico.R`) guarda un resumen diario de cada capa para el selector de fecha.
- **Actualización:** GitHub Actions corre el script dos veces por día.
- **Mapa:** MapLibre GL JS con mapa de fondo de OpenFreeMap, publicado en GitHub Pages.

Todo es software libre y servicios gratuitos.

## A tener en cuenta

- Los colores de aire y playas usan como referencia guías de la OMS. Son indicativos y no reemplazan la habilitación oficial de las playas.
- La ubicación de los puntos de playa es aproximada.
- Próximas capas: calidad de arroyos, islas de calor, ecocentros y áreas liberadas.

## Mapa de movilidad

![Hora pico en Montevideo: ómnibus según el horario, boletos por parada y velocidad en avenidas](media/movilidad.jpg)

**[Ver el mapa de movilidad →](https://emilianogonlas.github.io/mapa-ambiental-mvd/movilidad/)**

Un segundo mapa, con el mismo diseño, con los datos de transporte de la Intendencia. Un reloj abajo recorre el día (o lo reproduce en dos minutos) y todas las capas cambian con la hora.

| Capa | Qué se ve |
|---|---|
| Ómnibus | Cada ómnibus del STM ubicado según el horario teórico por parada (no es GPS) |
| Boletos por parada | Columnas 3D con los boletos que se cortan en cada parada a esa hora, promedio de los días hábiles del último mes |
| Recorridos | Las líneas, con grosor según las salidas por día y color según los boletos |
| Tránsito en avenidas | Velocidad y vehículos por hora en los sensores de las principales avenidas |
| Bicicleta | Bicisendas, ciclovías, calles 30, bicicletarios y el conteo diario de la ciclovía |
| Siniestros, recarga STM y carga | Personas lesionadas en siniestros (2022), locales de recarga y zonas de circulación de carga |

`R/movilidad.R` arma las capas en `docs/movilidad/data/` y GitHub Actions lo corre todos los días a las 6:30. Los archivos grandes (unos 3 GB de viajes del STM por mes) solo se procesan cuando la Intendencia publica un mes nuevo.

---

Proyecto de Emiliano González.
