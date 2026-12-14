# Design System — DONDE DAVID

Sistema visual para pedidos QR, POS, cocina, servicio, delivery y administración. La interfaz usa tema oscuro con acentos gastronómicos cálidos, controles táctiles y estados accesibles. No altera rutas, contratos ni reglas del negocio.

## Tokens canónicos

Los tokens `--dd-*` de `backend/static/css/global.css` son la fuente única. Los nombres históricos se mantienen como alias para migrar hojas de estilo gradualmente; no se deben asignar valores independientes a esos alias.

### Color

| Token | Valor | Uso |
| --- | --- | --- |
| `--dd-color-canvas` | `#0B1220` | Fondo principal |
| `--dd-color-surface` | `#111C2D` | Tarjetas y paneles |
| `--dd-color-surface-raised` | `#1A2940` | Hover y superficie elevada |
| `--dd-color-text-primary` | `#F8FAFC` | Texto principal sobre tema oscuro |
| `--dd-color-text-secondary` | `#B6C2D2` | Texto secundario sobre tema oscuro |
| `--dd-color-text-muted` | `#A8B4C4` | Ayuda y metadatos sobre tema oscuro |
| `--dd-color-text-on-light` | `#111827` | Texto sobre superficies claras |
| `--dd-color-text-on-light-secondary` | `#64748B` | Texto secundario sobre blanco |
| `--dd-color-orange` | `#FF7A00` | CTA; usar texto oscuro |
| `--dd-color-orange-hover` | `#D95F00` | Hover CTA; usar texto oscuro |
| `--dd-color-yellow` | `#F5C451` | Acento y promociones; usar texto oscuro en rellenos |
| `--dd-color-blue` | `#0759B0` | Botón azul con texto blanco |
| `--dd-color-cyan` | `#35D0C0` | Indicadores sobre fondo oscuro |
| `--dd-color-success` | `#22C55E` | Estado positivo; usar texto oscuro en rellenos |
| `--dd-color-danger` | `#FF6B6B` | Estado de error sobre fondo oscuro |
| `--dd-color-danger-surface` | `#B91C1C` | Botón destructivo con texto blanco |

El texto atenuado `#A8B4C4` alcanza **8.91:1** sobre el canvas y **8.14:1** sobre la superficie. Los pares de botones base cumplen AA: texto oscuro sobre naranja **6.79:1**, texto blanco sobre azul **6.85:1**, texto oscuro sobre verde **7.79:1** y blanco sobre rojo oscuro **6.47:1**. Confirmar cualquier nuevo par sobre su superficie real; no comunicar estados únicamente con color.

### Espaciado, radios y profundidad

| Escala | Tokens |
| --- | --- |
| Espaciado | `--dd-space-0`, `--dd-space-1` (4px), `--dd-space-2` (8px), `--dd-space-3` (12px), `--dd-space-4` (16px), `--dd-space-5` (20px), `--dd-space-6` (24px), `--dd-space-8` (32px), `--dd-space-10` (40px), `--dd-space-12` (48px), `--dd-space-16` (64px) |
| Radios | `--dd-radius-xs` (6px), `--dd-radius-sm` (8px), `--dd-radius-md` (12px), `--dd-radius-lg` (16px), `--dd-radius-xl` (24px), `--dd-radius-full` |
| Sombras | `--dd-shadow-sm`, `--dd-shadow-md`, `--dd-shadow-lg`, `--dd-shadow-orange`, `--dd-shadow-blue` |

### Tipografía y movimiento

- UI y encabezados: `--dd-font-sans` / `--dd-font-display` (Plus Jakarta Sans con fallback del sistema).
- Cifras, precios e identificadores: `--dd-font-mono` (JetBrains Mono) y `font-variant-numeric: tabular-nums`.
- Escala fluida con `clamp()`, cuerpo con interlineado mínimo 1.5.
- `--dd-ease-out`, `--dd-duration-fast` (150ms), `--dd-duration-base` (200ms), `--dd-duration-slow` (250ms).
- El modo `prefers-reduced-motion` reduce animaciones y transiciones globalmente.

## Alias de compatibilidad

Se conservan referencias antiguas como alias hacia tokens canónicos:

- Marca: `--brand-orange`, `--brand-orange-dark`, `--brand-yellow`, `--brand-blue`.
- Tema: `--bg-app`, `--bg-surface`, `--bg-card`, `--toon-bg`, `--toon-card`, `--toon-border`.
- Acentos: `--accent-gold`, `--gold-accent`, `--gold-gradient`, `--accent-cyan`, `--cyan-accent`, `--neon-red`, `--neon-green`, `--neon-blue`.
- Texto y controles: `--text-primary`, `--text-secondary`, `--text-muted`, `--text-main`, `--color-primary`, `--color-orange`, `--color-success`, `--color-danger`.
- Escala: `--space-*`, `--radius-*`, `--shadow-*` y `--transition-*`.

