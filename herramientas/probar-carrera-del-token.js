/* La carrera que dejó a clientes sin poder registrarse.
 *
 * QUÉ PASÓ (oct-2026, producción): al crear la cuenta salía
 * "permission-denied" y el registro se caía. Aparecía y desaparecía sin que
 * nadie cambiara nada, y se "arregló solo".
 *
 * Se descartó lo obvio, una por una:
 *   · las reglas publicadas eran IDÉNTICAS al repo (comparadas byte a byte)
 *   · el auth.js publicado era IDÉNTICO al repo
 *   · las reglas estaban vivas (lectura pública OK, users denegado)
 *   · el mismo registro funcionaba en el emulador
 *
 * LA CAUSA: entre que `createUserWithEmailAndPassword()` resuelve y que el
 * cliente de FIRESTORE se entera de la sesión nueva pasa un instante. Si la
 * escritura sale en ese hueco, Firestore la ve SIN sesión — `request.auth`
 * es null, `isOwner(uid)` da false — y deniega. Por eso no se reproduce en
 * el emulador: ahí todo es local e instantáneo.
 *
 * CÓMO SE PRUEBA, y por qué así:
 * El primer intento fue interceptar la petición y devolver un 403. NO SIRVE:
 * el SDK de Firestore trata eso como fallo de transporte y lo reintenta solo,
 * así que el registro pasaba sin que mi código hiciera nada — y el error
 * llegaba como `unavailable`, no `permission-denied`. Una prueba que pasa sin
 * ejercitar lo que dice vigilar no vale nada.
 *
 * Lo que sí es fiel: **denegar desde las propias reglas**. Se publican unas
 * reglas que prohíben crear el perfil, se arranca el registro, y a los 900 ms
 * se restauran las de verdad. El emulador las recarga en caliente. Eso es
 * exactamente lo que vive el cliente: deniegan, y un instante después ya no.
 *
 * Necesita el emulador y el servidor local. Corré `npm run seed` antes.
 *
 *   node herramientas/probar-carrera-del-token.js
 */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const pausa = ms => new Promise(r => setTimeout(r, ms));

const RULES = path.join(__dirname, '..', 'firestore.rules');

