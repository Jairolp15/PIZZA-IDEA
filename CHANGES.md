# Cambios realizados — 15 de agosto de 2026

## ⚠️ PENDIENTE OBLIGATORIO ANTES DE PROBAR: recompilar y desplegar

Todos los cambios de esta sesión (editar pedidos, fix del Service Worker, fix de borrados) están hechos en el **código fuente** (`js/`, `waiter.html`, `admin.html`, `firestore.rules`, `firebase.json`). Este proyecto usa Vite y sirve el sitio real desde la carpeta `dist/` (ver `firebase.json` → `"hosting": {"public": "dist"}`), que es un build ya generado y **desactualizado** — no tiene nada de lo nuevo todavía.

Antes de probar cualquier cosa de esta sesión hace falta, en este orden:

1. `npm install` (solo si no se ha corrido antes / si cambió `package.json`).
2. `npm run build` → regenera `dist/` con el código nuevo.
3. Desplegar Firestore Rules (nuevo, no se había hecho nunca): `firebase deploy --only firestore:rules`. Sin este paso, `firestore.rules` no tiene ningún efecto — sigue mandando las reglas viejas de la consola de Firebase, que es justo lo que causaba que los pedidos borrados reaparecieran.
4. Desplegar el hosting: `firebase deploy --only hosting` (o `firebase deploy` a secas si se quiere todo junto).

Si se prueba localmente antes de desplegar, usar `npm run dev` (modo desarrollo, sirve directo desde `js/`/`*.html` sin necesidad de build) en vez de abrir `dist/`.

---

## Editar pedidos existentes (Mesero y Admin) + pedidos "fantasma" que reaparecían

**Pedido:** poder agregar/quitar productos de un pedido ya hecho (por si la mesa pide algo más), tanto desde Mesero como desde Admin, y que quede sincronizado entre ambos. Además, investigar por qué a veces un pedido eliminado volvía a aparecer.

**Por qué reaparecían pedidos eliminados:** el proyecto no tiene ni un archivo `firestore.rules` ni configuración de Firestore en `firebase.json`. Eso significa que las reglas de seguridad reales solo existen en la consola de Firebase, fuera del código — si esas reglas no permiten explícitamente `delete`, el borrado remoto falla en silencio (el intento de borrado solo queda registrado en la consola del navegador) y el pedido se queda vivo en Firestore. El "tombstone" que ya existía evita que reaparezca en el mismo dispositivo, pero no en otro dispositivo/navegador distinto, que sigue viendo el pedido "vivo" en la nube y hay que volver a borrarlo ahí.

**Corrección:**
- Se agregó `firestore.rules` (nuevo) con permiso explícito de lectura/escritura (incluye `delete`) para las colecciones que usa la app, y se conectó en `firebase.json`. **Falta un paso manual:** desplegarlo con `firebase deploy --only firestore:rules` para que tenga efecto real — sin ese despliegue, el archivo por sí solo no cambia nada.
- `js/main-admin.js` y `js/main-waiter.js`: los borrados pendientes ahora se reintentan no solo al abrir la app, sino también al recuperar la conexión a internet y cada 3 minutos mientras la pestaña sigue abierta — así un borrado que falló momentáneamente no se queda "colgado" esperando a que alguien vuelva a recargar la página.

**Editar pedido desde Mesero:** en el selector de mesas, tocar una mesa 🔴 ocupada ya no pregunta directamente si se quiere desocupar — ahora abre un menú con tres opciones: **✏️ Editar Pedido**, **✅ Desocupar Mesa** o Cancelar. Al elegir "Editar Pedido", el carrito se llena con los productos del pedido activo de esa mesa y aparece un aviso amarillo "✏️ Editando pedido...". Desde ahí se agregan o quitan productos igual que en un pedido nuevo, y el botón cambia a "💾 Guardar Cambios": al presionarlo se actualiza el mismo pedido (no crea uno nuevo) y se reimprime automáticamente un ticket de cocina marcado como "🔄 PEDIDO ACTUALIZADO" con los productos vigentes. Hay un botón "Cancelar edición" para salir sin guardar.

**Editar pedido desde Admin:** en "Pedidos", cada fila con un pedido no entregado/cancelado tiene un botón ✏️ nuevo (y también aparece dentro del detalle del pedido, botón "✏️ Editar Pedido"). Abre un modal para subir/bajar cantidades, quitar productos, y agregar productos nuevos del menú, con el total recalculado en vivo. Al guardar, se actualiza el mismo pedido.

**Sincronización:** ambos lados guardan con `DB.update(...)`, que ya sincroniza automáticamente con Firestore. Como Admin y Mesero escuchan la colección `orders` en tiempo real, una edición hecha en Mesero se ve reflejada en Admin (tabla de Pedidos, Dashboard) y viceversa, sin recargar la página.

