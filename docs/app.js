/* Montevideo ambiental · mapa 3D con datos abiertos de la Intendencia de Montevideo */
(() => {
'use strict';

// ---------------------------------------------------------------- configuración
const VISTA = { center: [-56.19, -34.85], zoom: 11.3, pitch: 58, bearing: -28 };
// encuadre según pantalla: en escritorio el panel tapa la derecha; en el celular hay menos ancho
const esMovil = () => window.innerWidth <= 760;
const vista = (extra = {}) => esMovil()
  ? { ...VISTA, zoom: 10.6, padding: { top: 170, bottom: 70, left: 0, right: 40 }, ...extra }
  : { ...VISTA, padding: { top: 150, bottom: 20, left: 0, right: 380 }, ...extra };
const INICIO = { center: [-56.10, -34.80], zoom: 8.6, pitch: 0, bearing: 0 };
const GIRO_GRADOS_POR_SEG = 1.6;
const ESTILOS = [
  'https://tiles.openfreemap.org/styles/dark',
  'https://tiles.openfreemap.org/styles/positron',
];
const ESTILO_RESPALDO = {   // OpenStreetMap ráster, sin API key, por si OpenFreeMap no responde
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: { osm: { type: 'raster', tileSize: 256, tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
    attribution: '© OpenStreetMap' } },
  layers: [{ id: 'osm', type: 'raster', source: 'osm', paint: { 'raster-saturation': -0.8, 'raster-brightness-max': 0.45 } }],
};
const FUENTE_TXT = ['Noto Sans Regular'];
const FUENTE_TXT_B = ['Noto Sans Bold'];
const reducirMov = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Paleta de estado (bueno / atención / malo / crítico) y rampa secuencial azul para la lluvia
const EST = { bueno: '#0aac23', alerta: '#fbb315', serio: '#f18a59', critico: '#dc3c3d', nd: '#6b7a90' };
const AZUL = ['#1757ac', '#2370cd', '#338ced', '#6aabf1', '#b6d5f8'];

const estPM25 = v => v == null ? [EST.nd, 'Sin dato'] : v <= 15 ? [EST.bueno, 'Buena'] : v <= 25 ? [EST.alerta, 'Moderada'] : v <= 37.5 ? [EST.serio, 'Mala'] : [EST.critico, 'Muy mala'];
const estO3   = v => v == null ? [EST.nd, 'Sin dato'] : v <= 100 ? [EST.bueno, 'Buena'] : v <= 120 ? [EST.alerta, 'Moderada'] : v <= 160 ? [EST.serio, 'Mala'] : [EST.critico, 'Muy mala'];
const estEnt  = v => v == null ? [EST.nd, 'Sin dato'] : v <= 40 ? [EST.bueno, 'Muy buena'] : v <= 200 ? [EST.alerta, 'Aceptable'] : v <= 500 ? [EST.serio, 'Mala'] : [EST.critico, 'Muy mala'];
const estDias = v => v <= 1 ? [EST.bueno, 'Al día'] : v <= 3 ? [EST.alerta, '2 a 3 días'] : v <= 7 ? [EST.serio, '4 a 7 días'] : [EST.critico, 'Más de 7 días'];

// ---------------------------------------------------------------- utilidades
const $ = s => document.querySelector(s);
const num = (v, d = 1) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) ? '—'
  : Number(v).toLocaleString('es-UY', { minimumFractionDigits: d, maximumFractionDigits: d });
const fechaCorta = s => {
  if (!s) return '';
  const [f, h = ''] = String(s).split(' ');
  const [a, m, d] = f.split('-');
  const anio = a === String(new Date().getFullYear()) ? '' : '/' + a;   // el año solo si no es el actual
  return `${d}/${m}${anio}${h ? ' ' + h.slice(0, 5) : ''}`;
};
const fechaLarga = s => { if (!s) return ''; const [a, m, d] = String(s).slice(0, 10).split('-'); return `${d}/${m}/${a}`; };
const isoDia = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const sumarDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDia(d); };
const cargar = url => fetch(url, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
// Aire: una estación cuya última medición tiene más de 7 días no se muestra como dato actual
const DIAS_VIGENCIA_AIRE = 7;
const vencida = s => !s || Date.now() - new Date(String(s).slice(0, 16).replace(' ', 'T') + '-03:00') > DIAS_VIGENCIA_AIRE * 864e5;
const marcarVencidas = gj => ({ ...gj, features: gj.features.map(f => (vencida(f.properties.fecha)
  ? { ...f, properties: { ...f.properties, vencida: true, promedio_24h: null, maximo_24h: null, ultimo: null } } : f)) });
const ico = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONOS = {
  playas: ico('<path d="M2 18c2 0 2-1.5 4-1.5S8 18 10 18s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><circle cx="17" cy="7" r="3"/>'),
  aire: ico('<path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h16a3 3 0 1 1-3 3"/><path d="M3 16h7"/>'),
  lluvia: ico('<path d="M7 15a4 4 0 0 1 .5-8A6 6 0 0 1 19 9a3 3 0 0 1-1 6H7z"/><path d="M8 19l-1 2M12 19l-1 2M16 19l-1 2"/>'),
  agua: ico('<path d="M2 12c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/><path d="M2 18c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/><path d="M12 3v4"/>'),
  residuos: ico('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  limites: ico('<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>'),
};

// Círculo como polígono (para las columnas 3D de lluvia)
function circuloPoligono([lon, lat], radioM, lados = 24) {
  const r = radioM / 111320, rl = r / Math.cos(lat * Math.PI / 180), c = [];
  for (let i = 0; i <= lados; i++) {
    const a = (i / lados) * 2 * Math.PI;
    c.push([lon + rl * Math.cos(a), lat + r * Math.sin(a)]);
  }
  return [c];
}

// Centro aproximado del anillo más grande (para rotular municipios)
function centroide(f) {
  const polis = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  let mejor = null, area = -1;
  for (const p of polis) {
    const ring = p[0]; let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const [x1, y1] = ring[i], [x2, y2] = ring[i + 1], k = x1 * y2 - x2 * y1;
      a += k; cx += (x1 + x2) * k; cy += (y1 + y2) * k;
    }
    if (Math.abs(a) > area) { area = Math.abs(a); mejor = [cx / (3 * a), cy / (3 * a)]; }
  }
  return mejor;
}

function animarNumero(el, valor, dec = 0, dur = 1400) {
  if (valor == null || Number.isNaN(valor)) { el.textContent = '—'; return; }
  if (reducirMov) { el.textContent = num(valor, dec); return; }
  const t0 = performance.now();
  const paso = t => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = num(valor * e, dec);
    if (k < 1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

function popupHTML({ titulo, sub, valor, unidad, estado, filas = [] }) {
  return `<div class="pop-tit">${titulo}</div>${sub ? `<div class="pop-sub">${sub}</div>` : ''}`
    + (valor !== undefined ? `<div class="pop-grande"><b>${valor}</b><small>${unidad || ''}</small></div>` : '')
    + (estado ? `<div class="pop-estado"><i style="background:${estado[0]}"></i>${estado[1]}</div>` : '')
    + (filas.length ? `<dl class="pop-filas">${filas.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : '');
}

// ---------------------------------------------------------------- mapa
let mapa, giroActivo = !reducirMov, en3D = true, popup;
const marcadores = {};          // capa -> [maplibregl.Marker]
const capasMapa = {};           // capa -> [ids de capas de MapLibre]

async function elegirEstilo() {
  for (const url of ESTILOS) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined });
      if (r.ok) return url;
    } catch (e) { /* siguiente */ }
  }
  return ESTILO_RESPALDO;
}

function primeraCapaSimbolos() {
  const capa = mapa.getStyle().layers.find(l => l.type === 'symbol');
  return capa ? capa.id : undefined;
}

function agregarEdificios() {
  const st = mapa.getStyle();
  if (!st.sources.openmaptiles) return;
  if (st.layers.some(l => l.type === 'fill-extrusion')) {           // el estilo ya trae edificios 3D
    st.layers.filter(l => l.type === 'fill-extrusion').forEach(l =>
      mapa.setPaintProperty(l.id, 'fill-extrusion-color', '#1b2740'));
    return;
  }
  mapa.addLayer({
    id: 'edificios-3d', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 13,
    paint: {
      'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8], 0, '#18233a', 40, '#22325a', 120, '#2c4378'],
      'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, ['coalesce', ['get', 'render_height'], 8]],
      'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
      'fill-extrusion-opacity': 0.85,
    },
  }, primeraCapaSimbolos());
}

function agregarCielo() {
  if (typeof mapa.setSky !== 'function') return;
  try {
    mapa.setSky({ 'sky-color': '#0b1220', 'horizon-color': '#1d3557', 'fog-color': '#0b1220',
      'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.2 });
  } catch (e) { /* versión sin cielo */ }
}

// ---------------------------------------------------------------- capas de datos
function capaMunicipios(gj) {
  mapa.addSource('municipios', { type: 'geojson', data: gj });
  const etiquetas = { type: 'FeatureCollection', features: gj.features.map(f => ({
    type: 'Feature', properties: { t: 'Municipio ' + f.properties.municipio },
    geometry: { type: 'Point', coordinates: centroide(f) } })) };
  mapa.addSource('municipios-et', { type: 'geojson', data: etiquetas });
  mapa.addLayer({ id: 'mun-brillo', type: 'line', source: 'municipios',
    paint: { 'line-color': '#4fd1c5', 'line-width': 7, 'line-blur': 6, 'line-opacity': 0.18 } });
  mapa.addLayer({ id: 'mun-linea', type: 'line', source: 'municipios',
    paint: { 'line-color': '#7fe3d9', 'line-width': 1.1, 'line-opacity': 0.55, 'line-dasharray': [3, 2] } });
  const ids = ['mun-brillo', 'mun-linea'];
  if (mapa.getStyle().glyphs) {
    mapa.addLayer({ id: 'mun-et', type: 'symbol', source: 'municipios-et', maxzoom: 13,
      layout: { 'text-field': ['get', 't'], 'text-font': FUENTE_TXT_B, 'text-size': 12, 'text-letter-spacing': 0.12,
        'text-transform': 'uppercase', 'text-allow-overlap': false },
      paint: { 'text-color': 'rgba(159, 231, 223, 0.55)', 'text-halo-color': 'rgba(11,18,32,.8)', 'text-halo-width': 1.2 } });
    ids.push('mun-et');
  }
  capasMapa.municipios = ids;
}

function capaContenedores(gj) {
  mapa.addSource('contenedores', { type: 'geojson', data: gj });
  mapa.addLayer({ id: 'cont-calor', type: 'heatmap', source: 'contenedores', maxzoom: 16,
    paint: {
      'heatmap-weight': ['interpolate', ['linear'], ['get', 'dias'], 0, 0, 2, 0.05, 4, 0.45, 8, 0.85, 20, 1],
      'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 9, 0.45, 14, 1.6],
      'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 9, 6, 12, 14, 15, 26],
      'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'],
        0, 'rgba(0,0,0,0)', 0.15, 'rgba(251,179,21,0.18)', 0.4, 'rgba(241,138,89,0.55)', 0.7, 'rgba(220,60,61,0.8)', 1, '#ff8a80'],
      'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.75, 13.5, 0.7, 15.5, 0],
    } }, primeraCapaSimbolos());
  mapa.addLayer({ id: 'cont-pts', type: 'circle', source: 'contenedores', minzoom: 13.5,
    paint: {
      'circle-color': ['step', ['get', 'dias'], EST.bueno, 2, EST.alerta, 4, EST.serio, 8, EST.critico],
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 13.5, 2, 17, 7],
      'circle-stroke-color': '#0b1220', 'circle-stroke-width': 1,
      'circle-opacity': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.5, 1],
      'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.5, 1],
    } });
  capasMapa.contenedores = ['cont-calor', 'cont-pts'];
  mapa.on('click', 'cont-pts', e => {
    const p = e.features[0].properties;
    abrirPopup(e.lngLat, popupHTML({ titulo: 'Contenedor', sub: `Circuito ${p.cod_recorrido} · posición ${p.posicion}`,
      valor: p.dias, unidad: p.dias == 1 ? 'día sin levantar' : 'días sin levantar', estado: estDias(+p.dias) }));
  });
  cursorMano('cont-pts');
}

const columnasLluvia = gj => ({ type: 'FeatureCollection', features: gj.features.map(f => {
  const mm = +f.properties.lluvia_mm_hoy || 0;
  return { type: 'Feature', properties: { ...f.properties, mm, h: 120 + mm * 140 },
    geometry: { type: 'Polygon', coordinates: circuloPoligono(f.geometry.coordinates, 240) } };
}) });
// las columnas "crecen" al aparecer
function crecerLluvia(espera = 0) {
  const dur = reducirMov ? 0 : 2200;
  setTimeout(() => {
    const t0 = performance.now();
    const paso = t => {
      const k = dur ? Math.min(1, (t - t0) / dur) : 1, e = 1 - Math.pow(1 - k, 3);
      mapa.setPaintProperty('lluvia-col', 'fill-extrusion-height', ['*', ['get', 'h'], e]);
      if (k < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }, reducirMov ? 0 : espera);
}
function capaLluvia(gj) {
  mapa.addSource('lluvia', { type: 'geojson', data: columnasLluvia(gj) });
  mapa.addSource('lluvia-pts', { type: 'geojson', data: gj });
  mapa.addLayer({ id: 'lluvia-base', type: 'circle', source: 'lluvia-pts',
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 6, 14, 26], 'circle-color': '#338ced',
      'circle-opacity': 0.18, 'circle-blur': 0.8 } });
  mapa.addLayer({ id: 'lluvia-col', type: 'fill-extrusion', source: 'lluvia',
    paint: {
      'fill-extrusion-color': ['interpolate', ['linear'], ['get', 'mm'], 0, AZUL[0], 5, AZUL[1], 20, AZUL[2], 50, AZUL[3], 100, AZUL[4]],
      'fill-extrusion-height': 0, 'fill-extrusion-opacity': 0.9,
    } });
  capasMapa.lluvia = ['lluvia-base', 'lluvia-col'];
  if (mapa.getStyle().glyphs) {
    mapa.addLayer({ id: 'lluvia-et', type: 'symbol', source: 'lluvia-pts', minzoom: 10.5,
      layout: { 'text-field': ['case', ['>', ['to-number', ['get', 'lluvia_mm_hoy'], 0], 0],
        ['concat', ['to-string', ['get', 'lluvia_mm_hoy']], ' mm'], ''], 'text-font': FUENTE_TXT_B,
        'text-size': 11, 'text-offset': [0, 1.4], 'text-allow-overlap': false },
      paint: { 'text-color': '#b6d5f8', 'text-halo-color': '#0b1220', 'text-halo-width': 1.4 } });
    capasMapa.lluvia.push('lluvia-et');
  }
  crecerLluvia(3800);
  mapa.on('click', 'lluvia-col', e => {
    const p = e.features[0].properties;
    abrirPopup(e.lngLat, popupHTML({ titulo: p.estacion.replace(/^(Estación Meteorológica|Pluviómetro) - /, ''),
      sub: 'Pluviómetro de la Intendencia', valor: num(p.lluvia_mm_hoy), unidad: 'mm desde las 00:00',
      filas: [['Última medida', fechaCorta(p.ultima_medida)]] }));
  });
  cursorMano('lluvia-col');
}

function capaPlayas(gj) {
  mapa.addSource('playas', { type: 'geojson', data: gj });
  const color = ['case', ['==', ['typeof', ['get', 'mg_enterococos']], 'number'],
    ['step', ['get', 'mg_enterococos'], EST.bueno, 40.5, EST.alerta, 200.5, EST.serio, 500.5, EST.critico], EST.nd];
  mapa.addLayer({ id: 'playas-halo', type: 'circle', source: 'playas',
    paint: { 'circle-color': color, 'circle-radius': 16, 'circle-blur': 0.9, 'circle-opacity': 0.45 } });
  mapa.addLayer({ id: 'playas-pt', type: 'circle', source: 'playas',
    paint: { 'circle-color': color, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 4.5, 14, 9],
      'circle-stroke-color': '#0b1220', 'circle-stroke-width': 2 } });
  capasMapa.playas = ['playas-halo', 'playas-pt'];
  if (mapa.getStyle().glyphs) {
    mapa.addLayer({ id: 'playas-et', type: 'symbol', source: 'playas', minzoom: 11.8,
      layout: { 'text-field': ['get', 'nombre'], 'text-font': FUENTE_TXT, 'text-size': 11.5,
        'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-allow-overlap': false },
      paint: { 'text-color': '#dfe7f2', 'text-halo-color': '#0b1220', 'text-halo-width': 1.4 } });
    capasMapa.playas.push('playas-et');
  }
  // halo que "respira"
  if (!reducirMov) {
    const respirar = t => {
      if (mapa.getLayer('playas-halo')) {
        const k = (Math.sin(t / 650) + 1) / 2;
        mapa.setPaintProperty('playas-halo', 'circle-radius', ['interpolate', ['linear'], ['zoom'], 9, 9 + 5 * k, 14, 18 + 8 * k]);
        mapa.setPaintProperty('playas-halo', 'circle-opacity', 0.25 + 0.3 * (1 - k));
      }
      requestAnimationFrame(respirar);
    };
    requestAnimationFrame(respirar);
  }
  mapa.on('click', 'playas-pt', e => {
    const p = e.features[0].properties, mg = p.mg_enterococos === 'null' ? null : p.mg_enterococos;
    const filas = [['Último muestreo', fechaCorta(p.fecha_muestra) || '—'], ['Enterococos (última)', num(p.enterococos, 0)]];
    if (p.cianobacterias && p.cianobacterias !== 'null') filas.push(['Cianobacterias', p.cianobacterias]);
    if (p.temperatura && p.temperatura !== 'null') filas.push(['Temperatura del agua', num(p.temperatura) + ' °C']);
    if (p.tipo && p.tipo !== 'null') filas.push(['Muestra', p.tipo]);
    abrirPopup(e.lngLat, popupHTML({ titulo: 'Playa ' + p.nombre, sub: 'Media geométrica de enterococos · UFC/100 ml',
      valor: num(mg, 0), unidad: 'UFC/100 ml', estado: estEnt(mg == null ? null : +mg), filas }));
  });
  cursorMano('playas-pt');
}

function marcadoresAire(capa, gj, estFn, nombreCont) {
  (marcadores[capa] || []).forEach(m => m.remove());
  marcadores[capa] = gj.features.map(f => {
    const p = f.properties, [col, txt] = p.vencida ? [EST.nd, 'Sin datos recientes'] : estFn(p.promedio_24h);
    const vel = { [EST.bueno]: '3s', [EST.alerta]: '2.2s', [EST.serio]: '1.5s', [EST.critico]: '1s' }[col] || '3s';
    const el = document.createElement('div');
    el.className = 'estacion' + (p.vencida ? ' vencida' : '');
    el.style.setProperty('--c', col); el.style.setProperty('--vel', vel);
    el.innerHTML = `<span class="pulso"></span><span class="pulso p2"></span><span class="nucleo"></span>
      <span class="rotulo"><em>${capa === 'ozono' ? 'O₃' : 'PM2.5'}</em>${p.vencida ? '<small>sin datos recientes</small>' : `${num(p.promedio_24h)}<small>µg/m³</small>`}</span>`;
    el.setAttribute('role', 'button'); el.setAttribute('aria-label', `${nombreCont} en ${p.estacion}: ${txt}`);
    el.addEventListener('click', ev => {
      ev.stopPropagation();
      if (p.vencida) {
        abrirPopup(f.geometry.coordinates, popupHTML({ titulo: p.estacion, sub: nombreCont,
          estado: [col, txt], filas: [['Última medición', fechaCorta(p.fecha) || '—']] }));
        return;
      }
      const filas = p.historico
        ? [['Máximo del día', num(p.maximo_24h, 0) + ' µg/m³'], ['Día', fechaLarga(p.fecha)]]
        : [['Último valor', num(p.ultimo, 0) + ' µg/m³'], ['Máximo 24 h', num(p.maximo_24h, 0) + ' µg/m³'], ['Datos al', fechaCorta(p.fecha)]];
      abrirPopup(f.geometry.coordinates, popupHTML({ titulo: p.estacion,
        sub: `${nombreCont} · ${p.historico ? 'promedio del día' : 'promedio de 24 h'}`,
        valor: num(p.promedio_24h), unidad: 'µg/m³', estado: [col, txt], filas }));
    });
    return new maplibregl.Marker({ element: el }).setLngLat(f.geometry.coordinates).addTo(mapa);
  });
}

function marcadoresLimnigrafos(gj) {
  (marcadores.limnigrafos || []).forEach(m => m.remove());
  marcadores.limnigrafos = gj.features.map(f => {
    const p = f.properties, el = document.createElement('div');
    el.className = 'sensor';
    el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 10c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/><path d="M2 16c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/></svg>';
    el.setAttribute('role', 'button'); el.setAttribute('aria-label', 'Limnígrafo ' + p.nombre);
    el.addEventListener('click', ev => {
      ev.stopPropagation();
      abrirPopup(f.geometry.coordinates, popupHTML({ titulo: p.nombre, sub: 'Limnígrafo · nivel de agua',
        valor: num(p.nivel, 2), unidad: 'm', filas: [[p.historico ? 'Mínimo del día' : 'Mínimo 24 h', num(p.nivel_min_24h, 2) + ' m'],
          [p.historico ? 'Máximo del día' : 'Máximo 24 h', num(p.nivel_max_24h, 2) + ' m'],
          [p.historico ? 'Día' : 'Medido', p.historico ? fechaLarga(p.fecha) : fechaCorta(p.fecha)]] }));
    });
    return new maplibregl.Marker({ element: el }).setLngLat(f.geometry.coordinates).addTo(mapa);
  });
}

function abrirPopup(lngLat, html) {
  if (popup) popup.remove();
  popup = new maplibregl.Popup({ offset: 14, maxWidth: '300px' }).setLngLat(lngLat).setHTML(html).addTo(mapa);
  pausarGiro();
}
function cursorMano(id) {
  mapa.on('mouseenter', id, () => { mapa.getCanvas().style.cursor = 'pointer'; });
  mapa.on('mouseleave', id, () => { mapa.getCanvas().style.cursor = ''; });
}

// ---------------------------------------------------------------- panel de capas
const CAPAS = [
  { id: 'playas', nombre: 'Playas', sub: 'Calidad del agua', ico: 'playas', on: true,
    desc: 'Media geométrica de enterococos de los últimos muestreos en cada playa. Cuanto más baja, mejor.',
    leyenda: [[EST.bueno, '≤ 40 muy buena'], [EST.alerta, '41–200 aceptable'], [EST.serio, '201–500 mala'], [EST.critico, '> 500 muy mala'], [EST.nd, 'sin dato']] },
  { id: 'pm25', nombre: 'PM2.5', sub: 'Material particulado fino', ico: 'aire', on: true,
    desc: 'Promedio de las últimas 24 h en las estaciones automáticas. Guía de la OMS: 15 µg/m³ en 24 h. El pulso es más rápido cuanto peor es el aire.',
    leyenda: [[EST.bueno, '≤ 15 buena'], [EST.alerta, '15–25 moderada'], [EST.serio, '25–37,5 mala'], [EST.critico, '> 37,5 muy mala']] },
  { id: 'ozono', nombre: 'Ozono', sub: 'O₃ troposférico', ico: 'aire', on: false,
    desc: 'Promedio de las últimas 24 h. Guía de la OMS: 100 µg/m³ en 8 h.',
    leyenda: [[EST.bueno, '≤ 100 buena'], [EST.alerta, '100–120 moderada'], [EST.serio, '120–160 mala'], [EST.critico, '> 160 muy mala']] },
  { id: 'lluvia', nombre: 'Lluvia de hoy', sub: '15 pluviómetros', ico: 'lluvia', on: true,
    desc: 'Lluvia acumulada desde las 00:00. La altura de cada columna crece con los milímetros.',
    rampa: { colores: AZUL, marcas: ['0', '5', '20', '50', '100+ mm'] } },
  { id: 'contenedores', nombre: 'Contenedores', sub: 'Días sin levantar', ico: 'residuos', on: true,
    desc: 'El mapa de calor marca las zonas con contenedores demorados. Al acercarte aparece cada contenedor.',
    leyenda: [[EST.bueno, '0–1 días'], [EST.alerta, '2–3'], [EST.serio, '4–7'], [EST.critico, 'más de 7']] },
  { id: 'limnigrafos', nombre: 'Nivel de agua', sub: 'Limnígrafos', ico: 'agua', on: true,
    desc: 'Último nivel medido en los sensores de nivel de la Intendencia.', leyenda: [['#63b3ed', 'sensor de nivel']] },
  { id: 'municipios', nombre: 'Municipios', sub: 'Límites', ico: 'limites', on: true,
    desc: 'Límites de los ocho municipios de Montevideo.', leyenda: [['#7fe3d9', 'límite']] },
];

function mostrarCapa(id, ver) {
  (capasMapa[id] || []).forEach(l => mapa.getLayer(l) && mapa.setLayoutProperty(l, 'visibility', ver ? 'visible' : 'none'));
  (marcadores[id] || []).forEach(m => { m.getElement().style.display = ver ? '' : 'none'; });
  const chk = document.querySelector(`#capa-${id} input`);
  if (chk) chk.checked = ver;
}

function armarPanel(meta, fallidas) {
  const cont = $('#capas');
  CAPAS.forEach((c, i) => {
    const info = (meta.capas || {})[c.id] || {};
    const div = document.createElement('section');
    div.className = 'capa' + (i === 0 ? ' abierta' : '');
    div.id = 'capa-' + c.id;
    const ley = c.rampa
      ? `<div class="leyenda rampa"><div class="barra" style="background:linear-gradient(90deg,${c.rampa.colores.join(',')})"></div>
           <div class="marcas">${c.rampa.marcas.map(m => `<span>${m}</span>`).join('')}</div></div>`
      : `<div class="leyenda">${c.leyenda.map(([col, t]) => `<span><i style="background:${col}"></i>${t}</span>`).join('')}</div>`;
    div.innerHTML = `
      <div class="capa-cab">
        <span class="capa-ico" style="color:${c.ico === 'lluvia' || c.ico === 'agua' ? '#63b3ed' : c.ico === 'limites' ? '#7fe3d9' : c.ico === 'residuos' ? '#f18a59' : c.ico === 'playas' ? '#4fd1c5' : '#b6d5f8'}">${ICONOS[c.ico]}</span>
        <span class="capa-tit">${c.nombre}<small>${c.sub}</small></span>
        <label class="interruptor" title="Mostrar u ocultar"><input type="checkbox" ${c.on ? 'checked' : ''} aria-label="Mostrar ${c.nombre}"><span></span></label>
      </div>
      <div class="capa-cuerpo"><div>
        <p class="capa-desc">${c.desc}</p>
        ${fallidas.has(c.id) || info.ok === false ? '<p class="capa-error">No se pudo actualizar en la última corrida.</p>' : ''}
        <p class="capa-sindato" hidden>No hay datos de esta capa para el día elegido.</p>
        ${(c.id === 'pm25' || c.id === 'ozono') && info.fecha_datos && vencida(info.fecha_datos)
          ? `<p class="capa-error">Sin datos recientes. Última medición publicada: ${fechaCorta(info.fecha_datos)}</p>`
          : info.fecha_datos ? `<p class="capa-fecha">Datos al ${fechaCorta(info.fecha_datos)}</p>` : ''}
        ${ley}
      </div></div>`;
    div.querySelector('.capa-cab').addEventListener('click', ev => {
      if (ev.target.closest('.interruptor')) return;
      div.classList.toggle('abierta');
    });
    div.querySelector('input').addEventListener('change', ev => mostrarCapa(c.id, ev.target.checked));
    cont.appendChild(div);
    if (!c.on) mostrarCapa(c.id, false);
  });
}

// ---------------------------------------------------------------- indicadores
let datosVista = {};      // datos que se muestran ahora (hoy o un día pasado)
function valoresKPI(datos, extra = {}) {
  const kp = (id, v, dec = 0) => animarNumero(document.querySelector(`[data-n="${id}"]`), v, dec);
  const chip = (sel, est) => {
    const el = document.querySelector(sel);
    if (!el) return;
    el.parentElement.querySelectorAll('.estado').forEach(x => x.remove());
    if (est) el.insertAdjacentHTML('afterend', `<span class="estado"><i style="background:${est[0]}"></i>${est[1]}</span>`);
  };
  const sinDato = id => { const el = document.querySelector(`[data-n="${id}"]`); el.textContent = '—'; };
  if (datos.playas && datos.playas.features.length) {
    const con = datos.playas.features.filter(x => x.properties.mg_enterococos != null);
    if (con.length) kp('kpi-playas', con.filter(x => x.properties.mg_enterococos <= 200).length); else sinDato('kpi-playas');
    $('#kpi-playas-de').textContent = con.length ? `de ${con.length}` : 'sin muestreos';
  } else { sinDato('kpi-playas'); $('#kpi-playas-de').textContent = ''; }
  const pmVigentes = datos.pm25 ? datos.pm25.features.filter(x => !x.properties.vencida) : [];
  if (pmVigentes.length) {
    const m = pmVigentes.reduce((a, b) => (b.properties.promedio_24h > a.properties.promedio_24h ? b : a));
    kp('kpi-pm25', m.properties.promedio_24h, 1);
    $('#kpi-pm25-pie').textContent = `${extra.pasado ? 'promedio del día' : 'promedio 24 h'} · ${m.properties.estacion}`;
    chip('#kpi-pm25-pie', estPM25(m.properties.promedio_24h));
  } else { sinDato('kpi-pm25'); $('#kpi-pm25-pie').textContent = 'sin datos'; chip('#kpi-pm25-pie', null); }
  $('#kpi-lluvia-et').textContent = extra.pasado ? 'Lluvia del día' : 'Lluvia hoy';
  if (datos.lluvia && datos.lluvia.features.length) {
    const m = datos.lluvia.features.reduce((a, b) => ((+b.properties.lluvia_mm_hoy) > (+a.properties.lluvia_mm_hoy) ? b : a));
    kp('kpi-lluvia', +m.properties.lluvia_mm_hoy, 1);
    $('#kpi-lluvia-pie').textContent = +m.properties.lluvia_mm_hoy > 0
      ? 'máximo · ' + m.properties.estacion.replace(/^(Estación Meteorológica|Pluviómetro) - /, '')
      : (extra.pasado ? 'sin lluvia registrada' : 'sin lluvia registrada hoy');
  } else { sinDato('kpi-lluvia'); $('#kpi-lluvia-pie').textContent = 'sin datos'; }
  if (extra.contResumen) {
    const [total, dem] = extra.contResumen;
    kp('kpi-cont', total ? 100 * dem / total : null, 1);
  } else if (datos.contenedores && datos.contenedores.features.length) {
    const f = datos.contenedores.features;
    kp('kpi-cont', 100 * f.filter(x => x.properties.dias > 3).length / f.length, 1);
  } else sinDato('kpi-cont');
}

function armarKPIs() {
  document.querySelectorAll('.kpi').forEach(k => k.addEventListener('click', () => {
    const id = k.dataset.capa, gj = datosVista[id];
    mostrarCapa(id, true);
    document.querySelectorAll('.capa').forEach(c => c.classList.toggle('abierta', c.id === 'capa-' + id));
    document.getElementById('capa-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    if (!gj || !gj.features.length) return;
    const b = new maplibregl.LngLatBounds();
    gj.features.forEach(f => b.extend(f.geometry.coordinates));
    pausarGiro();
    mapa.fitBounds(b, { padding: margenes(), maxZoom: 13.5, pitch: en3D ? 55 : 0, duration: reducirMov ? 0 : 2200 });
  }));
}

// ---------------------------------------------------------------- días pasados
const FC = features => ({ type: 'FeatureCollection', features });
const punto = (c, properties) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: c } });
const historico = {};     // archivos ya cargados
const cargarHist = nombre => (historico[nombre] ??= cargar(`data/historico/${nombre}`).catch(() => null));
let datosHoy = {}, fechaHoy = null, indiceHist = null, fallidasHoy = new Set();

// Serie por estación -> GeoJSON del día
function serieDia(h, dia, props) {
  if (!h || !h.dias[dia]) return null;
  return FC(h.dias[dia].map(([i, ...v]) => punto(h.estaciones[i].c, { ...props(h.estaciones[i].n, v), historico: true, fecha: dia })));
}

// Playas: último muestreo y media geométrica de los últimos 5 en los 45 días previos
function playasDia(h, dia) {
  if (!h) return null;
  const fin = dia + ' 23:59', desde = sumarDias(dia, -45);
  const nulo = v => (v === null || v === undefined || v === 'NA' || v === '') ? null : v;
  return FC(h.puntos.map(p => {
    const ms = (h.muestras[p.codigo] || []).filter(m => m[0] <= fin && m[0].slice(0, 10) >= desde);
    const u = ms[ms.length - 1];
    const ult5 = ms.slice(-5).map(m => nulo(m[1])).filter(v => v !== null).map(v => Math.max(1, +v));
    const mg = ult5.length ? Math.round(Math.exp(ult5.reduce((a, v) => a + Math.log(v), 0) / ult5.length)) : null;
    return punto(p.c, { codigo: p.codigo, nombre: p.nombre, historico: true,
      fecha_muestra: u ? u[0] : null, enterococos: u ? nulo(u[1]) : null, temperatura: u ? nulo(u[2]) : null,
      cianobacterias: u ? nulo(u[3]) : null, tipo: u ? nulo(u[4]) : null, mg_enterococos: mg });
  }));
}

async function datosDelDia(dia) {
  const [pm, oz, ll, li, pl, cr, cu, cd] = await Promise.all(['pm25.json', 'ozono.json', 'lluvia.json', 'limnigrafos.json',
    'playas.json', 'contenedores_resumen.json', 'contenedores_ubic.json'].map(cargarHist)
    .concat([cargar(`data/historico/contenedores/${dia}.json`).catch(() => null)]));
  const aire = (n, [prom, max]) => ({ estacion: n, promedio_24h: prom, maximo_24h: max, ultimo: null });
  const d = {
    pm25: serieDia(pm, dia, aire),
    ozono: serieDia(oz, dia, aire),
    lluvia: serieDia(ll, dia, (n, [mm]) => ({ estacion: n, lluvia_mm_hoy: mm, ultima_medida: dia })),
    limnigrafos: serieDia(li, dia, (n, [u, mn, mx]) => ({ nombre: n, nivel: u, nivel_min_24h: mn, nivel_max_24h: mx })),
    playas: playasDia(pl, dia),
    contenedores: (cd && cu) ? FC(cd.map(([i, dias]) => {
      const [clave, lon, lat] = cu[i]; const [rec, pos] = clave.split('#');
      return punto([lon, lat], { cod_recorrido: rec, posicion: pos, dias });
    })) : null,
  };
  return { datos: d, contResumen: cr && cr[dia] ? cr[dia] : null };
}

// Pone en el mapa los datos de un día (o los de hoy)
function mostrarDatos(datos, pasado) {
  const vacio = FC([]);
  const ok = id => datos[id] && datos[id].features.length;
  const fuente = (id, gj) => { const s = mapa.getSource(id); if (s) s.setData(gj); };
  if (mapa.getSource('lluvia')) {
    fuente('lluvia', columnasLluvia(datos.lluvia || vacio)); fuente('lluvia-pts', datos.lluvia || vacio);
    mapa.setPaintProperty('lluvia-col', 'fill-extrusion-height', 0); crecerLluvia(150);
  } else if (ok('lluvia')) capaLluvia(datos.lluvia);
  if (mapa.getSource('playas')) fuente('playas', datos.playas || vacio); else if (ok('playas')) capaPlayas(datos.playas);
  if (mapa.getSource('contenedores')) fuente('contenedores', datos.contenedores || vacio);
  else if (ok('contenedores')) capaContenedores(datos.contenedores);
  marcadoresAire('pm25', datos.pm25 || vacio, estPM25, 'PM2.5');
  marcadoresAire('ozono', datos.ozono || vacio, estO3, 'Ozono');
  marcadoresLimnigrafos(datos.limnigrafos || vacio);
  // respetar los interruptores y avisar qué capas no tienen datos ese día
  CAPAS.forEach(c => {
    if (c.id === 'municipios') return;
    const chk = document.querySelector(`#capa-${c.id} input`);
    mostrarCapa(c.id, chk ? chk.checked : c.on);
    const nota = document.querySelector(`#capa-${c.id} .capa-sindato`);
    if (nota) nota.hidden = !!ok(c.id) || (!pasado && !fallidasHoy.has(c.id));
    document.getElementById('capa-' + c.id)?.classList.toggle('vacia', pasado && !ok(c.id));
    const sub = document.querySelector(`#capa-${c.id} .capa-tit small`);
    if (c.id === 'lluvia') document.querySelector('#capa-lluvia .capa-tit').firstChild.textContent = pasado ? 'Lluvia del día' : 'Lluvia de hoy';
    if (c.id === 'contenedores' && sub) sub.textContent = pasado ? '4 días o más sin levantar' : 'Días sin levantar';
  });
  document.querySelectorAll('.capa-fecha').forEach(el => { el.hidden = pasado; });
  datosVista = datos;
}

async function irAFecha(dia) {
  if (!dia || !indiceHist) return;
  dia = dia < indiceHist.desde ? indiceHist.desde : dia > fechaHoy ? fechaHoy : dia;
  const input = $('#f-input'); input.value = dia;
  $('#f-texto').textContent = fechaLarga(dia);
  $('#f-sig').disabled = dia >= fechaHoy; $('#f-ant').disabled = dia <= indiceHist.desde;
  $('#f-hoy').hidden = dia === fechaHoy;
  if (popup) popup.remove();
  const pasado = dia !== fechaHoy;
  document.body.classList.toggle('pasado', pasado);
  if (!pasado) {
    mostrarDatos(datosHoy, false); valoresKPI(datosHoy);
    $('#actualizado').textContent = textoActualizado;
    return;
  }
  $('#fecha').classList.add('cargando');
  try {
    const { datos, contResumen } = await datosDelDia(dia);
    if ($('#f-input').value !== dia) return;   // el usuario ya eligió otro día
    mostrarDatos(datos, true); valoresKPI(datos, { pasado: true, contResumen });
    $('#actualizado').textContent = `Mostrando el ${fechaLarga(dia)} · datos históricos de la Intendencia`;
  } finally { $('#fecha').classList.remove('cargando'); }
}

let textoActualizado = '';
async function armarFecha(meta) {
  indiceHist = await cargar('data/historico/indice.json').catch(() => null);
  if (!indiceHist) return;                     // sin histórico: el selector no aparece
  fechaHoy = (meta.actualizado || isoDia(new Date())).slice(0, 10);
  const input = $('#f-input');
  input.min = indiceHist.desde; input.max = fechaHoy; input.value = fechaHoy;
  $('#f-texto').textContent = fechaLarga(fechaHoy);
  $('#fecha').hidden = false;
  input.addEventListener('change', () => irAFecha(input.value));
  $('#f-ant').addEventListener('click', () => irAFecha(sumarDias(input.value, -1)));
  $('#f-sig').addEventListener('click', () => irAFecha(sumarDias(input.value, 1)));
  $('#f-hoy').addEventListener('click', () => irAFecha(fechaHoy));
  $('#f-sig').disabled = true; $('#f-hoy').hidden = true;
}

function margenes() {
  if (!esMovil()) return { top: 240, bottom: 60, left: 60, right: 400 };
  const cab = document.getElementById('cabecera').getBoundingClientRect();
  return { top: Math.round(cab.bottom) + 30, bottom: 90, left: 30, right: 70 };
}

// ---------------------------------------------------------------- cámara
let ultimoT = null;
function bucleGiro(t) {
  if (giroActivo && ultimoT !== null && !mapa.isMoving()) {
    mapa.setBearing(mapa.getBearing() - GIRO_GRADOS_POR_SEG * (t - ultimoT) / 1000);
  }
  ultimoT = t;
  requestAnimationFrame(bucleGiro);
}
function pausarGiro() { giroActivo = false; actualizarBotones(); }
function actualizarBotones() {
  $('#btn-giro').classList.toggle('activo', giroActivo); $('#btn-giro').setAttribute('aria-pressed', giroActivo);
  $('#btn-3d').classList.toggle('activo', en3D); $('#btn-3d').setAttribute('aria-pressed', en3D);
  $('#btn-3d').textContent = en3D ? '3D' : '2D';
}
function controlesCamara() {
  ['mousedown', 'touchstart', 'wheel', 'dragstart'].forEach(ev => mapa.on(ev, pausarGiro));
  $('#btn-giro').addEventListener('click', () => { giroActivo = !giroActivo; actualizarBotones(); });
  $('#btn-3d').addEventListener('click', () => {
    en3D = !en3D; actualizarBotones();
    mapa.easeTo({ pitch: en3D ? VISTA.pitch : 0, bearing: en3D ? mapa.getBearing() : 0, duration: 1200 });
  });
  $('#btn-centro').addEventListener('click', () => {
    mapa.flyTo(vista({ pitch: en3D ? VISTA.pitch : 0, duration: reducirMov ? 0 : 2500 }));
  });
  const tir = $('#panel-tirador');
  tir.addEventListener('click', () => {
    if (window.innerWidth > 760) return;
    const cerrado = $('#panel').classList.toggle('cerrado');
    tir.setAttribute('aria-expanded', String(!cerrado));
  });
  if (window.innerWidth <= 760) { $('#panel').classList.add('cerrado'); tir.setAttribute('aria-expanded', 'false'); }
  // En el celular el resumen arranca compacto para dejar ver el mapa; el botón lo agranda.
  const pleg = $('#cab-plegar');
  const plegarCab = compacto => {
    $('#cabecera').classList.toggle('compacta', compacto);
    pleg.setAttribute('aria-expanded', String(!compacto));
  };
  pleg.addEventListener('click', () => plegarCab(!$('#cabecera').classList.contains('compacta')));
  tir.addEventListener('click', () => { if (esMovil() && !$('#panel').classList.contains('cerrado')) plegarCab(true); });
  if (esMovil()) plegarCab(true);
  actualizarBotones();
}

// ---------------------------------------------------------------- arranque
async function iniciar() {
  const estilo = await elegirEstilo();
  mapa = new maplibregl.Map({
    container: 'map', style: estilo, ...INICIO, maxPitch: 75, antialias: true,
    attributionControl: { compact: true, customAttribution: 'Datos: Intendencia de Montevideo' },
  });
  window.mapaMVD = mapa;   // acceso desde la consola y para grabar los videos
  mapa.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showCompass: true }), 'bottom-left');

  const nombres = ['municipios', 'playas', 'pm25', 'ozono', 'lluvia', 'limnigrafos', 'contenedores'];
  const promDatos = Promise.allSettled(nombres.map(n => cargar(`data/${n}.geojson`)));
  const promMeta = cargar('data/meta.json').catch(() => ({ capas: {} }));
  // basta con que el estilo esté listo: no esperamos a que bajen todas las teselas
  await new Promise(r => { if (mapa.isStyleLoaded()) r(); else mapa.once('style.load', r); });

  agregarCielo();
  agregarEdificios();
  const res = await promDatos, meta = await promMeta;
  const datos = {}, fallidas = new Set();
  res.forEach((r, i) => { if (r.status === 'fulfilled') datos[nombres[i]] = r.value; else fallidas.add(nombres[i]); });
  ['pm25', 'ozono'].forEach(n => { if (datos[n]) datos[n] = marcarVencidas(datos[n]); });

  const intentar = (n, fn) => { if (datos[n]) { try { fn(datos[n]); } catch (e) { console.error(n, e); fallidas.add(n); } } };
  intentar('municipios', capaMunicipios);
  intentar('contenedores', capaContenedores);
  intentar('lluvia', capaLluvia);
  intentar('playas', capaPlayas);
  intentar('pm25', gj => marcadoresAire('pm25', gj, estPM25, 'PM2.5'));
  intentar('ozono', gj => marcadoresAire('ozono', gj, estO3, 'Ozono'));
  intentar('limnigrafos', marcadoresLimnigrafos);

  textoActualizado = meta.actualizado
    ? `Datos abiertos de la Intendencia · actualizado el ${fechaCorta(meta.actualizado)}` : 'Datos abiertos de la Intendencia de Montevideo';
  $('#actualizado').textContent = textoActualizado;
  datosHoy = datos; datosVista = datos; fallidasHoy = fallidas;
  armarPanel(meta, fallidas);
  armarKPIs();
  valoresKPI(datos);
  controlesCamara();
  armarFecha(meta);

  // entrada: se va la pantalla de carga y la cámara vuela hacia la ciudad inclinada
  $('#intro').classList.add('fuera');
  document.body.classList.add('listo');
  if (reducirMov) mapa.jumpTo(vista());
  else mapa.flyTo(vista({ duration: 6500, curve: 1.25, essential: true }));
  mapa.once('moveend', () => { ultimoT = null; requestAnimationFrame(bucleGiro); });
}

iniciar().catch(e => {
  console.error(e);
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2') || c.getContext('webgl');
  $('#intro p').textContent = gl ? 'No se pudo cargar el mapa. Probá recargar la página.'
    : 'Este navegador no tiene activada la aceleración gráfica (WebGL), que el mapa 3D necesita.';
});
})();
