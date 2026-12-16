// Graba el mapa cuadro a cuadro (reloj controlado) para hacer los GIF y el video.
// Uso: node herramientas/grabar.js <url> <carpeta_salida> <ancho> <alto> [fps] [escena]
// Con escena (vuelo, playas, fecha, contenedores), solo guarda los cuadros de esa escena:
// las anteriores se recorren sin sacar fotos. Así cada escena puede grabarse en paralelo.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [, , URL, SALIDA, ANCHO, ALTO, FPS_ARG, ESCENA] = process.argv;
const FPS = +(FPS_ARG || 24), DT = 1000 / FPS;
const MAPLIBRE_LOCAL = process.env.MAPLIBRE_LOCAL; // solo para pruebas sin acceso a unpkg

(async () => {
  fs.mkdirSync(SALIDA, { recursive: true });
  const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'] });
  const pag = await nav.newPage({ viewport: { width: +ANCHO, height: +ALTO }, deviceScaleFactor: 1, locale: 'es-UY', timezoneId: 'America/Montevideo' });
  pag.on('pageerror', e => console.log('[error de página]', e.message));
  if (process.env.SIN_TESELAS) {   // prueba local: estilo vacío
    await pag.route(/tiles\.openfreemap\.org\/styles/, r => r.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'f', type: 'background', paint: { 'background-color': '#0b1220' } }] } }));
  }
  if (MAPLIBRE_LOCAL) {
    await pag.route(/unpkg\.com\/maplibre-gl@[^/]+\/dist\/maplibre-gl\.(js|css)$/, r =>
      r.fulfill({ path: path.join(MAPLIBRE_LOCAL, path.basename(new URL(r.request().url()).pathname)) }));
  }
  // el reloj queda quieto desde antes de cargar: solo avanza cuando el guion lo pide
  await pag.clock.install({ time: new Date('2026-12-16T12:00:00Z') });
  await pag.clock.pauseAt(new Date('2026-12-16T12:00:01Z'));
  await pag.goto(URL, { waitUntil: 'domcontentloaded' });

  // cargar: avanzar el reloj de a poco hasta que la página esté lista
  for (let i = 0; i < 600; i++) {
    if (await pag.evaluate(() => document.body.classList.contains('listo'))) break;
    await pag.clock.runFor(50); await pag.waitForTimeout(50);
  }
  console.log('cargado');
  await pag.evaluate(() => { window.__vistas = new WeakSet(); });

  let n = 0;
  const tiempos = { reloj: 0, css: 0, teselas: 0, dibujo: 0, foto: 0 };
  let t0 = Date.now();
  const marcaT = k => { const t = Date.now(); tiempos[k] += t - t0; t0 = t; };
  const cuadro = async () => {
    t0 = Date.now();
    await pag.clock.runFor(DT);
    marcaT('reloj');
    // las animaciones CSS avanzan al mismo ritmo que el reloj
    await pag.evaluate(dt => document.getAnimations().forEach(a => {
      if (!window.__vistas.has(a)) { window.__vistas.add(a); a.pause(); }
      else a.currentTime = (a.currentTime || 0) + dt;
    }), DT);
    marcaT('css');
    // esperar las teselas: el reloj falso también frena los temporizadores internos del mapa,
    // así que se avanza de a 1 ms mientras se espera
    for (let i = 0; i < 150; i++) {
      if (await pag.evaluate(() => !window.mapaMVD || window.mapaMVD.areTilesLoaded())) break;
      await pag.clock.runFor(1); await pag.waitForTimeout(20);
    }
    marcaT('teselas');
    marcaT('dibujo');
    await pag.screenshot({ path: path.join(SALIDA, `c${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
    marcaT('foto');
    if (n % 40 === 0) console.log(`cuadro ${n}`, JSON.stringify(Object.fromEntries(Object.entries(tiempos).map(([k, v]) => [k, Math.round(v / n)]))));
  };
  let actual = null, termino = false;
  const grabar = async seg => {
    if (ESCENA && actual !== ESCENA) {                 // escena que no se graba: solo avanza el reloj
      for (let t = 0; t < seg * 1000; t += 100) {
        await pag.clock.runFor(100);
        await pag.evaluate(dt => document.getAnimations().forEach(a => {
          if (!window.__vistas.has(a)) { window.__vistas.add(a); a.pause(); } else a.currentTime = (a.currentTime || 0) + dt;
        }), 100);
      }
      return;
    }
    const k = Math.round(seg * FPS); for (let i = 0; i < k; i++) await cuadro();
  };
  const marca = nombre => {
    if (ESCENA && actual === ESCENA) termino = true;
    actual = nombre;
    if (!ESCENA) fs.appendFileSync(path.join(SALIDA, 'escenas.txt'), `${nombre} ${n}\n`);
  };

  marca('vuelo');                                   // A: vuelo de entrada y giro
  await grabar(9);

  marca('playas');                                  // B: indicador de playas y ventana de una playa
  if (!termino) {
    await pag.evaluate(() => document.querySelector('.kpi[data-capa="playas"]').click());
    await grabar(2.6);
    const pt = await pag.evaluate(() => {
      const m = window.mapaMVD, f = m.queryRenderedFeatures({ layers: ['playas-pt'] });
      const elegida = f.find(x => /Pocitos/i.test(x.properties.nombre)) || f[Math.floor(f.length / 2)];
      return elegida ? m.project(elegida.geometry.coordinates) : null;
    });
    if (pt) await pag.mouse.click(pt.x, pt.y);
    await grabar(2.4);
  }

  marca('fecha');                                   // C: elegir un día de mucha lluvia en el calendario
  if (!termino) {
    const dia = await pag.evaluate(async () => {
      document.querySelector('.maplibregl-popup-close-button')?.click();
      document.querySelector('#btn-centro').click();
      const h = await fetch('data/historico/lluvia.json').then(r => r.json()).catch(() => null);
      if (!h) return null;
      let mejor = null, max = 0;
      for (const [d, v] of Object.entries(h.dias)) {
        const con = v.filter(x => x[1] > 0).length, tot = v.reduce((a, x) => a + x[1], 0);
        if (con >= 8 && tot > max && d >= '2025-06-01') { max = tot; mejor = d; }
      }
      return mejor;
    });
    await grabar(1.6);
    if (dia) {
      console.log('día de lluvia elegido:', dia);
      await pag.evaluate(d => { const i = document.querySelector('#f-input'); i.value = d; i.dispatchEvent(new Event('change')); }, dia);
      for (let i = 0; i < 100; i++) {                // esperar los archivos del histórico
        if (await pag.evaluate(() => !document.querySelector('#fecha').classList.contains('cargando'))) break;
        await pag.clock.runFor(1); await pag.waitForTimeout(50);
      }
      await pag.evaluate(() => document.querySelector('.kpi[data-capa="lluvia"]').click());
    }
    await grabar(4.4);
  }

  marca('contenedores');                            // D: de cerca, cada contenedor con sus días sin levantar
  if (!termino) {
    const centro = await pag.evaluate(async () => {
      document.querySelector('#f-hoy')?.click();
      const m = window.mapaMVD;
      // sin edificios 3D: con ellos la grabación es demasiado pesada para la máquina de GitHub
      m.getStyle().layers.filter(l => l.type === 'fill-extrusion' && l.id !== 'lluvia-col')
        .forEach(l => m.setLayoutProperty(l.id, 'visibility', 'none'));
      // la zona con más contenedores demorados (celdas de ~1 km)
      const f = (await fetch('data/contenedores.geojson').then(r => r.json()).catch(() => ({ features: [] }))).features;
      const celdas = {};
      for (const x of f) {
        if (x.properties.dias < 4) continue;
        const [lon, lat] = x.geometry.coordinates, k = `${Math.round(lon * 100)}|${Math.round(lat * 100)}`;
        (celdas[k] ??= []).push([lon, lat]);
      }
      const mejor = Object.values(celdas).sort((a, b) => b.length - a.length)[0];
      const c = mejor ? [mejor.reduce((s, p) => s + p[0], 0) / mejor.length, mejor.reduce((s, p) => s + p[1], 0) / mejor.length] : [-56.165, -34.875];
      document.querySelectorAll('.capa').forEach(el => el.classList.toggle('abierta', el.id === 'capa-contenedores'));
      m.flyTo({ center: c, zoom: 16, pitch: 50, bearing: -10, duration: 4500, essential: true });
      return c;
    });
    console.log('zona de contenedores:', centro);
    await grabar(4.8);
    // ventana de un contenedor muy demorado cerca del centro
    const pt = await pag.evaluate(() => {
      const m = window.mapaMVD, w = m.getCanvas().clientWidth, h = m.getCanvas().clientHeight;
      const f = m.queryRenderedFeatures([[w * 0.12, h * 0.55], [w * 0.55, h * 0.85]], { layers: ['cont-pts'] });
      const x = f.sort((a, b) => b.properties.dias - a.properties.dias)[0];
      return x ? m.project(x.geometry.coordinates) : null;
    });
    if (pt) await pag.mouse.click(pt.x, pt.y);
    await grabar(2.4);
    await pag.evaluate(() => {
      document.querySelector('.maplibregl-popup-close-button')?.click();
      window.mapaMVD.easeTo({ bearing: 25, duration: 3500, easing: t => t, essential: true });
    });
    await grabar(3.5);
  }
  marca('fin');
  console.log('cuadros:', n);
  await nav.close();
})();