Archivos: `js/waiter.js`, `waiter.html`, `js/admin.js`, `js/main-admin.js`, `js/main-waiter.js`, `firestore.rules` (nuevo), `firebase.json`.

⚠️ Si hay más de un pedido activo en la misma mesa a la vez (caso raro, no debería pasar en el uso normal), "Editar Pedido" edita el más reciente y te avisa con un mensaje.

**Corrección adicional (mismo día):** el modal de "Editar Pedido / Desocupar Mesa" salía tapado detrás del modal de selección de mesa. Causa: el modal nuevo usaba la clase `.modal-overlay` (z-index 400 en `css/waiter.css`) y el selector de mesas usa `.table-modal-overlay` (z-index 500) — el de menor z-index queda atrás. Se le puso `z-index: 600` en línea al modal de acciones en `waiter.html` para que siempre quede por encima.

**Cambio adicional (mismo día):** en el POS del Admin, "Tipo de Orden" ya no ofrece "🍽️ En el Local" — solo quedan "🏪 Para Llevar (Pick-up)" y "🛵 Delivery". Los pedidos en mesa ("En el Local") ahora solo se crean desde la app de Mesero, que es donde tiene sentido (con selección de mesa, mapa de mesas ocupadas, etc.). Archivo: `js/admin.js` (`POS_STATE`, select `#pos-order-type`, `submitPOSOrder`).

**Cambio adicional (mismo día):** en el modal de pago de Mesero (donde se ponen nombre/teléfono del cliente antes de confirmar), se agregó un selector **"¿Para comer en el local o para llevar?"** con dos botones: 🍽️ En el local (por defecto) y 🥡 Para llevar — útil para cuando alguien pide en una mesa pero se lo quiere llevar en vez de comer ahí. Esto se guarda en el pedido como `consumptionType` (`'local'` o `'togo'`) y se muestra en el detalle del pedido en Admin. Archivos: `js/waiter.js`.

**Cambio adicional (mismo día):** la etiqueta 🍽️ En el local / 🥡 Para llevar (`consumptionType`) ahora también se muestra en las tarjetas de "Pedidos Activos" del Dashboard (junto a "🪑 Mesa X") y en la tabla completa de "Pedidos" (debajo del teléfono del cliente), no solo en el detalle del pedido. Archivo: `js/admin.js`.

**Corrección adicional (mismo día):** en el modal de "Editar Pedido" de Admin, el selector "+ Agregar producto..." agregaba el producto directo, sin poder elegir extras ("+Tocineta"), quitar ingredientes ("Sin cebolla") ni escribir una nota — a diferencia del POS, que sí tenía ese selector. Se agregó el mismo selector de extras/ingredientes/notas que ya usa el POS (`js/admin.js`, funciones nuevas `openEditOrderProductModal`, `selectEOModifier`, `confirmEOAddToCart`, etc.): ahora, si el producto elegido tiene extras o ingredientes configurables, se abre ese selector antes de agregarlo al pedido; si no tiene ninguno configurado, se agrega directo como antes.

---

## Había que borrar el caché del navegador para que se vieran los borrados (Service Worker)

**Síntoma reportado:** al eliminar algo en la app, el cambio no se veía reflejado a menos que se borrara manualmente el caché de la página.

**Causa:** el Service Worker (`js/sw.js`, PWA offline) usaba estrategia "cache-first" para todos los archivos JS excepto el HTML — incluyendo `db.js`, `auth.js`, `data.js`, `app.js` y `payments.js`, que contienen la lógica y los datos de la app. Con cache-first, el navegador respondía directo con la copia guardada en caché sin consultar la red, así que aunque el borrado se aplicara bien en Firestore, la app seguía ejecutando/mostrando la versión JS vieja hasta que se limpiaba el caché a mano.

**Corrección (`js/sw.js`):**
- Se subió la versión del caché (`quickbite-v5` → `quickbite-v6`), para que el Service Worker se actualice solo y limpie el caché viejo en los navegadores que ya tenían la app instalada.
- Los archivos con datos/lógica dinámica (`db.js`, `auth.js`, `data.js`, `app.js`, `payments.js`) pasaron a estrategia **network-first**: siempre se intenta traer la versión más reciente de la red, y solo se usa el caché como respaldo si no hay conexión.
- Los assets realmente estáticos (CSS, fuentes, Leaflet) se mantienen cache-first, para que la app siga siendo rápida y funcione offline.

Con esto, los borrados y demás cambios deberían reflejarse sin necesidad de limpiar caché manualmente.

---

## Un pedido no se dejaba eliminar (volvía a aparecer siempre)

**Síntoma reportado:** al eliminar un pedido desde "Pedidos" salía el toast "Pedido eliminado", pero el pedido seguía apareciendo en la tabla, sin importar cuántas veces se intentara borrar.

