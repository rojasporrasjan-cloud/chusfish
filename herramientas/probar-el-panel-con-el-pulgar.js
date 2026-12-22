/* El panel entero, tocado con el pulgar.
 *
 * DE DONDE VIENE: al arreglar el boton de enviar la factura salio que el
 * problema no era de ese boton. El panel esta hecho con el mouse en la
 * cabeza, y Jesus lo usa de pie, con el telefono en una mano. Medido a
 * 375x812 antes de arreglarlo:
 *
 *   · "Guardar Producto" caia en el pixel 1074 de una pantalla de 812:
 *     el cuadro del modal scrollea por dentro, asi que en un formulario
 *     largo el boton de guardar se va al fondo del scroll.
 *   · Editar y Eliminar de Productos median 30px de alto; las flechas y
 *     la X de Categorias, 25px; los de cada pedido, 28px; las flechas de
 *     "Productos destacados", 17px. Apple pide 44 y Android 48dp. Con 28
 *     el dedo tapa el boton de al lado — y a veces el de al lado borra.
 *   · El pie del modal de producto mostraba "Ctrl+S guardar - Esc cerrar"
 *     en un telefono, y se comia una linea entera del pie.
 *   · Configuracion median 5239px: 6.5 pantallas para llegar al ultimo
 *     panel. Jesus entra casi siempre a uno solo.
 *
 * LO QUE VIGILA: que nada de eso vuelva. Son medidas, no opiniones: si
 * alguien agrega un boton de 28px o un formulario que entierra el
 * guardar, esta prueba lo dice antes que Jesus.
 *
 * Y vigila lo de atras tambien: en pantalla grande NO cambia nada. Los
 * ocho paneles abiertos, el atajo de teclado a la vista y los botones
 * con su tamaño de siempre.
 *
 * Necesita el emulador y el servidor local. Corré `npm run seed` antes.
 *
 *   node herramientas/probar-el-panel-con-el-pulgar.js
 */
const { chromium, devices } = require('playwright');
const pausa = ms => new Promise(r => setTimeout(r, ms));

/* Lo unico que se deja chico a proposito: los seis cuadritos de color del
   banner. No borran nada, se ven todos juntos y agrandarlos los parte en
   dos filas. */
const PERDONADOS = ['banner-swatch'];
const MINIMO = 40;

const VISTAS = ['pedidos', 'productos', 'categorias', 'clientes',
                'canjes', 'premios', 'cupones', 'configuracion'];

const MODALES = [
  ['product-modal',      'Guardar Producto'],
  ['nuevo-pedido-modal', 'Crear pedido'],
  ['edit-order-modal',   'Guardar Cambios'],
  ['invoice-modal',      'Enviar al cliente']
];

async function entrar(ctx) {
  const pa = await ctx.newPage();
  await pa.goto('http://localhost:5000/admin.html', { waitUntil: 'load', timeout: 60000 });
  await pausa(3500);
  await pa.fill('#login-user', 'chussfish2022@gmail.com');
  await pa.fill('#login-pass', 'admin123');
  await pa.click('#login-btn');
  await pa.waitForFunction(() => firebase.auth().currentUser, { timeout: 30000 });
  await pausa(4000);
  return pa;
}

