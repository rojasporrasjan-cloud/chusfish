# Herramientas

Scripts sueltos que **no** forman parte del sitio: se corren a mano cuando hace
falta. Estaban tirados en la raíz junto a `auth.js` y `ui.js`, lo que hacía
difícil ver de un vistazo qué archivos usa la web de verdad.

| Archivo | Para qué |
|---|---|
| `remove_bg.ps1`, `remove_bg_v2.ps1` | Quitar el fondo de una foto de producto |
| `compose.ps1`, `compose_v2.ps1` | Montar una foto sobre otra |
| `composite_feathered.ps1` | Lo mismo, con el borde difuminado |
| `optimize-images.js` | Comprimir imágenes del catálogo |
| `fix_icons.js` | Regenerar los iconos de la app |

Los `.ps1` se corren desde PowerShell; los `.js`, con `node archivo.js`.

---

# Las pruebas

## Correrlas TODAS

```
npm run emu     # en otra terminal, y dejarlo
npm run dev     # en otra terminal, y dejarlo
npm run probar  # las 26, cada una con semilla nueva
```

Siembra antes de cada prueba y sale con código 1 si alguna falla, así que
sirve tal cual antes de subir. Tarda unos 10 minutos.

**Las funciones de Netlify no existen en local**, y eso hacía fallar cinco
pruebas a la vez. Desde que se agregó la CAPI de Meta, cada página llama a
`/.netlify/functions/meta-capi`; fuera de Netlify eso es un 404 en la
consola, y las pruebas que vigilan *"ni un error de JS"* lo contaban como
fallo — con todas sus comprobaciones de verdad en OK. Ahora `dev-server.js`
responde `204` a cualquier `/.netlify/functions/`, que es lo mismo que ve el
navegador cuando la función sí corre. Si vuelven a fallar cinco de golpe por
"un error de JS", mirar primero si apareció otra ruta que solo existe en
producción.

**Ojo en un clon nuevo:** `package.json` está en `.gitignore` (esto es un
sitio estático; el npm es solo herramienta local), así que los `npm run`
no existen recién clonado. Los scripts sí están en el repo y se corren
directo:

```
node probar-todo.js          # = npm run probar
node seed-emulador.js        # = npm run seed
node dev-server.js           # = npm run dev
```

**Por qué siembra entre cada una:** varias se pisan. Una deja al cliente
con otro saldo, otra escribe puntos a propósito, y `npm run seed` **no
limpia la colección `coupons`** — las reservas de una corrida anterior
hacen fallar a la siguiente con un falso positivo. Si corrés una a mano,
sembrá antes.

**El sembrado se cae solo cada tanto** (una de cada quince, más o menos) con
`0xC0000409` / salida `-1073740791`: un fallo **nativo** de gRPC en Windows.
El proceso muere a media faena y no hay excepción de JavaScript que atrapar.
No es la base ni el código. `npm run probar` lo reintenta hasta tres veces,
así que no tumba la corrida; si lo ves corriendo `npm run seed` a mano,
volvé a correrlo y ya.