**Causa:** el sistema ya tenía protección contra esto (un "tombstone" local que oculta el pedido borrado mientras se confirma el borrado en Firestore), pero ese tombstone expiraba solo a las 24 horas. Si el borrado remoto en Firestore seguía fallando después de ese tiempo — lo más probable por falta de reglas de seguridad (`firestore.rules`) que permitan borrar, algo que ya se había señalado como pendiente de revisar — el pedido volvía a "reaparecer" desde la nube indefinidamente.

**Corrección:**
- El tombstone local ya no expira por tiempo. Solo se limpia cuando Firestore confirma que el borrado remoto sí se aplicó. Así, un pedido borrado desde este dispositivo queda borrado para siempre en él, sin importar si la nube nunca logra confirmarlo.
- Se agregó un filtro de seguridad adicional directamente en `DB._setMemory` (el punto donde llegan los datos sincronizados desde Firestore), para que un documento marcado como borrado nunca pueda volver a colarse en la memoria o el localStorage, sin depender de que el código que sincroniza lo filtre correctamente.

Archivo: `js/db.js`.

⚠️ Esto resuelve el síntoma (que el pedido no vuelva a aparecer en tu dispositivo), pero no la causa raíz: si el borrado en la nube sigue fallando, ese pedido va a seguir existiendo en Firestore y podría aparecer en otro dispositivo/navegador que no tenga el tombstone. Para arreglarlo de raíz hace falta revisar las reglas de seguridad del proyecto de Firebase y confirmar que permiten `delete` en la colección `orders`.

---

## Letras más claras y papel en blanco de más en el ticket del Mesero

**Síntoma reportado:** en el ticket de mesa (comanda del Mesero) unas letras salían más claras que otras, y después del contenido del ticket quedaba mucho papel en blanco antes de cortar.

**Causas:**
- Las letras "más claras" eran los modificadores/notas (ej. "Sin salsas", "Tocineta +$0.50"), que estaban en gris (`color:#555`) y sin negrita, mientras el resto del ticket sí iba en negro y negrita. En una térmica esa diferencia se nota aún más débil.
- El papel en blanco de más venía de cómo se ocultaba el resto de la pantalla al imprimir: se usaba `visibility:hidden` en toda la página y `position:fixed` en el área del ticket. Eso oculta visualmente el resto del dashboard, pero no lo saca del documento — el navegador seguía calculando el alto de impresión en base a toda la pantalla del Mesero (mucho más alta que el ticket), no en base al ticket real.

**Corrección:**
- Ahora todo el texto del ticket del Mesero sale en negro sólido y negrita pareja (`css/waiter.css`), sin grises más claros en modificadores ni notas.
- Se cambió el truco de impresión: en vez de ocultar con `visibility:hidden`, ahora se oculta con `display:none` todo lo que no sea el ticket, sacándolo del documento por completo. Así la altura de la página impresa coincide con la del ticket real y no queda espacio en blanco de más.
- De paso se aplicó lo mismo (negrita pareja, sin grises) al ticket de comanda del panel de Administración (`js/admin.js`, `printReceiptBrowser`), que tenía el mismo problema con el texto de los modificadores.

Archivos: `css/waiter.css`, `js/admin.js`.

---

## Modal bonito para editar la tasa BCV manual

El botón ✏️ del widget de tasa BCV usaba el `prompt()` nativo del navegador (feo, sin estilo, y de hecho mostraba la URL de Firebase en el título). Se cambió para usar `adminPrompt`, el modal estilizado que ya existía en `js/admin.js` para otros casos (renombrar insumos, ajustar puntos, etc.), consistente con el resto del panel. Si por alguna razón `adminPrompt` no está disponible (por ejemplo si se usa `bcv.js` fuera del admin), sigue cayendo al `prompt()` nativo como respaldo.

Archivo: `js/bcv.js` (función `promptSetRate`).

---

## Botón para reimprimir tickets viejos desde "Pedidos"

**Pedido:** en la vista de "Pedidos" (tabla completa) y en el modal de detalle de un pedido no había forma de volver a imprimir el ticket de un pedido ya hecho — solo se podía imprimir al momento de crearlo desde el POS/Dashboard.

**Cambios:** se agregó el botón 🖨️ en tres lugares que usan `printReceipt(orderId)` (ya existente en `js/admin.js`, no se tocó la lógica de impresión, solo se expuso en más sitios):
- Tabla completa de "Pedidos" (columna Acciones), junto a 👁️ y 🗑️.
- Tabla "Últimos finalizados" del Dashboard.
- Modal de detalle del pedido (`viewOrderDetail`), junto al botón "Cerrar".

Archivo: `js/admin.js`.

---

## Tasa BCV en los tickets impresos + edición manual

**Pedido:** mostrar el monto en bolívares (a la tasa BCV) en los tickets impresos, y poder fijar la tasa a mano cuando la del BCV publicada difiera de la que trae la app automáticamente.

