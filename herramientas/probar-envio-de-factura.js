/* Enviar la factura al cliente de UN toque.
 *
 * DE DONDE VIENE: el boton decia "Enviar por WhatsApp", pero en el celular
 * abria el menu de compartir del sistema. Ahi Jesus tenia que elegir
 * WhatsApp y despues BUSCAR el contacto, pedido por pedido. En la
 * computadora ya abria el chat correcto; en el telefono, que es donde
 * trabaja, no.
 *
 * POR QUE NO ERA UN DESCUIDO: el Web Share API no deja decir a que chat va
 * el archivo, y wa.me no acepta adjuntos. Con la factura como imagen
 * adjunta NO HAY forma de saltarse el selector de contacto. Por eso lo que
 * cambia es QUE se manda: la imagen se sube y viaja como enlace, dentro de
 * un mensaje ya escrito en el chat de ESE cliente.
 *
 * LO QUE VIGILA, y por que cada cosa:
 *   · que el enlace lleve el telefono DEL CLIENTE (el bug de no buscar
 *     contacto es exactamente esto)
 *   · que el mensaje traiga numero de factura, lineas, total y la
 *     referencia de SINPE — la factura promete esa referencia en el pie,
 *     y dos textos que no coinciden se pelean en el peor momento
 *   · que la factura quede GUARDADA antes de abrir WhatsApp. Es el fallo
 *     que ya mordio tres veces aca: lanzar la escritura y saltar a wa.me
 *     congela la pagina y la deja a medias (ver probar-datos-en-perfil.js)
 *   · que si Cloudinary falla, el envio NO se caiga: el desglose en texto
 *     ya alcanza para pagar
 *   · que sin telefono no se invente un chat (wa.me/506 a secas)
 *
 * Necesita el emulador y el servidor local. Corré `npm run seed` antes.
 *
 *   node herramientas/probar-envio-de-factura.js
 */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const pausa = ms => new Promise(r => setTimeout(r, ms));
const D = 'http://localhost:8080/v1/projects/chus-fish/databases/(default)/documents';
const api = (r, o) => fetch(D + r, Object.assign(
  { headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15000) }, o || {}))
  .catch(e => { throw new Error('el emulador no contesto (' + e.name + '). Ver LEEME.md'); });

const TEL = '87654321';