| Prueba | Qué vigila |
|---|---|
| `probar-reglas.js` | Las reglas de Firestore hacen lo que dicen |
| `probar-alta-admin.js` | Entrar con Google da el panel solo a quien debe |
| `auditar-puntos-y-descuentos.js` | La aritmética de puntos y descuentos |
| `probar-cupon-un-solo-uso.js` | El cupón no se puede usar dos veces |
| `probar-cupon-por-producto.js` | El descuento se calcula sobre su línea |
| `probar-promo-de-productos.js` | El aviso de promoción y el cupón reutilizable |
| `probar-form-cupones.js` | El formulario de cupones del panel no engaña |
| `probar-cupon-huerfano.js` | Un cupon configurado que ya no existe se avisa |
| `probar-canjes-whatsapp.js` | La factura desglosa y el canje trae mensaje |
| `probar-editar-pedido.js` | Editar pedido y factura, con los puntos ajustandose |
| `probar-envio-de-factura.js` | La factura sale de un toque al chat del cliente |
| `probar-el-panel-con-el-pulgar.js` | Nada de lo que se toca baja de 40px y el guardar nunca se esconde |
| `probar-dashboard.js` | Las graficas dicen la verdad y se pueden leer sin raton |
| `probar-avisos-pedido.js` | Cada paso del pedido avisa y el hero no miente |
| `probar-devolucion-de-canjes.js` | Se pueden devolver canjes ya resueltos |
| `probar-cancelar-pedido.js` | Cancelar un pedido lo deshace TODO |
| `probar-carrera-del-token.js` | El registro aguanta la carrera de la sesion |
| `probar-datos-en-perfil.js` | El pedido deja teléfono y dirección guardados |
| `probar-formulario-pedido.js` | El pedido se llena sin scrollear media hora |
| `probar-carrito-atras.js` | El carrito no se duplica y el gesto de atras no saca del sitio |
| `revisar-sintaxis.js` | ¿Compila el JS de las paginas? (2 segundos) |
| `revisar-conexiones.js` | ¿Esta todo conectado? handlers que no existen, ids sin elemento |
| `probar-estilo-foto.js` | La llave de Gemini no se filtra, y solo un admin transforma fotos |
| `probar-guia.js` | La guía del perfil, en sus seis estados |
| `probar-textos.js` | Lo que se promete es lo que de verdad pasa |
| `probar-recorrido-completo.js` | Una persona de cero a canjear, con los números cuadrando |

## probar-reglas.js — comprobar las reglas ANTES de publicarlas

Necesita el emulador y el servidor local corriendo (`npm run emu` y `npm run dev`).

```
node herramientas/probar-reglas.js
```

Corre 22 comprobaciones contra el emulador con tres identidades —sin sesión,
cliente y admin— y verifica que cada una pueda **exactamente** lo que debe:
que cualquiera lea el catálogo pero no lo borre, que un cliente no pueda
regalarse puntos ni espiar otra cuenta, y que el admin sí pueda todo.

Sale con código 1 si alguna falla, así que sirve tal cual antes de publicar.
Esto es lo que faltó en agosto, cuando se publicaron reglas sin probar y
Jesús se quedó un día sin panel.

## probar-alta-admin.js — el alta automática de admin

```
node herramientas/probar-alta-admin.js
```

10 comprobaciones sobre la parte más delicada del sistema: que entrar con
Google **te dé el panel solo si tu correo está en la lista de
`firestore.rules`**, y que no haya forma de colarse.

Incluye los cuatro intentos de abuso que importan: darse de alta con una
cuenta de **contraseña** creada con el correo del dueño (Firebase deja crear
esa cuenta, no comprueba que el correo sea tuyo), crear el documento de otro
UID, y modificar o borrar el de un admin que ya existe.

Deja el emulador como estaba al terminar.

## auditar-puntos-y-descuentos.js — la aritmética de la plata

```
npm run seed && node herramientas/auditar-puntos-y-descuentos.js
```

Comprueba los NÚMEROS, no que "funcione": que la fórmula de puntos dé lo
mismo en el sitio y en el panel (36 combinaciones de monto × nivel), los
casos borde de los descuentos (porcentaje, tope, mínimo, vencido, valor
negativo), que el descuento se reste antes de dar puntos, que el libro de
cada cliente cuadre con su saldo, y los invariantes: nada negativo, el saldo
nunca supera el histórico, el nivel cuadra con los puntos.

**Correr siempre con semilla recién puesta y a solas.** `probar-reglas.js`
escribe puntos a propósito, así que si va antes deja a Carlos descuadrado y
la auditoría marca un falso positivo.

## probar-cupon-un-solo-uso.js — que el cupón no se use dos veces

```
npm run seed && node herramientas/probar-cupon-un-solo-uso.js
```

Recorre lo que hace un cliente de verdad: se registra, ve su cupón, pide con
él, intenta usarlo otra vez (ofrecido **y escrito a mano**), Jesús confirma, y
vuelve a intentarlo ya sin ser primera compra.