**Cambios:**
- Se agregó "Tasa BCV: X Bs/$" y "Total Bs: X" debajo del total en dólares en los dos tickets que imprime el admin (`printReceipt` en `js/admin.js`): el ticket vía RawBT (impresora térmica Bluetooth, función `_buildComandaText`) y el ticket vía navegador (`printReceiptBrowser`, cuando no hay RawBT disponible).
- Se corrigió el valor de respaldo (`FALLBACK_RATE`) del módulo `js/bcv.js` de 771 a 772,54 Bs/$, según la tasa oficial publicada por el BCV (Fecha Valor 17/08/2026). Este valor solo se usa si la app nunca logró conectarse a las APIs de tasa (dolarapi/pydolarve) ni tiene caché guardado.
- Se agregó la posibilidad de **fijar la tasa manualmente**: en el widget de tasa BCV (topbar del admin) ahora hay un botón ✏️ que abre un cuadro para ingresar el valor a mano (`BCV.setRate` / `BCV.promptSetRate`). Al fijarla queda "congelada" (se muestra la etiqueta ✍️ manual) y el auto-refresh cada hora ya no la sobrescribe. El botón 🔄 vuelve a modo automático y refresca desde las APIs.
- De paso se corrigió un bug: el refresco automático programado (`setInterval`) le pasaba por error su propio timestamp interno a la función `refresh`, lo que habría forzado el modo automático cada hora sin querer y anulado la tasa manual. Ya usa un wrapper que llama a `refresh()` sin argumentos.

Archivos: `js/admin.js`, `js/bcv.js`.

**Nota:** el monto en Bs en pantallas internas (lista de pedidos, detalle de pedido, reportes de finanzas, tarjetas del menú, pantalla de cobro) ya existía antes de este cambio; solo faltaba en los dos tickets impresos, que es lo que se agregó aquí.

---

# Cambios realizados — 14 de agosto de 2026

Resumen de las modificaciones hechas en el panel de **Administración** (`admin.html`) y la app de **Mesero** (`waiter.html`). La app de cliente (`QuickBite Native/`) no se tocó porque no está en uso.

---

## Revisión final antes de publicar (build y Firebase)

Se revisó si todo lo agregado en esta sesión funciona de punta a punta y si subirlo a Firebase Hosting daría algún error esperado.

- Se encontró y corrigió un bug real: el botón **"🖨️ Normal"** del header del Mesero (para cambiar el modo de impresión) llamaba a una función que nunca había quedado registrada como global — iba a fallar al tocarlo. Ya está corregido en `js/waiter.js`.
- Se confirmó que `vite.config.js` solo empaqueta `admin.html` y `waiter.html` (correcto, es justo lo que se modificó) y que los archivos nuevos (`js/bcv.js`, `js/rawbt.js`) se importan como módulos normales — no requieren tocar `firebase.json` ni ninguna configuración adicional para el build o el despliegue.
- No se agregó ninguna consulta compuesta a Firestore, así que no debería aparecer el típico error de "falta crear un índice" al desplegar.
- **Punto pendiente de verificar en el proyecto real (no se puede comprobar desde aquí):** no existe un archivo `firestore.rules` en el repositorio. Si las reglas de seguridad de tu proyecto de Firebase son restrictivas, las dos colecciones nuevas (`insumos` e `inventory_stock`) podrían fallar silenciosamente al sincronizar a la nube (seguirían funcionando localmente, pero no se verían en otro dispositivo). **Recomendación:** después de desplegar, entra a Inventario, agrega o edita un insumo, recarga la página y confirma que el dato sigue ahí. Si desaparece al recargar, hay que ajustar las reglas de Firestore.

---

## Impresión en impresora térmica Bluetooth de 58mm

**Síntoma reportado:** al imprimir cualquier ticket, solo salía un pedacito diminuto e ilegible en una esquina y el resto del rollo se imprimía en negro.

**Causa:** ninguno de los tickets declaraba el tamaño de página (`@page`). Sin eso, el navegador arma la impresión asumiendo una hoja tamaño Carta/A4 completa (mucho más grande que el rollo), con el ticket real ocupando solo una esquina pequeña de esa hoja. La app de impresión Bluetooth luego comprime esa hoja gigante para que quepa en el rollo de 58mm, y ahí es donde todo sale minúsculo y el resto queda en negro. Además, el ancho y los tamaños de letra de los tickets estaban pensados para papel de 80mm, no de 58mm.

**Corrección aplicada:**
- Se agregó `@page { size: 58mm auto; margin: 0; }` en los tres tickets que se imprimen (comanda desde Pedidos/Dashboard en el admin, y los dos tickets del Mesero: cliente/caja y cocina). Esto obliga al navegador a imprimir exactamente al ancho del rollo, sin hoja de fondo tamaño Carta/A4.
- Se ajustó el ancho del contenido de 80mm a 58mm (con margen interno para que no se corte el texto en los bordes del rollo).
- Se redujeron los tamaños de letra para que el texto quede legible y ordenado en el ancho más angosto de 58mm.