(async () => {
  const b = await chromium.launch();
  let mal = 0;
  const chk = (d, ok, x) => { if (!ok) mal++; console.log('    ' + (ok ? 'OK  ' : 'MAL ') + d + (x ? '   ' + x : '')); };

  const buenas = fs.readFileSync(RULES, 'utf8');
  /* Las malas: lo mismo, pero el alta del perfil prohibida. Es lo que ve el
     cliente cuando su peticion llega sin sesion. */
  const malas = buenas.replace(
    'allow create: if isOwner(uid) && cleanNewUser();',
    'allow create: if false;   // PRUEBA: se restaura sola');
  if (malas === buenas) {
    console.log('  ANCLA MALA: no encontre la regla de crear usuario');
    process.exit(1);
  }
  const restaurar = () => { try { fs.writeFileSync(RULES, buenas); } catch (e) {} };
  process.on('exit', restaurar);
  process.on('SIGINT', () => { restaurar(); process.exit(1); });

  /* ═══ 1. LA DEFENSA ESTÁ EN EL CÓDIGO ═══ */
  console.log('  == 1. LA DEFENSA ESTA EN EL CODIGO ==');
  const src = fs.readFileSync(path.join(__dirname, '..', 'auth.js'), 'utf8');
  chk('existe el reintento', /function conReintentoDeSesion/.test(src));
  chk('el alta del perfil lo usa', /crear el perfil/.test(src));
  chk('la lectura previa tambien', /leer el perfil/.test(src));
  chk('se pide el token ANTES de escribir', /await user\.getIdToken\(\)/.test(src));
  chk('solo reintenta permission-denied', /esLaCarrera/.test(src));
  chk('y fuerza refresco del token', /getIdToken\(true\)/.test(src));
  /* Sin el bump nadie recibe el arreglo: ya pasó en este proyecto. */
  const paginas = ['index.html', 'catalogo.html', 'mi-cuenta.html', 'premios.html', 'pedido.html'];
  const versiones = paginas.map(f => {
    const m = fs.readFileSync(path.join(__dirname, '..', f), 'utf8').match(/auth\.js\?v=(\d+)/);
    return m ? Number(m[1]) : null;
  });
  chk('las 5 paginas piden la MISMA version de auth.js',
      new Set(versiones).size === 1 && versiones[0] !== null, 'v' + versiones.join(' · v'));

  /* ═══ 2. SE PROVOCA LA CARRERA DE VERDAD ═══ */
  console.log('\n  == 2. LAS REGLAS DENIEGAN, Y UN INSTANTE DESPUES YA NO ==');
  const ctx = await b.newContext({ ...devices['iPhone 12'] });
  const p = await ctx.newPage();
  const avisos = [];
  p.on('console', m => { const t = m.text();
    if (/reintento/i.test(t)) avisos.push(t.slice(0, 80)); });

  await p.goto('http://localhost:5000/mi-cuenta.html', { waitUntil: 'load', timeout: 60000 });
  await pausa(6000);

  fs.writeFileSync(RULES, malas);          // deniegan
  await pausa(1500);                        // que el emulador las recargue

  const correo = 'carrera' + Date.now() + '@test.com';
  const tarea = p.evaluate(async c => {
    await firebase.auth().signOut().catch(() => {});
    await new Promise(k => setTimeout(k, 400));
    try {
      const u = await CF.signUpEmail(c, 'clave1234', 'Carrera Token', '88887777',
                                     'San Jose Centro', 'Barrio Prueba');
      return { ok: true, uid: (u && u.uid) || null };
    } catch (e) { return { err: e.code || String(e.message).slice(0, 90) }; }
  }, correo);

  await pausa(900);
  fs.writeFileSync(RULES, buenas);         // y ya no deniegan
  const r = await tarea;

  console.log('    resultado: ' + JSON.stringify(r));
  console.log('    reintentos vistos: ' + (avisos.length ? avisos.join(' | ') : 'ninguno'));
  chk('SE REGISTRA IGUAL pese a la denegacion inicial', r.ok === true, r.err || '');
  chk('y fue el reintento quien lo salvo', avisos.length > 0,
      'sin reintento esto no deberia haber pasado');

  if (r.ok) {
    await pausa(2500);
    const D = 'http://localhost:8080/v1/projects/chus-fish/databases/(default)/documents';
    const j = await (await fetch(D + '/users/' + r.uid,
      { headers: { Authorization: 'Bearer owner' },
        signal: AbortSignal.timeout(15000) })).json();
    const f = j.fields || {};
    const v = k => { const x = f[k]; if (!x) return null;
      return x.stringValue !== undefined ? x.stringValue
           : x.integerValue !== undefined ? Number(x.integerValue) : '?'; };
    console.log('    el perfil quedo: ' + v('name') + ' · ' + v('tier') + ' · ' +
                v('points') + ' pts · ' + v('zone'));
    chk('el perfil queda COMPLETO, no a medias',
        v('name') === 'Carrera Token' && v('tier') === 'bronce' &&
        v('role') === 'customer' && v('points') === 0,
        JSON.stringify({ n: v('name'), t: v('tier'), r: v('role') }));
  }
  await ctx.close();

  /* ═══ 3. UN DENEGADO DE VERDAD SIGUE FALLANDO ═══
     El reintento no puede ser una alfombra: si las reglas deniegan de
     verdad, tiene que verse. */
  console.log('\n  == 3. SI DENIEGAN SIEMPRE, EL ERROR SALE ==');
  fs.writeFileSync(RULES, malas);
  await pausa(1500);
  const ctx2 = await b.newContext({ ...devices['iPhone 12'] });
  const p2 = await ctx2.newPage();
  await p2.goto('http://localhost:5000/mi-cuenta.html', { waitUntil: 'load', timeout: 60000 });
  await pausa(6000);
  const t0 = Date.now();
  const r2 = await p2.evaluate(async c => {
    await firebase.auth().signOut().catch(() => {});
    await new Promise(k => setTimeout(k, 400));
    try {
      await CF.signUpEmail(c, 'clave1234', 'Siempre Falla', '', '', '');
      return { ok: true };
    } catch (e) { return { err: e.code || 'sin codigo' }; }
  }, 'siemprefalla' + Date.now() + '@test.com');
  const segundos = Math.round((Date.now() - t0) / 1000);
  fs.writeFileSync(RULES, buenas);
  console.log('    resultado: ' + JSON.stringify(r2) + '  (' + segundos + 's)');
  chk('no da por bueno un fallo real', r2.ok !== true, 'lo dio por bueno');
  chk('y da la cara con permission-denied', r2.err === 'permission-denied', String(r2.err));
  chk('sin quedarse colgado eternamente', segundos < 25, segundos + 's');
  await ctx2.close();

  restaurar();
  console.log('\n  ' + (mal ? '>>> ' + mal + ' FALLARON'
                            : '>>> la carrera del token ya no tumba el registro'));
  await b.close();
  process.exit(mal ? 1 : 0);
})();