**Corré cada herramienta A SOLAS y con semilla recién puesta.** `npm run seed`
NO limpia la colección `coupons`, así que las reservas de una corrida anterior
hacen fallar a la siguiente con un falso positivo.

## probar-guia.js — la guía de primeros pasos del perfil

```
npm run seed && node herramientas/probar-guia.js
```

La guía no es un texto fijo: cada paso se marca con datos reales y se mueve
sola cuando Jesús confirma un pedido. Esta prueba recorre los seis estados
—recién registrado sin datos, el botón que lleva a *Mis datos*, la
explicación desplegable, la guía moviéndose sola al confirmar el pedido, la
clienta que ya recorrió todo (la guía se encoge a una línea) y el visitante
sin sesión— y comprueba que la puerta explique La Reserva de punta a punta.

## probar-cancelar-pedido.js — que cancelar lo deshaga TODO

```
npm run seed && node herramientas/probar-cancelar-pedido.js
```

Cancelar tiene que revertir cuatro cosas, no una: los puntos, los
acumulados (el nivel), `ordersCount` y `totalSpent`, más liberar el cupón.

El fallo que motivó esta prueba: se devolvían los puntos y se liberaba el
cupón, pero `ordersCount` quedaba en 1. Con eso el cliente dejaba de ser
"primera compra", así que **el cupón que la cancelación acababa de
liberar no se podía usar**. Por eso la prueba no se conforma con ver el
cupón libre: lo aplica de verdad en un pedido nuevo.

## probar-datos-en-perfil.js — que el pedido deje los datos guardados

```
npm run seed && node herramientas/probar-datos-en-perfil.js
```

Vigila el fallo que **ya mordió tres veces** en este proyecto: lanzar una
escritura a Firestore y acto seguido hacer `location.href = waLink`. Al
abrir WhatsApp el celular congela la página y la escritura, que iba a
medias, se muere. Pasó con el pedido, con la reserva del cupón, y con los
datos del perfil.

Es silencioso: el pedido llega bien, nadie se queja, y la persona
simplemente vuelve a escribir su dirección en cada pedido.

**Ojo con lo que esta prueba puede y no puede.** La parte de punta a punta
NO reproduce el congelamiento — se comprobó quitando el `await`, y seguía
pasando, porque en Chromium con la ruta de `wa.me` interceptada la página
no se congela. Quien caza el fallo es la **parte estructural**: lee
`catalogo.html` y exige que el pedido, el cupón y el perfil se esperen
antes de la navegación. Esa sí falla al quitar el arreglo.

## probar-promo-de-productos.js — el aviso de promoción

```
npm run seed && node herramientas/probar-promo-de-productos.js
```

Nació de tres cosas que reportó Jesús probando su primera promoción de
productos, y una cuarta que notó sin poder nombrarla:

1. **"No le da acceso al cliente de ver primero cuáles productos son."**
   El aviso solo mostraba foto y nombre si el cupón era de UN producto.
   Con varios decía *"en productos seleccionados"* y nada más, así que
   nadie podía decidir si le servía.
2. **El descuento en la factura.** Lo grave no era la demora: la factura
   calculaba el porcentaje sobre el **pedido entero** aunque el cupón
   fuera de un producto. Un 20% sobre un camarón de ₡17.000 dentro de un
   pedido de ₡54.000 descontaba **₡10.800 en vez de ₡3.400**. El sitio ya
   lo hacía bien; era la factura la que regalaba plata.
3. **"No le aplica el descuento nuevamente."** El formulario creaba los
   cupones con *1 uso por cliente*, y una promoción se arma justo para lo
   contrario.
4. **"En ocasiones sale y otras no."** Salía una vez por persona y nunca
   más. Ahora vuelve **una vez al día**.

La prueba recorre las seis: que el aviso liste los productos con foto y
precio, que el botón filtre el catálogo a esos productos y se pueda
volver, que el descuento salga de su línea, que el mismo cliente lo use
tres veces seguidas, que el aviso vuelva al día siguiente, y que la
factura de Jesús calcule sobre la línea y no sobre el pedido.