Archivos: `js/admin.js` (ticket de comanda), `js/waiter.js` (ticket de cliente/caja y de cocina), `css/waiter.css` (regla `@media print` que usa el Mesero).

⚠️ Si tu impresora resulta ser de 80mm y no de 58mm (o si en el futuro usas ambos tamaños), avísame y dejo el ancho configurable desde Ajustes para que puedas elegir entre 58mm y 80mm sin tener que tocar el código.

---

## Se quitó la tarjeta "Clientes Registrados" del Dashboard

Se eliminó del Dashboard la tarjeta **"👥 Clientes Registrados"** (mostraba siempre "0" porque ese apartado de usuarios/clientes no se está usando). Archivo: `js/admin.js`.

---

## Gráficos del Dashboard que "se recargan" cada rato

**Síntoma reportado:** los gráficos "Ventas Últimos 7 Días" y "Productos Más Vendidos" se veían recargar/rellenar solos a cada rato.

**Causa:** el Dashboard se auto-actualiza cada 30 segundos, y cada vez que eso pasa, el gráfico se vuelve a dibujar desde cero — por defecto, Chart.js anima las barras/dona creciendo desde 0 cada vez que se redibuja, dando esa sensación de "recarga" aunque los datos no hayan cambiado.

**Corrección (`js/admin.js`):** se desactivó esa animación de relleno en ambos gráficos. Ahora se actualizan en silencio cada 30 segundos, sin el efecto visual de "recarga".

---

## Ventanas de "editar" feas (prompt del navegador) → modal bonito

**Síntoma reportado:** al editar el nombre de un insumo en Inventario, salía la ventanita gris fea y sin estilo del navegador (arriba a la izquierda), en vez de un modal como el resto del panel.

**Corrección (`js/admin.js`):** se creó un modal reutilizable (`adminPrompt`), con el mismo estilo que ya usan las ventanas de confirmación ("¿Eliminar producto?", etc.). Se reemplazó en los 4 lugares del panel que todavía usaban la ventanita fea del navegador:
- ✏️ Editar nombre de un insumo (Inventario)
- + Agregar nuevo insumo (Inventario)
- 📦 Restock de stock de un producto (Menú)
- ⭐ Ajustar puntos de un usuario (Usuarios)

Ahora los cuatro se ven como un modal normal del panel, con ícono, campo de texto centrado y botones "Aceptar/Cancelar" — y también funcionan con la tecla Enter.

---

## Botón de WhatsApp en Gestión de Pedidos (no hacía nada)

**Diagnóstico:** el botón verde 💬 de cada pedido llamaba a una función (`notifyWhatsApp`) que nunca había sido programada — no existía en ningún archivo del proyecto. Por eso no pasaba nada al presionarlo.

**Ya implementado (`js/admin.js`):** al presionarlo ahora se abre WhatsApp (la app si estás en celular, o WhatsApp Web si estás en PC) con un chat ya armado hacia el teléfono del cliente del pedido, con un mensaje redactado automáticamente que incluye: nombre del cliente, número de pedido, estado actual, los productos, el total en $ y en Bs. Solo falta presionar "Enviar" dentro de WhatsApp.

⚠️ Importante: no existe manera de enviarlo 100% automático sin que tú confirmes el envío, salvo que se contrate la API oficial de WhatsApp Business (de pago, requiere aprobación de Meta y una cuenta de negocio verificada) — para un negocio de tu tamaño, lo normal es este método directo y gratuito.

Si el pedido no tiene un teléfono guardado, el botón te avisa con un mensaje en vez de abrir WhatsApp con un número vacío.

**Ajuste para PC:** ahora el botón intenta abrir primero la **app de escritorio de WhatsApp** (si la tienes instalada en la PC) con el mensaje ya escrito en el chat del cliente. Si no la tienes instalada, después de un segundo abre **WhatsApp Web** en el navegador como respaldo automático, también con el mensaje listo. En ambos casos solo te falta presionar "Enviar".

## Gestión de Pedidos: ¿hay límite de 30 pedidos?

Se revisó el código y **no existe ningún límite de 30 pedidos** (ni en la lista de "Pedidos Activos" del Dashboard ni en la tabla completa de "Pedidos"). Ambos muestran todos los pedidos que tengas, sin tope — puedes tener cientos si hace falta. Lo único limitado a propósito es la lista de "pedidos recientes finalizados" en el Dashboard, que solo muestra los últimos 5 (entregados/cancelados) como vista rápida — pero eso es solo un resumen; todos los pedidos siguen completos y visibles en la pestaña "Pedidos".

---

## Modal "Seleccionar Mesa" desbordado (PC y tablet)

