// Graba el mapa cuadro a cuadro (reloj controlado) para hacer los GIF y el video.
// Uso: node herramientas/grabar.js <url> <carpeta_salida> <ancho> <alto> [fps]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [, , URL, SALIDA, ANCHO, ALTO, FPS_ARG] = process.argv;
const FPS = +(FPS_ARG || 24), DT = 1000 / FPS;
const MAPLIBRE_LOCAL = process.env.MAPLIBRE_LOCAL; // solo para pruebas sin acceso a unpkg

(async () => {
  fs.mkdirSync(SALIDA, { recursive: true });
  const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pag = await nav.newPage({ viewport: { width: +ANCHO, height: +ALTO }, deviceScaleFactor: 1 });
  pag.on('pageerror', e => console.log('[error de página]', e.message));
  if (MAPLIBRE_LOCAL) {
    await pag.route(/unpkg\.com\/maplibre-gl@[^/]+\/dist\/maplibre-gl\.(js|css)$/, r =>
      r.fulfill({ path: path.join(MAPLIBRE_LOCAL, path.basename(new URL(r.request().url()).pathname)) }));
  }
  await pag.clock.install({ time: new Date('2026-12-16T12:00:00Z') });
  await pag.goto(URL, { waitUntil: 'domcontentloaded' });
  await pag.clock.pauseAt(new Date('2026-12-16T12:00:01Z'));

  // cargar: avanzar el reloj de a poco hasta que la página esté lista
  for (let i = 0; i < 600; i++) {
    if (await pag.evaluate(() => document.body.classList.contains('listo'))) break;
    await pag.clock.runFor(50); await pag.waitForTimeout(50);
  }
  await pag.evaluate(() => { window.__vistas = new WeakSet(); });

  let n = 0;
  const cuadro = async () => {
    await pag.clock.runFor(DT);
    // las animaciones CSS avanzan al mismo ritmo que el reloj
    await pag.evaluate(dt => document.getAnimations().forEach(a => {
      if (!window.__vistas.has(a)) { window.__vistas.add(a); a.pause(); }
      else a.currentTime = (a.currentTime || 0) + dt;
    }), DT);
    await pag.waitForFunction(() => window.mapaMVD && window.mapaMVD.areTilesLoaded(), null, { timeout: 6000 }).catch(() => {});
    await pag.evaluate(() => window.mapaMVD && window.mapaMVD.redraw());
    await pag.screenshot({ path: path.join(SALIDA, `c${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
  };
  const grabar = async seg => { const k = Math.round(seg * FPS); for (let i = 0; i < k; i++) await cuadro(); };
  const marca = nombre => fs.appendFileSync(path.join(SALIDA, 'escenas.txt'), `${nombre} ${n}\n`);

  marca('vuelo');                                   // A: vuelo de entrada y giro
  await grabar(10);

  marca('playas');                                  // B: indicador de playas y ventana de una playa
  await pag.evaluate(() => document.querySelector('.kpi[data-capa="playas"]').click());
  await grabar(2.8);
  const pt = await pag.evaluate(() => {
    const m = window.mapaMVD, f = m.queryRenderedFeatures({ layers: ['playas-pt'] });
    const elegida = f.find(x => /Pocitos/i.test(x.properties.nombre)) || f[Math.floor(f.length / 2)];
    return elegida ? m.project(elegida.geometry.coordinates) : null;
  });
  if (pt) await pag.mouse.click(pt.x, pt.y);
  await grabar(2.6);

  marca('ciudad');                                  // C: vuelo a la ciudad con edificios en 3D
  await pag.evaluate(() => {
    document.querySelector('.maplibregl-popup-close-button')?.click();
    window.mapaMVD.flyTo({ center: [-56.1925, -34.9055], zoom: 15.2, pitch: 68, bearing: 35, duration: 4000, essential: true });
  });
  await grabar(4.3);
  await pag.evaluate(() => window.mapaMVD.easeTo({ bearing: 75, duration: 3500, easing: t => t, essential: true }));
  await grabar(3.5);

  marca('regreso');                                 // D: vuelve a la vista general
  await pag.evaluate(() => document.querySelector('#btn-centro').click());
  await grabar(3);
  marca('fin');
  console.log('cuadros:', n);
  await nav.close();
})();