**Ojo con el `load`:** el aviso se dispara 1,2 s *después* del load. Con
una pausa fija, la comprobación de "no vuelve a salir" pasaba sola aunque
el aviso ni se hubiera ejecutado. Por eso se espera el evento de verdad.

## probar-form-cupones.js — el formulario que toca Jesús

```
npm run seed && node herramientas/probar-form-cupones.js
```

Las otras pruebas de cupones comprobaban la **aritmética**, pero nadie
tocaba el formulario — y ahí estaba la trampa que le costó a Jesús su
primera promoción: *"Usos por cliente"* venía en **1**, así que el cupón
dejaba de aplicar en el segundo pedido del mismo cliente.

Comprueba que encender *"Avisar al entrar al catálogo"* lo pase a 0, que
un valor puesto a mano (2, 3…) **no** se pise, que la nota de abajo lo
diga en castellano, y que abrir un cupón viejo y volver a guardarlo lo
deje sin límite en la base sin perder el mínimo ni la promoción.

**Dónde vive el interruptor:** en `chusfish/config.promoCoupon`, no en el
campo `promo` del cupón. `editCupon()` lo lee de la config; guardar
escribe los dos. Si montás un caso de prueba, poné la config o el
interruptor sale apagado y no probás nada.

## probar-formulario-pedido.js — llenar el pedido sin pelear

```
npm run catalogo && npm run seed && node herramientas/probar-formulario-pedido.js
```

**Corré `npm run catalogo` antes.** Con la semilla hay 3 zonas y el
problema no se ve; con las 18 de producción, sí.

De dónde viene: el formulario medía **2.290px sobre una pantalla de
664px — 3,4 pantallas de scroll**. Las zonas solas eran 847px y las
fechas 244px: entre las dos, el **48%** del formulario. Y el total vivía
arriba del todo, así que para ver cuánto se iba a pagar había que subir.

Ahora zona y fecha son desplegables de 62px y el total vive en una barra
pegada abajo. Quedó en **1,3 pantallas**.

La prueba vigila que no se vuelva a inflar: mide el alto real, que el
total y los puntos se vean sin scrollear, que la lista de zonas **se vea
de verdad** (llegó a abrirse debajo de la barra, invisible), que el
buscador aguante sin tildes, y que la zona y la fecha elegidas lleguen
al pedido guardado.

## probar-envio-de-factura.js — la factura de un toque

```
npm run seed && node herramientas/probar-envio-de-factura.js
```

El boton decia *"Enviar por WhatsApp"*, pero en el celular abria el menu de
compartir del sistema: Jesus elegia WhatsApp y despues tenia que **buscar el
contacto**, pedido por pedido. En la computadora ya abria el chat correcto;
en el telefono, que es donde trabaja, no.

**No era un descuido.** El Web Share API no deja decir a que chat va el
archivo, y `wa.me` no acepta adjuntos. Con la factura como imagen adjunta
**no hay forma** de saltarse el selector de contacto. Por eso lo que cambio
es QUE se manda: la imagen se sube a Cloudinary y viaja como **enlace**,
dentro de un mensaje ya escrito en el chat de ESE cliente. Jesus solo toca
enviar.

El boton hace las cuatro cosas en orden, y el orden **no se puede invertir**:
guarda la factura (que es lo que aparta el consecutivo, confirma el pedido y
acredita los puntos), sube la imagen, anota la direccion en
`invoice.imageUrl`, y recien entonces abre WhatsApp. Si se abriera antes, el
celular congela la pagina al saltar a `wa.me` y la escritura se muere a
medias — el fallo que ya mordio tres veces aca (ver
`probar-datos-en-perfil.js`).

La prueba corre en un iPhone 12 simulado, que es donde estaba el problema, y
no toca Cloudinary de verdad: responde una direccion de mentira. Vigila que
el enlace lleve el telefono del cliente, que el mensaje traiga numero, lineas,
total y la referencia de SINPE que promete el pie de la factura, que la
escritura este HECHA antes de abrir el chat, que si Cloudinary falla el envio
no se caiga, y que un pedido sin telefono no abra un chat inventado.