**Síntoma reportado:** al pasar de 9 a 20 mesas, el cuadro de selección de mesa creció tanto que ya no cabía en la pantalla — se veía el título cortado arriba y el botón "Confirmar Mesa" cortado abajo, tanto en PC como en tablet.

**Causa:** el cuadro no tenía límite de altura ni scroll interno, así que simplemente se salía de la ventana al agregar más mesas.

**Corrección (`css/waiter.css`):** ahora el título y el botón "Confirmar Mesa" quedan siempre fijos y visibles, y solo la cuadrícula de mesas del medio se desplaza con scroll si no caben todas en pantalla. Además, en tablet (pantallas ≥700px) el cuadro se ensancha y muestra 4 mesas por fila en vez de 3, para que quepan más de un vistazo y haya menos que desplazar.

---

## Finanzas: ver días anteriores (rango de fechas personalizado)

Se agregó una cuarta opción al selector de período: **"📅 Días anteriores"**. Al elegirla, aparecen dos campos de fecha (Desde / Hasta) para consultar Ingresos, Gastos y Ganancia Neta de cualquier día pasado o rango de fechas — por ejemplo, ver cuánto ganaste el 5 de agosto, o del 1 al 10 de agosto. Si solo llenas "Desde", te muestra ese día específico. El título de las tarjetas cambia para mostrar la fecha o el rango elegido.

## Finanzas: selector de período (Hoy / Semana / Mes)

Se agregó un botón de tres opciones arriba de las tarjetas de Finanzas: **Hoy**, **Semana**, **Mes**. Al elegir una, las tarjetas de Ingresos, Gastos, Ganancia Neta y Ventas por Método cambian todas juntas a mostrar los números de ese período (antes "Ganancia Neta" solo mostraba el total del mes, sin poder verla por día o semana). También se agregó el equivalente en bolívares (Bs) debajo de Ingresos y Gastos. La preferencia de qué período ver queda guardada en este dispositivo, así que la próxima vez que abras Finanzas recuerda tu última selección.

Recordatorio importante (no es un cambio de hoy, pero vale repetirlo): "Gastos" solo cuenta lo que registras manualmente en el historial de gastos — no resta automáticamente el costo de los ingredientes de cada venta. Si no registras tus compras de insumos ahí, la Ganancia Neta que ves va a estar inflada.

---

## Impresión directa con RawBT (sin diálogo, sin PDF)

Para tu impresora **YHD-5808L** (Bluetooth clásico, ESC/POS) se agregó un modo de impresión que envía el ticket directo a la impresora ya emparejada, sin mostrar el cuadro de diálogo de impresión del sistema y sin generar ningún PDF.

**Requisito en el dispositivo Android:** tener instalada la app gratuita **RawBT** (Play Store) y la YHD-5808L ya emparejada por Bluetooth, con el papel configurado en 58mm dentro de RawBT.

**Cómo activarlo:**
- **Admin:** Configuración → sección "🖨️ Impresión de Tickets (este dispositivo)" → elegir "🖨️📶 RawBT directo (sin PDF)".
- **Mesero:** botón "🖨️ Normal" en la parte superior del header — un toque lo cambia a "🖨️📶 RawBT" y viceversa.

Esta preferencia se guarda **por dispositivo/navegador** (no se sincroniza entre tablet y PC), así que cada equipo puede tener su propio modo según lo que tenga instalado.

**Qué se imprime así:** el ticket de comanda del admin (Pedidos y Mapa de Mesas), y los dos tickets del Mesero (Caja/Cliente y Cocina) — incluyendo el que se dispara automáticamente al confirmar un pedido en el Mesero.

**Nuevo archivo:** `js/rawbt.js` — construye el texto del ticket (ajustado a 32 caracteres de ancho, el estándar de una térmica de 58mm) y lo envía con el enlace especial `rawbt:base64,...`, que Android reconoce y abre directo en RawBT.

Si algún día cambias a una impresora más avanzada con Bluetooth de baja energía (BLE), como la Epson TM-P20, se puede integrar impresión aún más directa sin depender de RawBT — avísame cuando la tengas.

---

## Revisión de estabilidad (todo lo agregado en esta sesión)

Se revisó línea por línea cada archivo tocado (HTML, CSS y JS) buscando errores de sintaxis, funciones no conectadas, IDs duplicados y casos límite. Se probaron en vivo las dos fuentes de la tasa BCV. Se encontraron y corrigieron dos fallas reales:

1. **Fecha "de hoy" mal calculada en Inventario.** La función que determina la fecha actual usaba hora UTC en vez de hora de Venezuela. Entre las 8pm y la medianoche (hora local), el sistema hubiera mostrado por error la fecha del día siguiente al abrir Inventario. Corregido para usar siempre la fecha local del navegador.
2. **Valor de emergencia de la tasa BCV desactualizado.** Si algún día fallaran ambas fuentes de la tasa (dolarapi.com y pydolarve.org) y tampoco hubiera ninguna tasa guardada previamente (por ejemplo, la primerísima vez que se abre la app y sin internet), el sistema iba a mostrar 40 Bs/$ por defecto — un valor muy viejo. Se actualizó a una referencia más realista (~771 Bs/$, agosto 2026) para que nunca se vea un precio absurdo. En condiciones normales esto casi nunca se usa: la fuente principal (dolarapi.com) respondió correctamente en las pruebas.