(async () => {
  const b = await chromium.launch();
  let mal = 0; const errs = [];
  const chk = (d, ok, x) => { if (!ok) mal++; console.log('    ' + (ok ? 'OK  ' : 'MAL ') + d + (x ? '   ' + x : '')); };

  /* ═══════════ EN EL TELEFONO ═══════════ */
  const ctx = await b.newContext(Object.assign({}, devices['iPhone 12']));
  const pa = await entrar(ctx);
  pa.on('pageerror', e => errs.push('JS ROTO: ' + e.message.slice(0, 110)));

  console.log('  == 1. TODO BOTON SE PUEDE TOCAR CON EL PULGAR ==');
  for (const v of VISTAS) {
    const chicos = await pa.evaluate(async (datos) => {
      const [vista, minimo, perdonados] = datos;
      document.querySelector('.sb-item[data-view="' + vista + '"]').click();
      await new Promise(r => setTimeout(r, 700));
      const el = document.getElementById('view-' + vista);

      /* El acordeon de Configuracion deja 7 de los 8 paneles cerrados, y
         aqui solo se mide lo que se ve: sin esto la prueba vigilaba un
         octavo de la vista y lo decia como si fueran los ocho. Asi se
         colo un boton de BORRAR zona a 26px. Abrimos, medimos, cerramos. */
      const plegados = [...el.querySelectorAll('.config-panel.plegado')];
      plegados.forEach(p => p.classList.remove('plegado'));
      await new Promise(r => setTimeout(r, 350));

      /* Y se mide todo lo que se toca, no solo los <button>: el interruptor
         de una promo, los dias de entrega y los selectores se tocan igual.
         Un <label> que es solo el rotulo de un campo no se toca: por eso
         solo entran los que envuelven un control. */
      const tocable = x =>
        x.matches('button, a.order-act-btn, a.shopping-wa-btn, select,' +
                  ' input[type=color], [role="button"]') ||
        (x.tagName === 'LABEL' && !!x.querySelector('input, .day-chip'));

      const chicos = [...el.querySelectorAll('*')].filter(tocable)
        .filter(x => x.offsetParent)
        .filter(x => !perdonados.some(c => x.classList.contains(c)))
        .map(x => { const r = x.getBoundingClientRect();
          return { t: (x.textContent.replace(/\s+/g, ' ').trim() || x.title ||
                       x.className || '(icono)').slice(0, 20),
                   h: Math.round(r.height) }; })
        .filter(x => x.h > 0 && x.h < minimo);

      plegados.forEach(p => p.classList.add('plegado'));
      return chicos;
    }, [v, MINIMO, PERDONADOS]);
    chk(v.padEnd(14) + ' nada que tocar bajo ' + MINIMO + 'px', chicos.length === 0,
        chicos.length ? chicos.slice(0, 3).map(x => x.t + ' ' + x.h + 'px').join(' · ') : '');
  }

  /* Lo primero que Jesus hace al abrir el panel es atender el pedido que
     acaba de entrar. Si para tocar "Confirmar" tiene que bajar, la
     pantalla que mas usa le esta estorbando. Medido en dic-2026: el
     primer pedido empezaba en el pixel 598 de 812 y sus CINCO botones
     caian fuera, porque arriba habia 518px de resumen, lista de compras,
     buscador y filtros. La lista de compras se bajo debajo de los
     pedidos: no es "entro un pedido", es "voy a comprar". */
  /* Lo primero que Jesus hace al abrir el panel es atender el pedido que
     acaba de entrar. Si para tocar "Confirmar" tiene que bajar, la
     pantalla que mas usa le esta estorbando.

     Medido en dic-2026: la tarjeta del primer pedido empezaba en el pixel
     598 y sus CINCO botones caian fuera, porque arriba habia 518px de
     resumen, lista de compras, buscador y filtros. Tres arreglos la
     subieron a 417:
       · la lista de compras se fue DEBAJO de los pedidos (96px): no es
         "entro un pedido", es "voy a comprar";
       · el buscador llevaba flex:1 y empujaba "Cargar pedido" y "Exportar
         CSV" a una fila cada uno — tres filas donde caben dos (57px);
       · .finance-card-value no existia: la regla que achicaba los numeros
         del resumen en el telefono apuntaba a una clase mal escrita y
         nunca se aplico. La clase es .finance-card-val (14px).

     Se comprueban las dos pantallas que existen de verdad:
       · 664px = el panel abierto en el navegador, con su barra;
       · 844px = el panel INSTALADO, que es como lo usa Jesus (la guia del
         propio panel le dice que lo deje abierto para los avisos).
     Instalado se ve todo; con la barra del navegador, Confirmar asoma. */
  console.log('\n  == 1b. EL PEDIDO QUE ACABA DE ENTRAR SE ATIENDE SIN BAJAR ==');
  {
    const mirar = () => pa.evaluate(async () => {
      if (!document.getElementById('view-pedidos').offsetParent)
        document.querySelector('.sb-item[data-view="pedidos"]').click();
      await new Promise(r => setTimeout(r, 900));
      window.scrollTo(0, 0);
      const lista = document.getElementById('orders-list');
      const card  = lista && lista.firstElementChild;
      if (!card) return { hay: false };
      const boton = re => {
        const b = [...card.querySelectorAll('button, a.order-act-btn')]
          .find(x => re.test(x.textContent.replace(/\s+/g, ' ').trim()));
        if (!b || !b.offsetParent) return null;
        const r = b.getBoundingClientRect();
        return { y: Math.round(r.top), entero: r.bottom <= innerHeight + 1 };
      };
      const sl = document.getElementById('shopping-list-section');
      return {
        hay: true,
        pantalla: innerHeight,
        empieza_en: Math.round(card.getBoundingClientRect().top),
        confirmar: boton(/confirmar/i),
        factura:   boton(/factura/i),
        compras_debajo: sl ? sl.getBoundingClientRect().top > lista.getBoundingClientRect().top : null
      };
    });

    // ── con la barra del navegador ──
    const nav = await mirar();
    chk('hay un pedido en la lista', nav.hay === true);
    if (nav.hay) {
      chk('la tarjeta empieza arriba de la mitad', nav.empieza_en < 450,
          nav.empieza_en + 'px (antes 598)');
      chk('la lista de compras va debajo de los pedidos', nav.compras_debajo === true);

      // ── instalado como app: sin barra del navegador ──
      await pa.setViewportSize({ width: 390, height: 844 });
      await pausa(600);
      const app = await mirar();
      chk('instalado: "Confirmar" se ve entero',
          !!(app.confirmar && app.confirmar.entero),
          app.confirmar ? 'y=' + app.confirmar.y + ' de ' + app.pantalla : 'no se encontro');
      chk('instalado: "Factura" se ve entero',
          !!(app.factura && app.factura.entero),
          app.factura ? 'y=' + app.factura.y + ' de ' + app.pantalla : 'no se encontro');
      await pa.setViewportSize({ width: 390, height: 664 });
      await pausa(600);
    }
  }

  console.log('\n  == 2. EL BOTON DE GUARDAR NUNCA SE ESCONDE ==');
  for (const [id, texto] of MODALES) {
    const m = await pa.evaluate((modalId) => {
      const ov = document.getElementById(modalId);
      ov.classList.add('open');
      const pie = ov.querySelector('.modal-footer');
      const guardar = pie.querySelector('.btn-save');
      const r = guardar.getBoundingClientRect(), pr = pie.getBoundingClientRect();
      const res = { pegado: getComputedStyle(pie).position,
                    texto: guardar.textContent.trim(),
                    visible: r.top >= 0 && r.bottom <= innerHeight + 1,
                    alto: Math.round(r.height),
                    barra_pct: Math.round(pr.height / innerHeight * 100),
                    desborda: pie.scrollWidth > pie.clientWidth + 1 };
      ov.classList.remove('open');
      return res;
    }, id);
    chk(id.padEnd(19) + ' se ve sin scrollear', m.visible === true);
    chk(id.padEnd(19) + ' el pie va pegado abajo', m.pegado === 'sticky', m.pegado);
    chk(id.padEnd(19) + ' el boton se toca', m.alto >= 40, m.alto + 'px');
    chk(id.padEnd(19) + ' no se come la pantalla', m.barra_pct < 25, m.barra_pct + '%');
    chk(id.padEnd(19) + ' los botones no se salen', !m.desborda);
    chk(id.padEnd(19) + ' sigue diciendo lo mismo', m.texto.indexOf(texto) > -1, m.texto);
  }
  const atajo = await pa.evaluate(() => {
    const h = document.querySelector('#product-modal .shortcut-hint');
    document.getElementById('product-modal').classList.add('open');
    const d = getComputedStyle(h).display;
    document.getElementById('product-modal').classList.remove('open');
    return d;
  });
  chk('el atajo de teclado no estorba en el telefono', atajo === 'none', atajo);

  console.log('\n  == 3. CONFIGURACION CABE EN UNA PANTALLA ==');
  const cfg = await pa.evaluate(async () => {
    document.querySelector('.sb-item[data-view="configuracion"]').click();
    await new Promise(r => setTimeout(r, 700));
    const v = document.getElementById('view-configuracion');
    const paneles = [...v.querySelectorAll('.config-panel')];
    paneles.forEach(p => p.classList.add('plegado'));
    await new Promise(r => setTimeout(r, 200));
    const ultimo = paneles[paneles.length - 1].querySelector('.config-panel-title');
    const indice = Math.round(v.getBoundingClientRect().height);
    // abrir el ultimo tocando su titulo, como lo haria Jesus
    ultimo.click();
    await new Promise(r => setTimeout(r, 250));
    const abiertos = paneles.filter(p => !p.classList.contains('plegado')).length;
    const guardar = paneles[paneles.length - 1].querySelector('.config-save-btn');
    return { paneles: paneles.length, indice, pantalla: innerHeight,
             abiertos, el_ultimo_quedo_abierto: !paneles[paneles.length - 1].classList.contains('plegado'),
             guardar_ultimo_y: guardar ? Math.round(guardar.getBoundingClientRect().top + scrollY) : null,
             recordado: localStorage.getItem('chusfish_cfg_abierto') };
  });
  chk('los ' + cfg.paneles + ' titulos entran en una pantalla',
      cfg.indice <= cfg.pantalla, cfg.indice + 'px de ' + cfg.pantalla);
  chk('tocar un titulo lo abre', cfg.el_ultimo_quedo_abierto === true);
  chk('y cierra los demas (uno a la vez)', cfg.abiertos === 1, cfg.abiertos + ' abiertos');
  chk('se acuerda de cual quedo abierto', cfg.recordado === String(cfg.paneles - 1), cfg.recordado);
  chk('el guardar del ultimo panel esta a mano', cfg.guardar_ultimo_y !== null &&
      cfg.guardar_ultimo_y < 2000, cfg.guardar_ultimo_y + 'px (antes 5244)');

  await ctx.close();

  /* ═══════════ EN LA COMPUTADORA NO CAMBIA NADA ═══════════ */
  console.log('\n  == 4. EN PANTALLA GRANDE TODO SIGUE IGUAL ==');
  const ctxD = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const pd = await entrar(ctxD);
  pd.on('pageerror', e => errs.push('JS ROTO (compu): ' + e.message.slice(0, 110)));
  const esc = await pd.evaluate(async () => {
    document.querySelector('.sb-item[data-view="configuracion"]').click();
    /* 800ms no alcanzaban: las zonas de entrega y las recetas se pintan
       cuando contesta Firestore, y a medio pintar un hijo puede estar en
       display:none un instante. La prueba fallaba una vez de cada tantas
       diciendo "1 plegados" sin que nada estuviera mal. */
    const v = document.getElementById('view-configuracion');
    const paneles = [...v.querySelectorAll('.config-panel')];
    const contar = () => paneles.filter(p => [...p.children].some(c =>
      !c.classList.contains('config-panel-title') && getComputedStyle(c).display === 'none'));
    let ocultos = [];
    for (let i = 0; i < 12; i++) {
      await new Promise(r => setTimeout(r, 250));
      ocultos = contar();
      if (!ocultos.length && i >= 3) break;
    }
    const escondido = ocultos.length;
    const culpables = ocultos.map(p => (p.querySelector('.config-panel-title') || {}).textContent || '?')
                             .map(t => t.replace(/\s+/g, ' ').trim().slice(0, 22)).join(' / ');
    const ov = document.getElementById('product-modal'); ov.classList.add('open');
    const h = ov.querySelector('.shortcut-hint');
    const guardar = ov.querySelector('.btn-save').getBoundingClientRect();
    const pie = ov.querySelector('.modal-footer');
    const res = { escondido, culpables, atajo: getComputedStyle(h).display,
                  chevron: getComputedStyle(paneles[1].querySelector('.config-panel-title'), '::after').content,
                  alto_guardar: Math.round(guardar.height),
                  guardar_visible: guardar.top >= 0 && guardar.bottom <= innerHeight + 1 };
    ov.classList.remove('open');
    return res;
  });
  chk('los ocho paneles siguen abiertos', esc.escondido === 0,
      esc.escondido + ' plegados' + (esc.culpables ? ': ' + esc.culpables : ''));
  chk('no aparece la flechita de plegar', esc.chevron === 'none' || esc.chevron === 'normal', esc.chevron);
  chk('el atajo de teclado vuelve', esc.atajo !== 'none', esc.atajo);
  chk('los botones no se inflan', esc.alto_guardar < 40, esc.alto_guardar + 'px');
  chk('y el pie pegado tambien ayuda aca', esc.guardar_visible === true);

  await ctxD.close();
  if (errs.length) { console.log('\n  errores de consola:'); errs.slice(0, 6).forEach(e => console.log('    ! ' + e)); }
  console.log('\n  ' + (mal ? '>>> ' + mal + ' FALLARON'
                            : '>>> el panel entero se maneja con el pulgar'));
  await b.close();
  process.exit(mal ? 1 : 0);
})();