**Sin telefono** queda el camino viejo: el menu de compartir, donde el
contacto se elige a mano. Es el unico caso en que sirve.

Tambien mide que el boton **se alcance sin scrollear**. El pie del modal
quedaba debajo de la factura entera: a 664px de alto, el boton caia en el
1181 — dos pantallas abajo. Ahora la barra va pegada al fondo, ocupa 105px
(16% de la pantalla) y el boton mide 44px de alto, que es lo que pide un
pulgar.

## probar-el-panel-con-el-pulgar.js — el panel desde el telefono

```
npm run seed && node herramientas/probar-el-panel-con-el-pulgar.js
```

Arreglando el boton de enviar la factura salio que **el problema no era de
ese boton**. El panel esta hecho con el mouse en la cabeza, y Jesus lo usa
de pie, con el telefono en una mano. Medido a 375x812 antes de tocarlo:

| Donde | Que medi | Por que importa |
|---|---|---|
| Modal de producto | `Guardar Producto` en el pixel **1074** de 812 | El cuadro scrollea por dentro: en un formulario largo el guardar se va al fondo |
| Productos | Editar y Eliminar de **30px** | Apple pide 44, Android 48dp |
| Categorias | Las flechas y la X de **25px** | La X borra la categoria |
| Pedidos | Los seis botones de cada pedido, **28px** | Son los que mas toca, todos los dias |
| Config / destacados | Las flechas y la X de **17px** | Lo mas chico del panel |
| Pie del modal de producto | `Ctrl+S guardar - Esc cerrar` | Un atajo de teclado en un telefono, comiendose una linea del pie |
| Configuracion | **5239px**, 6.5 pantallas | Para llegar al ultimo panel |

Lo que se hizo, todo en CSS salvo el plegado:

- **El pie pegado abajo en todos los modales**, no solo en la factura.
  `position: sticky` sobre `.modal-box > .modal-footer`. `Guardar Producto`
  paso del pixel 1074 al 700, y se ve siempre.
- **Minimo 40px de alto** a los botones de accion en pantallas de hasta
  760px, y 44 a los de guardar. En la compu quedan como estaban: ahi sobra
  el mouse.
- **El atajo de teclado se esconde** bajo 760px.

### La pantalla que Jesus abre veinte veces al dia

Lo anterior eran medidas de botones. Esto es otra cosa: **cuanto hay que
bajar para atender el pedido que acaba de entrar.** Medido a 390x664 (un
iPhone 12 con la barra del navegador):

| | |
|---|---|
| La tarjeta del primer pedido empezaba en | **el pixel 598** |
| Sus cinco botones | **todos fuera de pantalla** |
| Chatarra por encima | 518px de resumen, lista de compras, buscador y filtros |

Tres arreglos, ninguno quita nada:

1. **La lista de compras se fue debajo de los pedidos** (96px). No es
   "entro un pedido", es "voy a comprar": no pinta nada por encima de los
   pedidos. Se rellena por `id`, asi que moverla no toco una linea de JS.
2. **El buscador llevaba `flex:1`** y se comia casi toda su fila, asi que
   "Cargar pedido" y "Exportar CSV" caian a una fila cada uno: tres filas
   donde caben dos (57px). En el telefono el buscador toma su propia fila
   y los dos botones se reparten la siguiente.
3. **`.finance-card-value` no existe.** La regla que achicaba los numeros
   grandes del resumen en el telefono apuntaba a una clase mal escrita, y
   por eso nunca se aplico — el HTML usa `.finance-card-val`, en los ocho
   sitios (14px).

Resultado: la tarjeta empieza en el pixel **417** en vez de 598.

Las dos pantallas que existen de verdad, y las dos se comprueban:

| Donde | Alto util | Confirmar y Factura |
|---|---|---|
| Navegador, con su barra | 664px | asoman; un dedo de scroll |
| **Instalado como app** | 844px | **se ven enteros** |