Los valores específicos para superficies claras (`--color-text`, `--color-text-secondary`, `--color-surface`) se mantienen para pantallas o formularios claros. En `body.toon-theme` y `body.pos-body`, los aliases de texto se ajustan a los pares de tema oscuro.

## Componentes y responsive

- **Iconografía:** Lucide 0.468.0 como biblioteca SVG estándar en la portada, navegación compartida, acceso de personal, Cliente, Caja, Cocina/KDS, Meseros, Delivery, Gerencia y Administración. Los iconos decorativos llevan `aria-hidden="true"`; categorías con iconos antiguos se asignan a nombres Lucide conocidos y usan `utensils` como alternativa. Los emojis provenientes de contenido ingresado por usuarios se conservan como texto.
- **Acciones:** naranja para CTA, azul oscuro para acción secundaria, rojo oscuro para acciones destructivas; alto mínimo táctil de 44px.
- **Tarjetas, tablas y formularios:** bordes sutiles, foco `:focus-visible` y superficies semánticas. En móvil, tablas densas conservan desplazamiento horizontal o se presentan como elementos apilados.
- **Estados:** icono o etiqueta textual además del color para pendiente, preparación, listo, error y urgencia.
- **Navegación:** drawer o navegación adaptada al rol; navegación inferior donde corresponda.
- **Breakpoints de verificación manual:** 360px (móvil), 768px (tablet) y 1280px (escritorio).
- **Motion:** transiciones breves y `prefers-reduced-motion`; evitar animación que distraiga de la operación.
- **Conexión y datos:** el estado de conexión refleja el WebSocket compartido, con reconexión gradual y estados distintos para falta de conexión, sesión no autorizada y conexión activa. El panel administrativo comunica carga, actualización, datos posiblemente desactualizados y error; si falla una actualización, conserva las últimas métricas válidas y ofrece reintento.
- **Acceso de personal:** `login-story` reproduce tres clips locales en secuencia, sin audio, pausa cuando la pestaña queda oculta y muestra el póster cuando el usuario prefiere movimiento reducido o el video no está disponible. Los videos no se precargan en el Service Worker para evitar una descarga inicial de varios megabytes.
- **Dependencias estáticas:** Lucide, Driver.js, Leaflet, HTML5 QR Code y las tipografías se sirven desde `backend/static/vendor/` y `backend/static/fonts/`; sus licencias acompañan los archivos. Los mapas pueden requerir red para descargar sus mosaicos.
- **PWA y actualización:** cada cambio de estáticos incrementa la versión del cache del Service Worker. Se conserva Network-First para HTML/CSS/JS y Cache-First para otros activos; la precarga solo incluye archivos existentes y no se amplía a videos grandes.
- **Renderizado seguro:** texto de usuario por `textContent` o escapado antes de insertarlo en HTML. Evitar nuevos `onclick` y estilos inline; los componentes nuevos de la portada y módulos delegan acciones desde atributos `data-*`.
- **Cocina y Meseros:** las acciones dinámicas usan delegación de eventos mediante `data-kds-action` y `data-mesero-action`; los detalles visuales de pedidos se definen en sus hojas CSS.
- **Administración:** acciones estáticas y dinámicas usan `data-admin-action` con delegación; los estilos de plantillas se mantienen en `css/pages/admin-index.css` y los iconos Lucide se procesan al cargar o actualizar contenido.
- **Navegación compartida:** `appShell.js` usa `data-shell-action` y `data-shell-call` con lista permitida; los estilos del drawer están en `toon-theme.css`.
- **Delivery y Gerencia:** acciones usan `data-delivery-action` y `data-manager-action`; tarjetas, estados e iconos se renderizan desde sus hojas CSS y Lucide.
- **Portada:** promociones, productos, publicaciones y reseñas usan clases de `css/pages/index.css`; los datos de reseñas se escapan antes de interpolarse y las acciones se enlazan mediante navegación semántica o delegación.
- **Acceso de personal:** comparte el canvas navy, las superficies elevadas y los acentos naranja/amarillo del sistema; en tablet y móvil se apila y conserva controles táctiles accesibles.
- **Inicio de sesión de clientes:** el modal de autenticación comparte el marco oscuro, la historia visual con overlay, los campos de alto contraste, el CTA naranja y el foco accesible del acceso de personal; mantiene el acceso, registro y contratos actuales.
- **QR de mesas:** los códigos QR abren el menú con el número de la mesa seleccionada. La administración verifica la URL codificada, muestra una tarjeta de marca con el número visible y ofrece impresión del QR con logo e instrucciones.
- **Categorías y medios:** las categorías se pueden editar y reutilizar imágenes guardadas en la biblioteca de contenido del servidor; la galería pagina sus resultados y no incluye capturas de Pago Móvil.
- **Checkout del cliente:** un QR abre el menú de inicio aunque exista una pantalla anterior guardada; las mesas en limpieza se rechazan antes del envío y el servidor vuelve a validar. La secuencia simplificada es carrito → modalidad/datos → revisión y pago/confirmación en una sola pantalla → seguimiento. Sin QR, primero se elige claramente mesa, recoger o domicilio; con QR se pasa directo a la mesa. «Cuenta abierta» oculta las opciones de pago, confirma desde la misma pantalla y envía a cocina; Efectivo/POS esperan a Caja, y Pago Móvil espera validación manual antes de cocina. La bienvenida es un aviso no bloqueante y se omite al entrar desde un QR; las guías interactivas quedan disponibles a petición del cliente, sin interrumpir automáticamente el pedido. Los cambios de modalidad, propina y cupón actualizan solo importes; la búsqueda se agrupa durante la escritura y las tarjetas fuera de pantalla usan renderizado diferido.
- **Propinas en Cliente y Caja:** monto fijo editable en USD; los importes sugeridos son atajos y no porcentajes. Caja usa $1, $2 y $5, y conserva `propina` como importe monetario en el payload existente.
- **Caja y mesas:** las pestañas principales de Caja forman una franja horizontal táctil con scroll, incluida la vista de pagos verificados. El selector del POS rápido solo ofrece mesas en estado `LIBRE`; el servidor valida de nuevo la disponibilidad antes de crear el pedido. La franja de estados permite distinguir mesas ocupadas, reservadas y en limpieza.
- **Registro de pagos:** Caja cuenta con un informe paginado y filtrable por fecha de pagos aprobados de Pago Móvil y Punto de Venta. Presenta el equivalente USD y el monto original cobrado; Pago Móvil incluye referencia, banco y enlace a comprobante cuando existe. Los pagos mixtos aparecen desglosados por método.
- **Indicador de tasa:** Administración elige USD o EUR para el indicador global de encabezado. La preferencia cambia únicamente la tasa y el símbolo mostrados; no modifica la moneda base ni los contratos de cobro USD/VES. La tasa USD permanece disponible para cálculos de cobro aunque el encabezado muestre EUR.
- **Ticket POS:** organiza modalidad, cliente y referencia antes de los productos; concentra el resumen, propina editable, método de pago, moneda y cobro en el bloque final. Se conservan IDs, acciones delegadas y campos requeridos por los flujos actuales.
- **Caja:** el ticket separa el área de pedido desplazable del bloque de cobro. En escritorio reparte modalidades, referencia y líneas para que el detalle no quede oculto; en tablet agrupa el pago y en móvil vuelve a una columna. Las categorías táctiles y las pestañas de vista POS son rieles horizontales; las categorías se desplazan con la página, no quedan sticky.
- **Caja POS:** el menú de productos puede minimizarse para expandir el ticket a todo el ancho; desde el encabezado del ticket puede volver a abrirse sin perder los filtros ni la categoría activa.
- **Cliente:** la búsqueda, los filtros rápidos y las categorías se disponen en filas independientes; el bloque sube con la página y solo las filas con contenido excedente se desplazan horizontalmente.
- **Meseros y KDS:** los errores al cargar productos de mesa se muestran en el selector con opción de reintento. El contenedor KDS deja que su layout interno controle las columnas, manteniendo las escalas tipográficas.
- **Combos y KDS:** Administración tiene una sección dedicada para combos de precio global. Cocina muestra una cabecera por combo y mantiene las filas, cantidades y acciones de estado de sus componentes; el título dinámico se escapa antes de renderizar.

## Arquitectura funcional

```mermaid
graph TD
    A[Portada / QR] --> B[App Cliente]
    A --> C[Acceso Personal]
    C --> D[Administración y Gerencia]
    C --> E[Cocina / KDS]
    C --> F[Caja POS]
    C --> G[Meseros]
    C --> H[Delivery]
    B -->|Tiempo real| E
    E --> G
    F --> D
```