Todo lo demás se verificó y está en orden: no hay funciones de botones "colgadas" (sin código detrás), no hay IDs de HTML duplicados, los nuevos `<div>`/`<table>` cierran correctamente, y el borrado de pedidos, el arrastre de inventario y la conversión a bolívares manejan bien los casos con valor `0` (por ejemplo, "Terminé: 0" no se confunde con "vacío").

**Una limitación a tener en cuenta** (no es un bug nuevo, es cómo funciona toda la app): si dos personas editan el inventario o los pedidos **exactamente al mismo tiempo desde dos dispositivos distintos**, puede ganar el último que guarde (como ya pasa en el resto del sistema con pedidos y ajustes). Para el uso normal de un solo local con un panel de admin, esto no debería notarse.

---

## Actualización del mismo día

### Ticket con la palabra "QuickBite"
En el ticket de comanda que se imprime desde **Pedidos → 🖨️** (`printReceipt` en `js/admin.js`) el encabezado decía "⚡ QUICKBITE ⚡". Se cambió a **"⚡ BOCADOS ⚡"**, igual que el resto de los tickets (el de Mesero ya usaba el nombre del negocio configurado en Ajustes). También se corrigió el nombre por defecto que aparece en el campo "Nombre Comercial de la App" dentro de Personalización, que decía "QuickBite" y ahora dice "Bocados Burguers".

### Reinicio de la numeración de pedidos (BCDS-0001)
Se agregó un botón en **Configuración → Acciones de Sistema → "🔢 Reiniciar numeración"**. Al presionarlo, el contador interno vuelve a cero, así que el próximo pedido que se cree (desde POS, Mesero o la app) se llamará **BCDS-0001** y sigue contando desde ahí.

No fue posible reiniciar el contador directamente desde aquí porque ese número vive en el `localStorage`/Firestore de tu propio navegador, no en los archivos del proyecto — por eso se dejó el botón para que lo actives tú con un clic cuando quieras arrancar de nuevo (por ejemplo al abrir el negocio o iniciar un nuevo mes).

⚠️ Nota: reiniciar la numeración **no borra** los pedidos ya existentes. Si tienes pedidos históricos con el número BCDS-0001 en adelante, el nuevo BCDS-0001 convivirá con ellos (mismo número, pedidos distintos). Si quieres evitar esa duplicidad, usa primero "🗑️ Limpiar Todo" para borrar el historial, o dime y lo ajustamos para que numere distinto por fecha.

### Inventario rediseñado: insumos con arrastre día a día

La sección "Inventario" ya no usa los productos del menú — ahora tiene su propia lista de **insumos** (materia prima), separada del catálogo, precargada con:

Pollo 1x 150gr, Carne, Lomito, Crispy 1x 200gr, Chuleta, Mechada, Salchichas, Polacas, Cheddar, Arepas, Patacones, Huevos, Krummer, Papas congeladas, Nestea, Pan taco, Pan Premium, Pan papa, Pan perro, Mayonesa, Ketchup, Mostaza.

Puedes agregar, editar o eliminar insumos desde el botón "+ Nuevo Insumo" y el lápiz ✏️ junto a cada nombre.

Cada insumo se cuenta día por día con 3 campos, encadenados con el día anterior:
- **Comencé**: se autocompleta con el "Terminé" que dejaste el día anterior. Solo la primera vez (cuando no hay historial previo) lo escribes tú.
- **Agregué**: lo que compraste/repusiste ese día (tú lo escribes, 0 por defecto).
- **Disponible** (Comencé + Agregué): se calcula solo, como referencia.
- **Terminé**: lo que te quedó al cerrar el día (tú lo escribes).

Ejemplo con pan: día 1 escribes Comencé=10 (primera vez, manual), Agregué=0, Terminé=5. Día 2, el sistema ya te muestra Comencé=5 automáticamente; si compraste 8 panes más ese día pones Agregué=8 (Disponible=13), y al cerrar escribes tu Terminé del día 2. Así se mantiene la cadena sin que tengas que volver a escribir el arrastre.

Esto vive en dos colecciones nuevas: `insumos` (la lista) y `inventory_stock` (el conteo por día e insumo), ambas sincronizadas con Firestore igual que el resto de los datos.

---

## 1. Revisión de persistencia de la base de datos