Instalado es como lo usa Jesus — la guia del propio panel le dice que lo
deje abierto para que suenen los avisos de pedido nuevo.

### La trampa que se comio esta prueba

El plegado de Configuracion y esta prueba se escribieron el mismo dia, y el
plegado la dejo ciega sin que se notara: la prueba mide **lo que se ve**, y
con siete de los ocho paneles cerrados estuvo vigilando **1 de 8** —
diciendolo como si fueran los ocho. Detras quedaron escondidos:

| Control | Medida | |
|---|---|---|
| `.zone-del-btn` "Eliminar zona" | 26x26px | el peor: borra una zona de entrega |
| `.day-check` Dom..Sab | 74x26px | |
| `.toggle` | 44x24px | los interruptores de promos y cupones |
| `#recipe-add-ing`, `#promo-add-ing` | 30px | |
| `.zone-add-btn` | 36px | |
| `input[type=color]` | 38x32px | |

Fuera de Configuracion salieron dos mas, por la otra mitad del problema: la
prueba solo miraba `button` y `a.order-act-btn`, asi que los `select` y los
`label` que envuelven un control nunca se midieron — `.shopping-wa-btn`
(32px) y `.tbl-filter` (37px).

Las dos cosas estan arregladas **en la prueba**, que es donde importa:

1. Abre los `.config-panel.plegado` antes de medir, y los vuelve a cerrar.
2. Mide `button`, `select`, `input[type=color]`, `[role=button]`, los
   enlaces de accion y los `label` que envuelven un control. Un `label`
   que es solo el rotulo de un campo no se toca y no cuenta.

Y en el CSS la zona que recibe el dedo crece sin cambiar el dibujo: el
recuadro del dia se queda en 26px de alto dentro de una etiqueta de 40, y
el riel del interruptor en 44x24 dentro de una de 48x44. Crece de forma
**medible** —no con un `::after` invisible— justamente para que la prueba
lo pueda ver.

> Si algun dia le agregas un plegado, una pestaña o un "ver mas" a una
> vista que esta prueba mide, abrilo aca tambien. Si no, la prueba sigue
> en verde midiendo cada vez menos.
- **Configuracion se pliega**: los ocho paneles cerrados son un indice que
  cabe en una pantalla (574px de 664), se abre uno a la vez tocando el
  titulo y se recuerda cual. `Guardar recetas` paso del pixel 5244 al 1173.
  El `display:none` lleva `!important` porque varios hijos de los paneles
  salen del JS con `style="display:flex"`, y un estilo en linea le gana a
  la clase.

Lo unico que se dejo chico a proposito son los **seis cuadritos de color**
del banner (26px): no borran nada, se ven todos juntos y agrandarlos los
parte en dos filas. La prueba los tiene en una lista de perdonados, a la
vista, para que se note que es una decision y no un olvido.

La prueba recorre las ocho vistas midiendo **todos** los botones visibles,
los cuatro modales, y despues abre otra ventana de 1280px para comprobar
que **en pantalla grande no cambio nada**: los ocho paneles abiertos, el
atajo de vuelta y los botones con su tamaño de siempre.

## probar-textos.js — que no se prometa lo que ya no pasa

```
node herramientas/probar-textos.js
```

No toca la base; solo necesita `npm run dev`.

Nació porque una revisión encontró **cuatro** textos que habían quedado de
versiones viejas. No rompen nada —la página carga igual— pero mienten, y
siempre en el peor momento: justo donde la persona decide.

- Los puntos pasaron de acreditarse **al entregar** a **al confirmar**, y
  cuatro sitios seguían diciendo "al entregarse". Uno es el que lee
  **Jesús** en el panel.
- Los puntos del canje pasaron de salir **al aprobar** a salir **al
  confirmarlo**, pero la ficha del premio prometía lo contrario.
- Un canje rechazado decía "Tus puntos no se descontaron". Sí se
  descontaron, y se devolvieron.

