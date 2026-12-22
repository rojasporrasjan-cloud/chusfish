# Lo que queda pendiente

Última revisión: **9 de septiembre de 2026**. Todo lo de abajo está
**fuera del código** — publicar de nuevo no lo arregla.

---

## 1. La promoción de Jesús no está saliendo

`chusfish/config.promoCoupon` apunta al código **`CUP0N2`**, y ese cupón
**no existe** en la base. Se borró o se le cambió el nombre después de
configurarlo.

**Consecuencia:** ni el aviso de promoción ni el segmento de descuentos del
catálogo aparecen. Jesús cree que la tiene corriendo.

**No rompe nada** — se comprobó: el catálogo carga sus 87 productos, el
checkout abre, cero errores. Simplemente no se muestra.

**Cómo se arregla** (lo hace Jesús, en el panel ▸ Cupones — ahí sale un
aviso amarillo diciéndoselo):

- crear el cupón con el código `CUP0N2`, **o**
- marcar como "promoción" el cupón que sí quiere usar.

---

## 2. El convertidor de fotos está apagado

Montado y probado, pero le falta la llave. En **Netlify ▸ Site settings ▸
Environment variables**:

```
GEMINI_API_KEY = la llave de Google AI Studio    (obligatoria, es gratis sacarla)
ESTILO_CORREOS = correo1,correo2                 (opcional; por defecto solo Jan)
```

Sin la llave el botón contesta *"Falta la llave de Gemini"* — no falla en
silencio. Detalle completo en `herramientas/LEEME.md`.

Costo esperado: **~$6 por los 87 productos**, una sola vez. Cada "Probar
otra vez" cuesta otro tanto.

---

## 3. Restos de pruebas en producción

En la colección `users` quedaron filas de diagnóstico de sesiones viejas,
con correos que empiezan por:

- `zz-diag-…@chusfish.com`
- `zz-reglas-…@chusfish.com`

Las cuentas de Auth ya se borraron; faltan estas filas. No molestan a
nadie, pero ensucian la lista de clientes y las cuentas del dashboard.

---

## 4. Las facturas ahora viven en Cloudinary

Desde dic-2026 el botón **"Enviar al cliente"** sube la imagen de la factura
a Cloudinary y manda el **enlace** por WhatsApp. Es lo que permite que el
chat del cliente se abra solo, sin buscar el contacto.

Eso quiere decir que **cada factura queda en una dirección pública**. Es
impredecible (Cloudinary le pone un id al azar, y no se manda el nombre del
archivo justamente para que la dirección no lleve escrito el nombre del
cliente), pero quien tenga el enlace la ve: nombre, teléfono, dirección y
total.

Dos cosas que conviene hacer, ninguna urgente:

- **El paso 1 del `DEPLOY_CHECKLIST.md`**, que sigue sin hacerse: restringir
  los dominios del preset de Cloudinary. Hoy cualquiera que lea el código
  fuente puede subir imágenes a esa cuenta.
- Si algún día molesta que las facturas queden ahí, el reemplazo es una
  página propia que las lea de Firestore con un token por pedido. Es bastante
  más trabajo y toca las reglas, por eso no se hizo ahora.

---

## 5. Premios sigue siendo una vista larga en el teléfono

Al repasar el panel con el teléfono se midió todo y se arregló casi todo:
el pie de los modales va pegado abajo, ningún botón baja de 40px y
Configuración se pliega en un índice que cabe en una pantalla (lo vigila
`herramientas/probar-el-panel-con-el-pulgar.js`).

Quedó una cosa fuera, a propósito:

- **La vista Premios mide 4482px**, unas 5,5 pantallas de teléfono. Es el
  mismo problema que tenía Configuración, pero su HTML no está hecho de
  `.config-panel`, así que el plegado de Configuración no le sirve tal
  cual. No es urgente: Jesús entra ahí para cambiar las reglas de puntos o
  agregar un premio, no todos los días.
- **Los seis cuadritos de color del banner miden 26px** y se dejaron así:
  no borran nada, se ven todos juntos y agrandarlos los parte en dos filas.
  Están en la lista de perdonados de la prueba, a la vista.

## 6. Dos imagenes de prueba en Cloudinary

Probando la subida real de facturas (22-dic-2026) quedaron dos imagenes
sueltas en la raiz del Cloudinary de Jesus:

| public_id | que es |
|---|---|
| `rd0c9veacotfgf6xyzjg` | un PNG azul que dice "PRUEBA DE SUBIDA" |
| `cwpbe3yhw0esb2hyblqw` | la factura 000001 de Carlos Jimenez, del emulador |

No las puedo borrar yo: el preset es **unsigned**, que sirve para subir
pero no para borrar — eso pide la `api_secret`, que no esta en el proyecto
(y esta bien que no este). Se borran en dos clics desde
console.cloudinary.com > Media Library.

Tampoco estorban: no las enlaza ninguna pagina y pesan 50 KB entre las dos.

> De paso quedo comprobado lo que dice el punto de Cloudinary mas arriba:
> la subida salio **desde `localhost`**, o sea que el preset sigue
> aceptando subidas desde cualquier sitio.

---

---

## Lo que NO está pendiente, aunque lo parezca

**El cupón `BIENVENIDO` con `perUserLimit: 1` está BIEN así.** Un cupón de
bienvenida se usa una vez, y además tiene `firstOrderOnly: true`. El límite
que había que quitar era el del cupón de **promoción**, que es otro.

*(Se anota porque durante un tiempo se estuvo pidiendo lo contrario.)*