**Diagnóstico:** los pedidos y ventas se guardan en `localStorage` (por dispositivo) y se sincronizan en tiempo real con Firestore. No existe ningún borrado automático nocturno: el único "reinicio" es manual (botón "🔄 Reiniciar día" en Menú, que solo pone `soldToday = 0`, no toca los pedidos). Las ventas de días anteriores quedan guardadas indefinidamente salvo que se eliminen manualmente. No se requirió ningún cambio aquí — la base de datos funciona correctamente para conservar el historial.

Como parte de esta revisión sí se encontró y corrigió el problema real de pérdida de datos: la eliminación de pedidos no quedaba confirmada de forma confiable (ver punto 5).

---

## 2. Tasa BCV automática

- **Archivo nuevo:** `js/bcv.js`.
- Consulta la tasa oficial del dólar (BCV) desde `ve.dolarapi.com` (fuente principal) con respaldo en `pydolarve.org` si la primera falla.
- Se actualiza sola cada 1 hora, y también se puede forzar con el botón 🔄 del widget.
- Guarda la última tasa conocida en `localStorage` para seguir funcionando sin internet (muestra "sin conexión" si no hay dato reciente).
- Se agregó un widget **"💵 BCV: xx,xx Bs/$"** en la parte superior tanto del panel de Administración como de la app de Mesero.

## 3. Precios en $ y en Bs

- Se añadió una utilidad `BCV.formatBs(monto)` que convierte cualquier precio en dólares a bolívares según la tasa del día.
- Se muestra el equivalente en Bs (en texto gris pequeño debajo o al lado del precio en $) en:
  - **Mesero:** tarjetas de producto, modal de producto, extras/modificadores, botón "Agregar al pedido", carrito (ítems y total), recibo impreso.
  - **Admin:** tarjetas del Menú, catálogo del POS y total a cobrar del POS, tabla de Pedidos, resumen "Vendido en esta fecha", detalle de un pedido.
- Los montos en $ originales se mantienen intactos; el Bs es solo informativo.

## 4. Separación de Menú e Inventario

- El ítem del menú lateral **"Menú & Inventario"** ahora es solo **"Menú"** (catálogo de productos: nombre, precio, categoría, activar/desactivar).
- Se creó una sección nueva **"📦 Inventario"**, independiente de las ventas del sistema y del catálogo de productos.
- ⚠️ El diseño final de esta sección (insumos con arrastre día a día: Comencé / Agregué / Terminé) quedó definido más abajo, en **"Inventario rediseñado: insumos con arrastre día a día"** — ese es el comportamiento vigente. La primera versión (Cantidad Inicial / Cantidad Final por producto de menú, colección `inventory_counts`) fue reemplazada por completo y ya no existe en el código.

## 5. Corrección: los pedidos eliminados ya no reaparecen

**Causa del problema:** al borrar un pedido, la app lo quitaba de la pantalla al instante, pero el borrado en Firestore se disparaba en segundo plano sin confirmación. Si esa llamada fallaba (sin señal, error de permisos, etc.), el pedido seguía existiendo en Firestore y, al llegar la siguiente actualización en tiempo real, volvía a aparecer en el panel.

**Solución aplicada (`js/db.js`, `js/firestore-sync.js`, `js/main-admin.js`, `js/main-waiter.js`):**
- Cada vez que se borra un pedido (o cualquier otro registro), se marca localmente como "borrado" (tombstone) antes de intentar el borrado remoto.
- Si el borrado en Firestore falla, la app **reintenta automáticamente** al reconectar/reiniciar (`DB.retryPendingDeletes()`).
- Mientras tanto, cualquier actualización en tiempo real que traiga ese pedido "fantasma" desde Firestore se filtra y se descarta, y se reintenta el borrado en ese mismo momento.
- Resultado: un pedido eliminado no vuelve a aparecer, incluso si hubo un fallo de red al momento de borrarlo.

## 6. Mesas: de 9 a 20

Se actualizó en tres lugares para que tanto Admin como Mesero manejen **20 mesas**:
- `js/admin.js` — mapa de mesas en vivo del Dashboard.
- `js/admin.js` — selector de mesa en el POS.
- `js/waiter.js` — modal de selección de mesa.

---

## Archivos modificados/creados

- **Nuevo:** `js/bcv.js`
- `admin.html`
- `waiter.html`
- `js/admin.js`
- `js/waiter.js`
- `js/db.js`
- `js/firestore-sync.js`
- `js/main-admin.js`
- `js/main-waiter.js`
- `css/admin.css`
- `css/waiter.css`

## Pendiente / recomendaciones para la próxima sesión

- Las credenciales de acceso al panel Admin (`admin` / `123456`) siguen visibles por defecto en `admin.html`. Se recomienda cambiarlas y quitarlas del código.
- No se encontraron reglas de seguridad de Firestore (`firestore.rules`) en el proyecto — vale la pena revisarlas para evitar que alguien acceda a datos de otro negocio cambiando el parámetro `?tenant=` en la URL.