**Al cambiar CUÁNDO pasa algo con la plata, corré esta prueba.** Y si
agregás una promesa nueva, agregala a la lista `VIEJOS` cuando la cambies.

## probar-recorrido-completo.js — una persona, de cero a canjear

```
npm run seed && node herramientas/probar-recorrido-completo.js
```

La prueba más real que hay acá. No comprueba funciones sueltas: recorre lo
que hace un cliente y exige que **el mismo número aparezca igual en todas
partes** — carrito, perfil, La Reserva, panel de Jesús y libro de puntos.
Los fallos caros de este proyecto siempre fueron eso: dos pantallas
contando cosas distintas.

Cubre registro con cupón, el pedido con descuento, la confirmación de
Jesús, el bono de bienvenida, el libro cuadrando con el saldo, el canje y
la guía completándose.

## El convertidor de fotos (Gemini)

**Estado: montado y probado, pero APAGADO hasta que se ponga la llave.**

Jesús sube el producto con la foto que tenga. Jan entra después y con un
botón la pasa por el molde del catálogo: pizarra oscura, hielo picado,
limón, lima y eneldo. El botón (una ✦) está en cada fila de Productos:
se le da, se abre el producto, arranca la conversión sola, se comparan
las dos fotos y hay que aceptar.

### Para encenderlo

1. Sacar la llave gratis en **Google AI Studio**.
2. Netlify ▸ Site settings ▸ Environment variables:

```
GEMINI_API_KEY = la llave          (obligatoria)
ESTILO_CORREOS = correo1,correo2   (opcional; por defecto solo Jan)
```

Sin la llave el botón contesta *"Falta la llave de Gemini. Ponela en
Netlify como GEMINI_API_KEY"* — no falla en silencio.

### Por qué la llave NO está en admin.html

`admin.html` es una página estática: **todo lo que tenga dentro se ve con
"ver código fuente"**. Una llave de Gemini ahí es una llave regalada, y la
factura llega igual. Por eso vive en `netlify/functions/estilo-foto.js`,
que corre en el servidor.

Ojo con no confundirse: la `apiKey` de **Firebase** que sí está en el HTML
es pública **a propósito** — la seguridad de Firebase vive en las reglas,
y el navegador necesita esa llave para conectarse. La de Gemini es lo
contrario: un secreto de facturación.

### Por qué solo Jan, si Jesús también es admin

Son dos trabajos distintos y este gasta plata de una API. La función
comprueba **dos** cosas y hay que pasar las dos:

1. Que Firestore acepte el token **y** exista `admins/{uid}` — la misma
   regla que protege el panel, así un token falso o caducado no sirve.
2. Que el correo esté en la lista.

**Esconder el botón no es la protección.** Se comprobó llamando la función
a mano con la sesión de Jesús: responde 403.

### El modelo

`gemini-3.1-flash-image`, ~$0.067 por foto (unos $6 por los 87 productos,
una sola vez). **`gemini-2.5-flash-image` se apaga el 2-oct-2026** — si
alguien lo ve escrito en algún lado, está viejo. El `-lite` cuesta la
mitad si el gasto llegara a importar.

### Lo que hay que esperar

El texto insiste mucho en no tocar el producto —especie, corte, número de
piezas— pero **la IA a veces igual lo cambia**. Por eso se ven las dos
fotos lado a lado y hay que aceptar a mano. Contá con descartar unas
cuantas y darle "Probar otra vez"; cada intento cuesta lo mismo.

Una foto bonita de un pescado que no es el que se entrega trae reclamos:
ante la duda, dejar la de antes.

## Si de golpe falla todo

Es casi siempre el emulador, no el código. El proceso `java` crece hasta
~4 GB tras muchas corridas y empieza a devolver `DEADLINE_EXCEEDED` a los
60 s; a partir de ahí todo falla en cadena. Se reinicia así:

```powershell
Get-Process java | Stop-Process -Force
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -match 'emulators' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
npm run emu
```

Ojo: el puerto 9099 (auth) puede seguir contestando 200 con el 8080 ya
muerto. **El que hay que sondear es el 8080.**