(async () => {
  const b = await chromium.launch();
  let mal = 0; const errs = [];
  const chk = (d, ok, x) => { if (!ok) mal++; console.log('    ' + (ok ? 'OK  ' : 'MAL ') + d + (x ? '   ' + x : '')); };

  /* ═══ 1. LA DEFENSA ESTA EN EL CODIGO ═══ */
  console.log('  == 1. EL BOTON Y EL ORDEN DE LAS ESCRITURAS ==');
  const src = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
  chk('el boton llama a enviarFacturaAlCliente',
      /id="inv-share-btn"[^>]*onclick="enviarFacturaAlCliente\(\)"/.test(src));
  chk('y dice a donde va', /Enviar al cliente/.test(src));
  const fn = src.slice(src.indexOf('async function enviarFacturaAlCliente'));
  const cuerpo = fn.slice(0, fn.indexOf('\n}'));
  const iGuardar = cuerpo.indexOf('await saveInvoiceData()');
  const iSubir   = cuerpo.indexOf('await subirFacturaACloudinary');
  const iAnotar  = cuerpo.indexOf("'invoice.imageUrl'");
  const iAbrir   = cuerpo.indexOf('window.open');
  chk('guarda ANTES de abrir WhatsApp', iGuardar > -1 && iGuardar < iAbrir);
  chk('sube ANTES de abrir WhatsApp',   iSubir   > -1 && iSubir   < iAbrir);
  chk('y anota la URL ANTES de abrir',  iAnotar  > -1 && iAnotar  < iAbrir);
  /* El bloque muerto que armaba otro mensaje de factura y no lo usaba
     nadie: si vuelve, vuelven dos verdades distintas. */
  ['waInvoiceLink', 'waConfirmLink', 'waDirectLink'].forEach(v =>
    chk('no vuelve el codigo muerto: ' + v, !new RegExp('\\b' + v + '\\b').test(src)));

  /* ═══ el pedido de prueba ═══ */
  const cat = await (await api('/chusfish/catalog')).json();
  const lista = (((cat.fields || {}).products || {}).arrayValue || {}).values || [];
  const prods = lista.map(v => { const f = v.mapValue.fields || {};
    return { id: +((f.id || {}).integerValue || 0), name: (f.name || {}).stringValue || '',
             price: +((f.price || {}).integerValue || 0) };
  }).filter(x => x.price > 0);
  const A = prods[0], B = prods[1];

  await api('/orders', { method: 'POST', body: JSON.stringify({ fields: {
    uid: { nullValue: null },
    customer: { mapValue: { fields: {
      name: { stringValue: 'Marta Envio' }, phone: { stringValue: TEL },
      address: { stringValue: 'Casa esquinera' }, zone: { stringValue: 'San Jose Centro' },
      payment: { stringValue: 'SINPE Móvil' } } } },
    items: { arrayValue: { values: [
      { mapValue: { fields: { id: { integerValue: String(A.id) }, name: { stringValue: A.name },
        qty: { integerValue: '2' }, unit: { stringValue: '/kg' }, price: { integerValue: String(A.price) } } } },
      { mapValue: { fields: { id: { integerValue: String(B.id) }, name: { stringValue: B.name },
        qty: { integerValue: '1' }, unit: { stringValue: '/kg' }, price: { integerValue: String(B.price) } } } }
    ] } },
    deliveryFee: { integerValue: '2000' },
    status: { stringValue: 'confirmado' },
    createdAt: { timestampValue: new Date().toISOString() }
  } }) });

  /* En el telefono, que es donde Jesus trabaja y donde estaba el problema. */
  const ctx = await b.newContext(Object.assign({}, devices['iPhone 12']));
  const pa = await ctx.newPage();
  pa.on('pageerror', e => errs.push('JS ROTO: ' + e.message.slice(0, 110)));
  pa.on('console', m => { const t = m.text();
    if (m.type() === 'error' && !/client is offline|status of 400/.test(t)) errs.push(t.slice(0, 110)); });
  pa.on('dialog', d => d.accept());

  await pa.goto('http://localhost:5000/admin.html', { waitUntil: 'load', timeout: 60000 });
  await pausa(3500);
  await pa.fill('#login-user', 'chussfish2022@gmail.com');
  await pa.fill('#login-pass', 'admin123');
  await pa.click('#login-btn');
  await pa.waitForFunction(() => firebase.auth().currentUser, { timeout: 30000 });
  await pausa(4000);

  /* Cloudinary no se toca de verdad: se responde una direccion de mentira.
     Y window.open se queda con la URL en vez de abrir nada. */
  const espiar = () => pa.evaluate(() => {
    window.__abierto = null;
    window.open = (u) => { window.__abierto = u; return { focus() {} }; };
    const real = window.fetch;
    window.__subio = 0;
    window.fetch = function (u, o) {
      if (String(u).indexOf('api.cloudinary.com') > -1) {
        window.__subio++;
        if (window.__cloudinaryFalla) return Promise.resolve({ ok: false, status: 500 });
        return Promise.resolve({ ok: true, json: () => Promise.resolve({
          secure_url: 'https://res.cloudinary.com/dll3mpcmx/image/upload/v1/fake.png' }) });
      }
      return real.apply(this, arguments);
    };
  });

  /* ═══ 2. UN TOQUE: EL CHAT DE ESE CLIENTE ═══ */
  console.log('\n  == 2. UN TOQUE Y SE ABRE EL CHAT DE ESE CLIENTE ==');
  await pa.evaluate(() => showView('pedidos'));
  await pausa(3500);
  await espiar();
  const r = await pa.evaluate(async () => {
    const o = orders.filter(x => (x.customer || {}).name === 'Marta Envio')[0];
    if (!o) return { err: 'no llego el pedido' };
    openInvoice(o.id);
    await new Promise(k => setTimeout(k, 3000));
    document.getElementById('inv-share-btn').click();
    for (let i = 0; i < 60 && !window.__abierto; i++) await new Promise(k => setTimeout(k, 400));
    return { id: o.id, url: window.__abierto, subio: window.__subio,
             numero: invoiceState ? invoiceState.number : null };
  });
  chk('la factura abre y el boton responde', !r.err && !!r.url,
      r.err || (r.url ? '' : 'no se abrio ningun chat'));

  if (r.url) {
    const tel = r.url.split('?')[0];
    const txt = decodeURIComponent((r.url.split('?text=')[1] || ''));
    console.log('    ── el chat ──  ' + tel);
    txt.split('\n').forEach(l => console.log('       ' + l));
    chk('VA AL CHAT DEL CLIENTE, no a buscar contacto',
        tel === 'https://wa.me/506' + TEL, tel);
    chk('subio la imagen una sola vez', r.subio === 1, 'subio ' + r.subio + ' veces');
    chk('el mensaje trae el enlace de la factura', /res\.cloudinary\.com/.test(txt));
    chk('y el numero de factura', r.numero && txt.indexOf(r.numero) > -1, String(r.numero));
    chk('sin repetir la palabra "factura"', !/Factura \*Factura/i.test(txt));
    chk('y el detalle de lo que se cobra', (txt.match(/\u2500\u2500/g) || []).length >= 2);
    chk('y el total a pagar', /Total a pagar/.test(txt));
    chk('y el envio por separado', /Env\u00edo/.test(txt));
    chk('y la referencia de SINPE que promete la factura',
        /referencia/.test(txt) && /SINPE/.test(txt));

    /* Lo que ya mordio tres veces: la escritura tiene que estar HECHA. */
    const g = await (await api('/orders/' + r.id)).json();
    const inv = ((g.fields || {}).invoice || {}).mapValue;
    const campo = k => { const v = ((inv || {}).fields || {})[k] || {};
      return v.stringValue !== undefined ? v.stringValue
           : v.integerValue !== undefined ? Number(v.integerValue) : null; };
    chk('la factura YA quedo guardada en la base', !!inv, inv ? '' : 'no hay invoice en el pedido');
    chk('con su total', Number(campo('total')) > 0, String(campo('total')));
    chk('y con la direccion de la imagen anotada',
        /res\.cloudinary\.com/.test(String(campo('imageUrl'))), String(campo('imageUrl')));
    chk('el numero de la base es el del mensaje', campo('number') === r.numero,
        campo('number') + ' vs ' + r.numero);
  }

  /* ═══ 3. SI LA IMAGEN NO SUBE, EL ENVIO NO SE CAE ═══ */
  console.log('\n  == 3. SI CLOUDINARY FALLA, IGUAL SE ENVIA ==');
  await espiar();
  const r2 = await pa.evaluate(async () => {
    window.__cloudinaryFalla = true;
    const o = orders.filter(x => (x.customer || {}).name === 'Marta Envio')[0];
    openInvoice(o.id);
    await new Promise(k => setTimeout(k, 3000));
    document.getElementById('inv-share-btn').click();
    for (let i = 0; i < 60 && !window.__abierto; i++) await new Promise(k => setTimeout(k, 400));
    return { url: window.__abierto };
  });
  const txt2 = decodeURIComponent(((r2.url || '').split('?text=')[1] || ''));
  chk('el chat se abre igual', !!r2.url && r2.url.indexOf('wa.me/506' + TEL) > -1, String(r2.url).slice(0, 60));
  chk('con el detalle en texto', /Total a pagar/.test(txt2));
  chk('y sin un enlace roto', !/cloudinary/.test(txt2));

  /* ═══ 4. SIN TELEFONO NO SE INVENTA UN CHAT ═══ */
  console.log('\n  == 4. UN PEDIDO SIN TELEFONO NO ABRE UN CHAT FALSO ==');
  const sinTel = await pa.evaluate(() => {
    const o = orders.filter(x => (x.customer || {}).name === 'Marta Envio')[0];
    openInvoice(o.id);
    invoiceState.client.phone = '';
    const digitos = String(invoiceState.client.phone || '').replace(/\D/g, '');
    return { digitos: digitos, armaria: 'https://wa.me/' + waPhone('') };
  });
  chk('waPhone solo da "506", por eso se mira el telefono y no el resultado',
      sinTel.armaria === 'https://wa.me/506' && sinTel.digitos === '');
  chk('y el codigo corta antes de abrir nada',
      /if \(!digitos\)[\s\S]{0,260}shareInvoicePNG\(\)/.test(cuerpo));
  await pa.evaluate(() => closeInvoice());

  /* ═══ 5. EL BOTON SE ALCANZA SIN SCROLLEAR ═══
     Medido, no mirado: en el telefono el pie caia DEBAJO de la factura
     entera, a dos pantallas de scroll. Jesus factura desde el telefono. */
  console.log('\n  == 5. EL BOTON ESTA A MANO, SIN SCROLLEAR ==');
  const alcance = await pa.evaluate(async () => {
    const o = orders.filter(x => (x.customer || {}).name === 'Marta Envio')[0];
    openInvoice(o.id);
    await new Promise(k => setTimeout(k, 2500));
    const pie = document.querySelector('#invoice-modal .modal-footer');
    const b = document.getElementById('inv-share-btn').getBoundingClientRect();
    const r = pie.getBoundingClientRect();
    return { pegado: getComputedStyle(pie).position,
             visible: b.top >= 0 && b.bottom <= innerHeight + 1,
             alto_barra: Math.round(r.height), pantalla: innerHeight,
             alto_boton: Math.round(b.height),
             desborda: pie.scrollWidth > pie.clientWidth + 1 };
  });
  chk('el pie va pegado abajo', alcance.pegado === 'sticky', alcance.pegado);
  chk('SE VE SIN SCROLLEAR', alcance.visible === true);
  chk('y no se come la pantalla', alcance.alto_barra < alcance.pantalla * 0.25,
      alcance.alto_barra + 'px de ' + alcance.pantalla);
  chk('los botones no se salen a lo ancho', !alcance.desborda);
  chk('el de enviar se puede tocar con el pulgar', alcance.alto_boton >= 40,
      alcance.alto_boton + 'px');
  await pa.evaluate(() => closeInvoice());

  await ctx.close();
  if (errs.length) { console.log('\n  errores de consola:'); errs.slice(0, 6).forEach(e => console.log('    ! ' + e)); }
  console.log('\n  ' + (mal ? '>>> ' + mal + ' FALLARON'
                            : '>>> la factura sale de un toque al chat del cliente'));
  await b.close();
  process.exit(mal ? 1 : 0);
})();
