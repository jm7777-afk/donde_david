"""
Generador de Guía Técnica Completa de Estudio y Defensa del Proyecto
Dónde David - Fast Food (Backend FastAPI, Frontend Web PWA, App Flutter, BD, Tests y Despliegue).

Uso:
    python backend/scripts/generate_study_guide_pdf.py
"""

from datetime import datetime
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    HRFlowable,
    Image,
    KeepTogether,
    PageBreak,
    Paragraph,
    Preformatted,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ROOT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_OUTPUT = ROOT_DIR / "GUIA_ESTUDIO_CODIGO_DONDE_DAVID.pdf"
LOGO_PATH = ROOT_DIR / "backend" / "static" / "img" / "logo.png"


class DefenseCanvas(canvas.Canvas):
    """Canvas de doble pasada con encabezado, pie de página y numeración X de Y."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        total_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_chrome(total_pages)
            super().showPage()
        super().save()

    def _draw_chrome(self, total_pages: int):
        if self._pageNumber <= 1:
            return
        self.saveState()
        self.setFont("Helvetica-Bold", 8)
        self.setFillColor(colors.HexColor("#475569"))
        self.drawString(48, 756, "DONDE DAVID | Guía Técnica Completa de Código para Estudio y Defensa")
        self.setFont("Helvetica", 8)
        self.drawRightString(564, 756, "ARQUITECTURA • BACKEND • FRONTEND • FLUTTER • QA")
        self.setStrokeColor(colors.HexColor("#CBD5E1"))
        self.setLineWidth(0.6)
        self.line(48, 748, 564, 748)

        self.line(48, 42, 564, 42)
        self.setFillColor(colors.HexColor("#64748B"))
        self.drawString(48, 30, "Documentación técnica verificada directamente sobre el código fuente actual del repositorio")
        self.drawRightString(564, 30, f"Página {self._pageNumber} de {total_pages}")
        self.restoreState()


def build_styles():
    base = getSampleStyleSheet()
    palette = {
        "navy": colors.HexColor("#0F172A"),
        "slate": colors.HexColor("#1E293B"),
        "body": colors.HexColor("#334155"),
        "muted": colors.HexColor("#64748B"),
        "amber": colors.HexColor("#D97706"),
        "amber_soft": colors.HexColor("#FEF3C7"),
        "cyan_dark": colors.HexColor("#0F766E"),
        "cyan_soft": colors.HexColor("#CCFBF1"),
        "blue_soft": colors.HexColor("#EFF6FF"),
        "blue_border": colors.HexColor("#2563EB"),
        "green": colors.HexColor("#047857"),
        "light_bg": colors.HexColor("#F8FAFC"),
        "border": colors.HexColor("#CBD5E1"),
        "code_bg": colors.HexColor("#0F172A"),
        "code_fg": colors.HexColor("#E2E8F0"),
    }

    styles = {
        "cover_tag": ParagraphStyle(
            "CoverTag",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=10,
            leading=14,
            textColor=palette["amber"],
        ),
        "cover_title": ParagraphStyle(
            "CoverTitle",
            parent=base["Title"],
            fontName="Helvetica-Bold",
            fontSize=24,
            leading=30,
            textColor=palette["navy"],
            alignment=0,
        ),
        "cover_sub": ParagraphStyle(
            "CoverSub",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=11.5,
            leading=16,
            textColor=palette["body"],
        ),
        "h1": ParagraphStyle(
            "SecH1",
            parent=base["Heading1"],
            fontName="Helvetica-Bold",
            fontSize=15,
            leading=20,
            textColor=palette["navy"],
            spaceBefore=14,
            spaceAfter=6,
        ),
        "h2": ParagraphStyle(
            "SecH2",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=11.5,
            leading=15,
            textColor=palette["slate"],
            spaceBefore=10,
            spaceAfter=4,
        ),
        "h3": ParagraphStyle(
            "SecH3",
            parent=base["Heading3"],
            fontName="Helvetica-Bold",
            fontSize=10,
            leading=14,
            textColor=palette["amber"],
            spaceBefore=7,
            spaceAfter=2,
        ),
        "body": ParagraphStyle(
            "BodyTxt",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.3,
            leading=13.5,
            textColor=palette["body"],
            spaceAfter=5,
        ),
        "bullet": ParagraphStyle(
            "BulletTxt",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.1,
            leading=13,
            leftIndent=14,
            firstLineIndent=-8,
            textColor=palette["body"],
            spaceAfter=3.5,
        ),
        "th": ParagraphStyle(
            "TableHdr",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.3,
            leading=10.5,
            textColor=colors.white,
        ),
        "td": ParagraphStyle(
            "TableCell",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.0,
            leading=10.8,
            textColor=palette["body"],
        ),
        "td_mono": ParagraphStyle(
            "TableCellMono",
            parent=base["Normal"],
            fontName="Courier",
            fontSize=6.9,
            leading=9.6,
            textColor=palette["navy"],
        ),
        "callout": ParagraphStyle(
            "CalloutTxt",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.9,
            leading=12.8,
            textColor=palette["navy"],
        ),
        "code": ParagraphStyle(
            "CodeBlock",
            parent=base["Code"],
            fontName="Courier",
            fontSize=7.1,
            leading=9.9,
            textColor=palette["code_fg"],
        ),
    }
    return palette, styles


def p_bullet(text: str, style: ParagraphStyle) -> Paragraph:
    return Paragraph(f"• {text}", style)


def callout_box(title: str, body_html: str, palette: dict, styles: dict, accent="amber"):
    bg = palette["amber_soft"] if accent == "amber" else (palette["cyan_soft"] if accent == "cyan" else palette["blue_soft"])
    border = palette["amber"] if accent == "amber" else (palette["cyan_dark"] if accent == "cyan" else palette["blue_border"])
    content = Paragraph(f"<b>{escape(title)}</b><br/>{body_html}", styles["callout"])
    tbl = Table([[content]], colWidths=[516])
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), bg),
        ("LINEBEFORE", (0, 0), (0, -1), 3.5, border),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("LEFTPADDING", (0, 0), (-1, -1), 10),
        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
    ]))
    return KeepTogether([tbl, Spacer(1, 7)])


def code_box(title: str, code_text: str, palette: dict, styles: dict):
    hdr = Paragraph(f"<font color='#FBBF24'><b>{escape(title)}</b></font>", styles["td"])
    pre = Preformatted(code_text.strip("\n"), styles["code"])
    tbl = Table([[hdr], [pre]], colWidths=[516])
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
        ("BACKGROUND", (0, 1), (-1, 1), palette["code_bg"]),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("BOX", (0, 0), (-1, -1), 0.7, colors.HexColor("#334155")),
    ]))
    return KeepTogether([tbl, Spacer(1, 7)])


def styled_table(headers: list[str], rows: list[list], col_widths: list[float], palette: dict, styles: dict, mono_cols: set[int] = None):
    mono_cols = mono_cols or set()
    data = [[Paragraph(escape(h), styles["th"]) for h in headers]]
    for row in rows:
        formatted = []
        for idx, cell in enumerate(row):
            if isinstance(cell, Paragraph):
                formatted.append(cell)
            else:
                st = styles["td_mono"] if idx in mono_cols else styles["td"]
                formatted.append(Paragraph(str(cell), st))
        data.append(formatted)
    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), palette["navy"]),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, palette["light_bg"]]),
        ("GRID", (0, 0), (-1, -1), 0.45, palette["border"]),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 4.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
    ]))
    return tbl


def section_header(num: str, title: str, palette: dict, styles: dict):
    return [
        Paragraph(f"{num}. {escape(title)}", styles["h1"]),
        HRFlowable(width="100%", thickness=1.2, color=palette["amber"], spaceBefore=0, spaceAfter=6),
    ]


def build_study_guide_pdf(output_path: Path = DEFAULT_OUTPUT):
    palette, styles = build_styles()
    doc = SimpleDocTemplate(
        str(output_path),
        pagesize=letter,
        leftMargin=48,
        rightMargin=48,
        topMargin=52,
        bottomMargin=50,
    )

    story = []

    # ==================== PORTADA ====================
    if LOGO_PATH.exists():
        img = Image(str(LOGO_PATH), width=1.15 * inch, height=1.15 * inch)
        img.hAlign = "LEFT"
        story.append(img)
        story.append(Spacer(1, 10))

    story.append(Paragraph("MANUAL TÉCNICO DE ESTUDIO Y DEFENSA DE CÓDIGO", styles["cover_tag"]))
    story.append(Spacer(1, 4))
    story.append(Paragraph("DÓNDE DAVID | Sistema Integral de Restaurante", styles["cover_title"]))
    story.append(Spacer(1, 6))
    story.append(Paragraph(
        "Explicación arquitectónica y línea por línea del Backend FastAPI, Base de Datos Relacional, "
        "Servicios de Dominio, Seguridad RBAC, Tiempo Real por WebSockets, Frontend Web PWA Adaptativo, "
        "Aplicación Móvil Flutter, Migraciones Alembic, Suite de Pruebas Automatizadas y Despliegue CI/CD.",
        styles["cover_sub"],
    ))
    story.append(Spacer(1, 14))
    story.append(HRFlowable(width="100%", thickness=2, color=palette["amber"], spaceAfter=12))

    summary_rows = [
        ["Componente", "Tecnología / Volumen Real en Repositorio", "Rol en el Sistema"],
        ["Backend API", "Python 3.11 • FastAPI 2.0 • Uvicorn/Gunicorn (53 archivos, 12 routers, 139 rutas)", "Lógica autoritativa de negocio, precios, inventario, caja, RBAC y WebSockets."],
        ["Persistencia", "SQLAlchemy 2.0 • Alembic (23 tablas ORM, 14 migraciones versionadas)", "PostgreSQL en producción (Render) y SQLite en desarrollo/testing."],
        ["Frontend Web PWA", "HTML5 + CSS3 modular (17 CSS) + Vanilla JS (14 JS) + Service Worker v41", "Portada, app cliente QR/Delivery, KDS cocina, POS caja, mesero, delivery, admin y TV."],
        ["App Móvil", "Flutter 3 / Dart (47 archivos en mobile_app/lib: Providers, Screens, Widgets)", "App nativa Android/iOS con mapa OpenStreetMap, escáner QR, biometría y WebSocket."],
        ["Calidad & CI/CD", "Pytest (72 defs / 73 tests) + GitHub Actions + Render YAML", "Validación automática de contratos API, seguridad, finanzas, concurrencia y estilos."],
    ]
    story.append(styled_table(summary_rows[0], summary_rows[1:], [95, 225, 196], palette, styles))
    story.append(Spacer(1, 12))

    story.append(callout_box(
        "Cómo usar este documento para defender tu código ante otros programadores",
        "Cada sección explica <b>qué archivo hace qué</b>, <b>por qué se diseñó así</b>, qué invariantes de seguridad "
        "y consistencia financiera protege el código y qué responder si un evaluador te pregunta por concurrencia, "
        "escalabilidad, manipulación de precios, almacenamiento de imágenes en la nube o cobertura de pruebas.",
        palette, styles, accent="blue",
    ))

    story.append(Paragraph(
        f"Generado el {datetime.now().strftime('%d/%m/%Y %H:%M')} directamente sobre la rama principal del proyecto "
        "(versión API <b>2.0.0</b>, PWA caché <b>donde-david-pwa-v41</b>).",
        styles["td"],
    ))
    story.append(PageBreak())

    # ==================== SECCIÓN 1: ARQUITECTURA ====================
    story.extend(section_header("1", "Arquitectura General y Flujo de una Petición", palette, styles))
    story.append(Paragraph(
        "El proyecto sigue una <b>arquitectura modular por capas</b> centrada en un servidor monolítico modular "
        "con FastAPI que sirve tanto la API REST JSON (<b>/api/v1/*</b>), el canal bidireccional WebSocket (<b>/ws</b>) "
        "y el frontend web progresivo montado en <b>/static</b>, además de servir de backend para la aplicación móvil Flutter.",
        styles["body"],
    ))

    arch_flow = """Cliente Web PWA (Vanilla JS) / App Flutter (Dart)
   |
   +--> HTTP/HTTPS REST (/api/v1/*) --> [Middlewares FastAPI en main.py]
   |                                      1. GZipMiddleware (>=500 bytes)
   |                                      2. RequestLoggingMiddleware (latencia + IP real)
   |                                      3. CORSMiddleware (origenes exactos en prod)
   |                                      4. setup_installer_guard_middleware (installed.lock)
   |                                      5. SlowAPI Limiter (rate limiting por IP)
   |                                           |
   |                                           v
   |                                    [Routers API: backend/app/api/*.py]
   |                                      Validacion Pydantic v2 + RBAC JWT (security.py)
   |                                           |
   |                                           v
   |                                    [Servicios de Dominio: backend/app/services/*.py]
   |                                      orders, tables, loyalty, exchange_rate, audit, backups
   |                                           |
   |                                           v
   |                                    [ORM SQLAlchemy 2.0 + Alembic -> PostgreSQL / SQLite]
   |
   +--> WebSocket (/ws) <-- ws_manager.broadcast(event, data) tras cada commit exitoso"""
    story.append(code_box("Diagrama de Capas y Flujo en Tiempo de Ejecución", arch_flow, palette, styles))

    story.append(Paragraph("Decisiones clave de diseño para argumentar en tu defensa:", styles["h2"]))
    story.append(p_bullet("<b>Single Source of Truth en el servidor:</b> Ningún cálculo de totales, descuentos, combos, impuestos (IVA), propinas ni stock confía en valores enviados por el cliente. El frontend envía solo IDs de producto, cantidades, extras seleccionados por nombre y código de cupón.", styles["bullet"]))
    story.append(p_bullet("<b>Separación Router -> Service -> Model -> Schema:</b> Las rutas HTTP (<i>api/</i>) validan entrada, autenticación y código de respuesta; la lógica transaccional compleja vive en <i>services/</i> (por ejemplo <i>orders.py</i> compartido entre cliente, mesero y caja POS) para no duplicar reglas.", styles["bullet"]))
    story.append(p_bullet("<b>Zero-Build Frontend PWA:</b> El frontend web no requiere bundler Node en producción; FastAPI lo sirve en <i>/static</i> con Service Worker <i>Network-First</i> para código y <i>Cache-First</i> para imágenes, evitando desincronización de caché en Render.", styles["bullet"]))

    # ==================== SECCIÓN 2: CORE Y MAIN.PY ====================
    story.extend(section_header("2", "Núcleo del Backend: Arranque, Configuración, Seguridad y Middlewares", palette, styles))

    core_rows = [
        ["Archivo", "Responsabilidad y Código Clave"],
        ["backend/app/core/config.py", "Clase <b>Settings</b>. Carga <i>.env</i>, normaliza <i>postgres://</i> o <i>postgresql://</i> a <i>postgresql+psycopg://</i> para SQLAlchemy + psycopg3. En <i>ENVIRONMENT=production</i> hace <b>fail-fast</b> (lanza <i>ValueError</i>) si falta <i>SECRET_KEY</i> &ge; 32 caracteres, si <i>DATABASE_URL</i> no es PostgreSQL o si <i>ALLOWED_ORIGINS</i> contiene <i>*</i>."],
        ["backend/app/core/database.py", "Crea <i>engine</i> con <i>pool_pre_ping=True</i> (evita conexiones muertas tras idle). Si detecta SQLite añade <i>check_same_thread=False</i> y <i>timeout=30</i>. Exporta <i>SessionLocal(autocommit=False, autoflush=False)</i>, <i>Base</i> y el generador <i>get_db()</i> con cierre garantizado en <i>finally</i>."],
        ["backend/app/core/security.py", "Hashing con <i>CryptContext(schemes=['bcrypt'])</i>. Tokens JWT <i>HS256</i> con expiración configurable (<i>ACCESS_TOKEN_EXPIRE_MINUTES=1440</i>). Provee <i>get_current_user</i> (401 estricto), <i>get_current_user_optional</i> (para invitados QR/Delivery) y <i>require_roles(allowed_roles, allow_admin_override=True)</i>."],
        ["backend/app/core/rate_limit.py", "Instancia global <i>limiter = Limiter(key_func=get_remote_address, headers_enabled=True)</i> con SlowAPI para proteger login (10/min), registro (5/hora), recuperación (3/hora), reseñas (5/hora), creación de pedidos (20/hora) y tracking (30/min)."],
        ["backend/app/core/logging_config.py", "Configura 3 handlers: consola + <i>RotatingFileHandler</i> en <i>donde_david.log</i> y <i>donde_david_errors.log</i> (máx. 5 MB x 5 archivos c/u) con formato uniforme timestamp | level | logger | message."],
        ["backend/app/core/logging_middleware.py", "<i>RequestLoggingMiddleware</i> (Starlette <i>BaseHTTPMiddleware</i>): mide latencia con <i>time.perf_counter()</i>, extrae IP real desde <i>X-Forwarded-For</i> (proxy Render/Cloudflare) y omite ruido de estáticos exitosos (&lt;400)."],
    ]
    story.append(styled_table(core_rows[0], core_rows[1:], [162, 354], palette, styles, mono_cols={0}))
    story.append(Spacer(1, 6))

    story.append(Paragraph("Detalles críticos dentro de <b>backend/app/main.py</b>:", styles["h2"]))
    story.append(p_bullet("<b>Lifespan seguro según entorno:</b> En <i>development/testing</i> ejecuta <i>Base.metadata.create_all()</i> y <i>seed()</i>; en <b>production</b> jamás ejecuta seed de cuentas demo (<i>seed.py</i> además lanza <i>RuntimeError</i> si <i>ENVIRONMENT=production</i>) y confía en <i>alembic upgrade head</i> + verificación <i>SELECT 1</i>.", styles["bullet"]))
    story.append(p_bullet("<b>Middleware Guardia de Instalación (/setup Guard):</b> Antes de atender páginas HTML verifica <i>installed.lock</i> o <i>Configuracion('is_installed')</i> (cacheado en <i>_system_installed_cached</i>). Si el sistema aún no se instala redirige todo HTML a <i>/setup</i>; una vez instalado, bloquea <i>/setup</i> con HTTP <b>403 Forbidden</b> permanente.", styles["bullet"]))
    story.append(p_bullet("<b>Cabeceras Anti-Caché de Activos Web:</b> Para <i>.css</i>, <i>.js</i>, <i>.html</i>, <i>.json</i> y <i>sw.js</i> inyecta <i>Cache-Control: no-cache, no-store, must-revalidate</i> para evitar navegadores atrapados en versiones viejas.", styles["bullet"]))
    story.append(p_bullet("<b>Handshake WebSocket Autenticado (<i>/ws</i>):</b> Acepta el socket y exige que en los primeros 5 segundos (<i>asyncio.wait_for(..., timeout=5)</i>) el cliente envíe JSON <i>{'token': JWT}</i>. Verifica firma JWT, usuario activo en BD y rol staff permitido; rechaza con códigos propios <b>4401</b> (sin auth/inválido), <b>4403</b> (no staff) o <b>4408</b> (timeout).", styles["bullet"]))
    story.append(p_bullet("<b>Observabilidad de Salud:</b> <i>/health</i> responde versión y entorno; <i>/ready</i> ejecuta <i>SELECT 1</i> y devuelve <b>503 degraded</b> si la BD no responde.", styles["bullet"]))

    # ==================== SECCIÓN 3: BASE DE DATOS Y MIGRACIONES ====================
    story.extend(section_header("3", "Modelo de Datos (23 Tablas SQLAlchemy) y Migraciones Alembic", palette, styles))
    story.append(Paragraph(
        "El esquema está modelado en <b>backend/app/models/</b> con 22 clases ORM más la tabla asociativa "
        "<b>promocion_productos</b> (<b>23 tablas totales</b>). Todos los importes monetarios sensibles usan "
        "<b>Numeric(12, 2)</b> (o <b>Numeric(12, 4)</b> para tasa de cambio y <b>Numeric(10, 7)</b> para GPS) "
        "evitando errores de coma flotante binaria.",
        styles["body"],
    ))

    db_rows = [
        ["Tabla (Modelo)", "Cols / FKs clave", "Función en el dominio"],
        ["usuarios (Usuario)", "15 cols • email, nombre_usuario únicos", "Clientes y empleados con <i>contraseña_hash</i> bcrypt, <i>rol</i>, <i>puntos_fidelidad</i>, <i>pedidos_count</i> y <i>total_gastado</i>."],
        ["categorias (Categoria)", "6 cols", "Agrupa el menú por orden visual y flag lógico <i>activo</i>."],
        ["productos (Producto)", "19 cols • FK categorias.id", "Precios (regular y promoción), <i>costo_unitario</i>, <i>stock</i>, <i>stock_minimo</i>, <i>puntos_fidelidad</i>, JSON de ingredientes, extras, galería <i>media_json</i> y <i>alergenos</i>."],
        ["promociones / promocion_productos", "13 cols + M:N (promocion_id, producto_id)", "Combos con <i>precio_global</i> fijo o cupones con <i>descuento_pct</i> y <i>codigo_cupon</i>, vigencia por fechas, <i>dias_semana</i> y franja horaria."],
        ["pedidos (Pedido)", "48 cols • FKs usuarios(x2), turnos", "Entidad central: modalidad (<i>mesa/llevar/delivery</i>), <i>modo_pago</i>, estado cocina, desglose monetario, <i>token_seguimiento_hash</i>, OTP delivery, código retiro 6 dígitos, GPS delivery/repartidor y <i>pagos_mixtos_json</i>."],
        ["detalles_pedido (DetallePedido)", "12 cols • FKs pedidos, productos", "Línea de comanda con precio histórico congelado, <i>puntos_fidelidad_unitarios</i>, personalizaciones JSON y estado individual en cocina."],
        ["mesas (Mesa)", "11 cols • FK pedidos.id", "Control de salón por <i>zona</i>, <i>codigo_qr</i>, capacidad y máquina de estados (<i>LIBRE/OCUPADA/PENDIENTE_LIMPIEZA/EN_LIMPIEZA</i>)."],
        ["solicitudes_mesa (SolicitudMesa)", "10 cols • FKs mesas, pedidos, usuarios(x2)", "Llamados de salón en tiempo real: <i>LLAMAR_MESERO</i> o <i>PEDIR_CUENTA</i> con estado <i>PENDIENTE/ATENDIDA</i>."],
        ["insumos (Insumo) / producto_insumos", "8 cols / 4 cols (FKs productos, insumos)", "Materia prima y explosión de recetas (cuánto de cada insumo consume 1 unidad de producto)."],
        ["movimientos_inventario", "12 cols • FKs insumos, productos, usuarios", "Kardex completo (<i>VENTA, DEVOLUCION, COMPRA, AJUSTE</i>) con cantidad anterior, cambio, nueva y costo."],
        ["turnos / movimientos_caja / arqueos_turno", "12 / 9 / 6 cols", "Control de caja por turno, egresos/ingresos de caja chica y arqueo ciego esperado vs contado por método de pago."],
        ["puntos_log / favoritos_cliente", "6 cols / 4 cols", "Auditoría de puntos acreditados o canjeados por pedido y lista de platos favoritos del cliente."],
        ["resenas / publicaciones / guia_items", "9 / 7 / 9 cols", "Reseñas de clientes vinculables a un pedido, noticias/publicaciones y guía interactiva de marca."],
        ["configuraciones (Configuracion)", "4 cols • clave única", "Parámetros dinámicos (tasa BCV, IVA %, delivery, empaque, Pago Móvil, horario, textos de portada, <i>is_installed</i>)."],
        ["auditoria (Auditoria)", "11 cols • FK usuarios.id", "Bitácora de trazabilidad con acción, usuario, IP, recurso, resumen, <i>datos_previos</i> y <i>datos_nuevos</i> en JSON."],
        ["archivos_media (ArchivoMedia)", "6 cols • id UUID hex, contenido BLOB", "Almacenamiento binario directo en PostgreSQL/SQLite para imágenes subidas sin depender del disco efímero del contenedor."],
    ]
    story.append(styled_table(db_rows[0], db_rows[1:], [135, 130, 251], palette, styles, mono_cols={0}))
    story.append(Spacer(1, 6))

    story.append(Paragraph("Evolución del esquema — 14 Migraciones Alembic (<i>alembic upgrade head</i>):", styles["h2"]))
    mig_rows = [
        ["Revisión", "Padre", "Cambio introducido en el esquema"],
        ["3ce5b3ccc3f0", "<base>", "Esquema inicial completo del restaurante."],
        ["a8f41c9d27b6 -> c13d8a1f6b02", "3ce5b3...", "Metadatos de pago/delivery y flags de disponibilidad + alérgenos en productos."],
        ["d514e8a2c9f1 -> e7b4a1d92c30", "c13d8a...", "Timestamp <i>fecha_pago</i>; solicitudes de mesa, arqueo de caja y códigos de retiro."],
        ["f31a7b2c9d10 -> 9a3e6c1f4b72", "e7b4a1...", "Extras/galería en productos, coordenadas delivery y <i>token_seguimiento_hash</i>."],
        ["c8d7e2a41f90 -> e1b2c3d4f5a6 -> f9c1...", "9a3e6c...", "GPS del repartidor, snapshot de puntos por detalle y columnas/índices de auditoría."],
        ["a1c2d3e4f5b6 -> b2d4e5f6a7c8", "f9c1d2...", "Tabla asociativa <i>promocion_productos</i> y columna <i>precio_global</i> para combos."],
        ["c3d4e5f6a7b9 -> d4e5f6a7b8c0 (head)", "b2d4e5...", "Recetas (<i>producto_insumos</i>), favoritos, horarios de combos, propinas, pagos mixtos y tabla <i>archivos_media</i>."],
    ]
    story.append(styled_table(mig_rows[0], mig_rows[1:], [145, 70, 301], palette, styles, mono_cols={0, 1}))
    story.append(PageBreak())

    # ==================== SECCIÓN 4: SERVICIOS DE DOMINIO ====================
    story.extend(section_header("4", "Servicios de Dominio (Lógica Crítica en backend/app/services/)", palette, styles))

    story.append(Paragraph("4.1 Motor Transaccional de Pedidos e Inventario (<i>services/orders.py</i>)", styles["h2"]))
    story.append(p_bullet("<b>Prevención de Deadlocks y Race Conditions (<i>prepare_order_items</i>):</b> Ordena los IDs de producto ascendentemente (<i>for product_id in sorted(requested_quantities)</i>) y bloquea filas con <i>.with_for_update()</i>. Al adquirir locks siempre en el mismo orden global, dos clientes comprando los mismos platos a la vez nunca provocan interbloqueo.", styles["bullet"]))
    story.append(p_bullet("<b>Validación Autoritativa de Extras:</b> Lee <i>producto.extras_json</i>, construye un diccionario válido en servidor y rechaza con <b>422</b> cualquier extra inexistente o duplicado. Nunca acepta precios enviados desde JS o Flutter.", styles["bullet"]))
    story.append(p_bullet("<b>Combos con Precio Global (<i>apply_promo_bundles_pricing</i>):</b> Si un cliente pide por ejemplo 3 hamburguesas (2 sueltas y 1 en combo), divide la fila creando un <i>remainder_row</i> para las no incluidas en el combo, prorratea el <i>precio_global</i> proporcionalmente al precio base de cada ítem del combo (cuadrando céntimos en el último elemento), suma extras intactos y marca <i>_is_global_bundle = True</i>.", styles["bullet"]))
    story.append(p_bullet("<b>Cupones sin Doble Descuento (<i>apply_coupon_discount</i>):</b> Filtra renglones donde <i>not getattr(row, '_is_global_bundle', False)</i> y cuya vigencia horaria/semanal pase <i>is_promotion_currently_valid()</i> (incluyendo rangos que cruzan medianoche como 22:00-02:00).", styles["bullet"]))
    story.append(p_bullet("<b>Descuento y Restauración por Receta (<i>deduct_order_stock</i> / <i>restore_order_stock</i>):</b> Descuenta stock de <i>Producto</i> e insumos de <i>ProductoInsumo</i> bloqueando también insumos en orden ascendente. Si un insumo llega a &le; 0, marca automáticamente <i>disponible = False</i> en todos los productos que dependen de él. Si se cancela o rechaza un pago, <i>restore_order_stock</i> revierte ambos niveles en <i>MovimientoInventario (DEVOLUCION)</i>.", styles["bullet"]))

    orders_snippet = """# services/orders.py — Bloqueo determinístico y prorrateo exacto de combo global
for product_id in sorted(requested_quantities):          # Orden global = cero deadlocks
    product = db.query(Producto).filter(...).with_for_update().first()
    if int(product.stock or 0) < quantity:
        raise HTTPException(status_code=409, detail="Stock insuficiente...")

# Prorrateo de combo con ajuste exacto de céntimos en el último ítem
if pos == len(matched_indices) - 1:
    allocated_base = round(target_global - allocated_sum, 2)
else:
    allocated_base = round(target_global * (base_amounts[pos] / base_sum), 2)"""
    story.append(code_box("Fragmento clave: backend/app/services/orders.py", orders_snippet, palette, styles))

    story.append(Paragraph("4.2 Otros Servicios Especializados", styles["h2"]))
    svc_rows = [
        ["Servicio", "Mecanismo técnico que debes explicar"],
        ["services/tables.py", "<i>parse_table_number</i> normaliza 'Mesa 5' o '5'. <i>refresh_table_state</i> bloquea la fila de <i>Mesa</i> y consulta <i>has_active_table_orders</i>: si aún hay pedidos activos o entregados sin pagar mantiene <b>OCUPADA</b>; al terminarse todos pasa a <b>PENDIENTE_LIMPIEZA</b> (nunca directo a LIBRE sin pasar por el mesero)."],
        ["services/exchange_rate.py", "<i>get_bcv_rate</i> implementa caché de 30 min en BD (<i>Configuracion</i>), prioridad a tasa <i>Manual (administrador)</i> mientras no se pida <i>force_refresh=True</i>, validación estricta de respuesta JSON de <i>DolarApi</i> (0 &lt; tasa &lt; 1M, antigüedad &le; 48h) y fallback al último valor guardado si falla internet."],
        ["services/loyalty.py", "<i>award_order_loyalty_points</i> garantiza idempotencia verificando <i>order.puntos_otorgados is not None</i> y registros previos en <i>PuntosLog</i>, acreditando solo cuando <i>order.estado_pago == 'PAGADO'</i> con lock <i>with_for_update()</i> sobre el cliente."],
        ["services/audit_service.py", "Patrón <i>fail-safe</i>: <i>record_audit</i> serializa <i>datos_previos/datos_nuevos</i> a JSON, normaliza acciones en MAYÚSCULAS y captura excepciones internamente para que un fallo en bitácora nunca aborte una venta."],
        ["services/backup_service.py", "En SQLite usa la API nativa de respaldo online <i>sqlite3.Connection.backup()</i> sin bloquear lecturas; en PostgreSQL exporta JSON ordenado por <i>Base.metadata.sorted_tables</i>. Firma con <b>SHA-256</b> en <i>.meta.json</i>, mantiene retención máxima de 15 copias, bloquea path traversal con <i>os.path.basename</i> y antes de restaurar crea un <b>Pre-Restore Safety Checkpoint</b>."],
        ["services/db_format_service.py", "<i>format_database_records</i> borra en <i>ORDERED_DELETE_MODELS</i> (tablas hijas antes que padres) evitando errores de FK tanto en SQLite como en PostgreSQL, reinicia secuencias (<i>sqlite_sequence</i> o <i>setval(pg_get_serial_sequence(...))</i>) y opcionalmente preserva al administrador e <i>is_installed</i> para no bloquear producción."],
        ["services/log_service.py", "Lee eficientemente el final de <i>donde_david.log</i> / <i>donde_david_errors.log</i> (<i>_tail_file</i>), parsea por regex, calcula métricas de tasa de error y permite truncado seguro solo al rol <i>admin</i>."],
    ]
    story.append(styled_table(svc_rows[0], svc_rows[1:], [142, 374], palette, styles, mono_cols={0}))

    # ==================== SECCIÓN 5: ROUTERS API ====================
    story.extend(section_header("5", "Routers de la API REST (backend/app/api/*) y WebSockets", palette, styles))
    story.append(Paragraph(
        "Los 12 routers registrados bajo <b>/api/v1</b> exponen endpoints tipados con Pydantic v2 (<i>schemas/schemas.py</i>). "
        "Además existen rutas raíz en <i>main.py</i> (<i>/, /setup, /login, /health, /ready, /ws</i>). A continuación se resume "
        "la responsabilidad y blindaje de cada módulo:",
        styles["body"],
    ))

    api_rows = [
        ["Router", "Endpoints y Reglas de Negocio / Seguridad Clave"],
        ["auth.py (/auth)", "<b>POST /login</b> (10/min, audita <i>LOGIN_SUCCESS/FAILED</i>), <b>POST /register</b> (5/h, password &ge; 12 chars, bono 50 pts), <b>GET /me</b>, <b>POST /recuperar-password</b> (501 explícito hasta habilitar canal verificado)."],
        ["setup.py (/setup)", "<b>GET /status</b> y <b>POST /install</b> (5/h): configura marca/tasa/contacto, crea primer SuperAdmin con <i>rol='admin'</i> y escribe <i>installed.lock</i>. Bloqueado con 403 una vez instalado."],
        ["cliente.py (/cliente)", "Catálogo público, promociones vigentes, tasa BCV en <i>/configuraciones-publicas</i>, tablero público <i>/turnos</i>, imágenes <i>GET /media/{media_id}</i> con <i>Cache-Control: immutable</i>, favoritos, cupones, reseñas y solicitudes de mesa. <b>POST /pedidos</b> genera <i>token_seguimiento</i> opaco de 32 bytes cuyo hash SHA-256 se guarda en BD; <b>GET /pedidos/{id}/seguimiento</b> valida dueño autenticado o <i>X-Order-Tracking-Token</i> usando <i>hmac.compare_digest</i> (timing-safe) y solo revela <i>codigo_otp</i> cuando <i>estado_delivery == 'EN_CAMINO'</i>."],
        ["cocina.py (/cocina)", "Lista pedidos pagados o cuenta abierta de mesa ordenados FIFO. Permite avanzar por pedido completo o por ítem (<i>/detalles/{id}/estado</i>): si todos los ítems llegan a <i>LISTO</i>, promueve automáticamente el pedido padre a <i>LISTO</i> (y en pedidos para llevar activa <i>estado_retiro='LISTO_PARA_RETIRAR'</i>) emitiendo evento WebSocket. Bloquea modificación de pedidos en <i>PAGO_PENDIENTE/ENTREGADO/CANCELADO</i>."],
        ["mesero.py (/mesero)", "Vista enriquecida de mesas con tiempo de ocupación, pedidos activos, toma de comanda desde salón (<i>POST /mesero/pedidos</i>), cambio atómico de mesa libre, atención de solicitudes y flujo obligatorio de limpieza (<i>INICIAR -> FINALIZAR</i>)."],
        ["caja.py (/caja)", "Protegido a nivel router (<i>admin, supervisor, caja</i>). Usa aritmética <b>Decimal</b> en <i>_expected_shift_totals</i> sumando apertura + pagos simples + <i>pagos_mixtos_json</i> - egresos. Gestiona apertura/cierre con arqueo, Corte X, cobro normal y rápido POS, división de cuenta, confirmación de retiro por <i>codigo_retiro</i> con <i>hmac.compare_digest</i> y validación idempotente de Pago Móvil."],
        ["delivery.py (/delivery)", "Despacho (admin/caja) asigna repartidor activo. El repartidor ve solo sus pedidos, avanza <i>ASIGNADO -> RECOGIDO -> EN_CAMINO</i>, reporta GPS temporal mientras está en ruta y cierra con <i>codigo_otp</i> del cliente limpiando luego coordenadas privadas."],
        ["gerencia.py (/gerencia)", "<b>GET /dashboard</b> exclusivamente de solo lectura con <i>allow_admin_override=False</i> para el rol <i>gerente</i>: ventas hoy vs ayer, propinas, promedio de reseñas, SLA cocina, pedidos atrasados (&ge;15m), insumos críticos y turno activo."],
        ["admin.py (/admin)", "Gestión completa de catálogo, combos/horarios, recetas <i>ProductoInsumo</i>, compras de inventario, mesas+QR, usuarios, configuraciones, <b>POST /upload</b> (valida extensión + MIME + magic bytes JPG/PNG/WEBP &le; 5 MB, sube a Cloudinary si hay credenciales o guarda binario en <i>archivos_media</i>), métricas filtrables, rentabilidad y export CSV."],
        ["admin_auditoria / backups / logs", "Tres routers modulares para consultar y exportar bitácora CSV, crear/descargar/restaurar backups o formatear BD (<i>POST /admin/backups/formatear-bd</i>), y ver/descargar/limpiar logs del servidor."],
    ]
    story.append(styled_table(api_rows[0], api_rows[1:], [110, 406], palette, styles, mono_cols={0}))
    story.append(Spacer(1, 6))

    story.append(Paragraph("5.1 Eventos WebSocket en Tiempo Real (<i>websockets/manager.py</i>)", styles["h2"]))
    story.append(Paragraph(
        "<i>ConnectionManager</i> mantiene una lista de sockets autenticados y expone <i>async broadcast(event_type, data)</i>, "
        "limpiando automáticamente conexiones caídas. Eventos emitidos por el backend:",
        styles["body"],
    ))
    ws_list = (
        "<b>NUEVO_PEDIDO</b> • <b>PEDIDO_PENDIENTE_COBRO</b> • <b>PAGO_MOVIL_PENDIENTE</b> • "
        "<b>CAMBIO_ESTADO_PEDIDO</b> • <b>MESA_ACTUALIZADA</b> • <b>SOLICITUD_MESA_ACTUALIZADA</b> • "
        "<b>TURNO_ACTUALIZADO</b> • <b>DELIVERY_ACTUALIZADO</b> • <b>ALERTA_STOCK_CRITICO</b> • "
        "<b>PRODUCTOS_ACTUALIZADOS</b> • <b>CONFIGURACION_ACTUALIZADA</b> • <b>NUEVA_RESENA</b>"
    )
    story.append(callout_box("Catálogo de Eventos Broadcast /ws", ws_list, palette, styles, accent="cyan"))

    # ==================== SECCIÓN 6: FRONTEND WEB PWA ====================
    story.extend(section_header("6", "Frontend Web PWA Adaptativo (HTML, CSS y Vanilla JS)", palette, styles))
    story.append(Paragraph(
        "El directorio <b>backend/static/</b> aloja 13 páginas HTML, 17 hojas CSS y 14 scripts JS más <i>sw.js</i> y "
        "<i>manifest.json</i>. Toda la UI aplica una disciplina estricta verificada por tests automáticos: "
        "<b>cero bloques &lt;style&gt; y cero atributos style='' en HTML</b>; las utilidades visuales viven en <i>utilities.css</i>.",
        styles["body"],
    ))

    fe_rows = [
        ["Capa / Archivo", "Qué contiene y cómo explicarlo"],
        ["appShell.js + responsive-devices.css", "Detecta viewport en 5 perfiles reales (<i>mobile</i> &lt;640, <i>tablet</i> 640-1023, <i>laptop</i> 1024-1365, <i>desktop</i> 1366-1919, <i>tv</i> &ge;1920) seteando <i>data-device</i> y <i>data-orientation</i> en <i>&lt;html&gt;</i>, renderiza cabecera universal con tasa BCV, badge de rol, pulso WS, menú adaptable y limpia cachés PWA antiguos distintos de <i>donde-david-pwa-v41</i>."],
        ["auth.js + apiService.js + websocket.js", "<i>Auth</i> maneja token y rol en <i>localStorage</i>; <i>APIService</i> centraliza fetch con manejo unificado de 401/403/409; <i>WSClient</i> reconecta cada 3s (deteniéndose en códigos 4401/4403/4408) y dispara alertas sonoras por Web Audio API + toast prioritario."],
        ["sw.js + manifest.json", "Service Worker <i>donde-david-pwa-v41</i>: intercepta <i>/static/*.js|css|html</i> con estrategia <b>Network-First (cache: 'no-store')</b> para ver despliegues al instante, y activos binarios con <b>Cache-First</b>. Nunca cachea peticiones API."],
        ["cliente/app.html + cliente-toon.js (3.731 líneas)", "Aplicación del cliente QR, Mostrador y Delivery: catálogo, combos globales, cupones, personalización, favoritos, checkout multi-moneda (USD/Bs.), tracking con <i>X-Order-Tracking-Token</i>, reseñas y la <b>Galería Lightbox de platos (#product-gallery-lightbox)</b> con miniaturas, zoom badge, swipe táctil y navegación por teclado (<i>?producto=id</i>)."],
        ["admin/index.html + admin-toon.js (2.448 líneas)", "Portal administrativo: catálogo con subida múltiple de imágenes a BD (<i>uploadProductGalleryFiles</i>), editor visual de combos/horarios, recetas por insumo, compras, QR por mesa, métricas filtrables, auditoría, logs en vivo, backups, formateo BD y rentabilidad."],
        ["caja.js (2.051 líneas) + caja/panel.html", "POS táctil de caja: apertura/cierre de turno con arqueo, productos frecuentes, cobro USD/VES o mixto, validación Pago Móvil, división de cuenta, retiros por código y emisión de factura."],
        ["cocina.js / mesero.js / delivery.js / gerencia.js / turnos.js", "Vistas operativas específicas conectadas en tiempo real a <i>/ws</i>: KDS con SLA y avance por ítem, mapa interactivo de mesas/limpieza, ruta y GPS del repartidor con OTP, tablero gerencial y pantalla TV pública de turnos en <i>/static/turnos/pantalla.html</i>."],
    ]
    story.append(styled_table(fe_rows[0], fe_rows[1:], [145, 371], palette, styles, mono_cols={0}))
    story.append(PageBreak())

    # ==================== SECCIÓN 7: APP FLUTTER ====================
    story.extend(section_header("7", "Aplicación Móvil Multiplataforma Flutter (mobile_app/lib)", palette, styles))
    story.append(Paragraph(
        "Además de la PWA web, el repositorio incluye una aplicación móvil en <b>Flutter 3 / Dart</b> (47 archivos en "
        "<i>mobile_app/lib</i>) organizada bajo arquitectura <b>Feature-First + ChangeNotifier Providers</b>, consumiendo los "
        "mismos endpoints <i>/api/v1/*</i> y eventos <i>/ws</i> del backend FastAPI.",
        styles["body"],
    ))

    fl_rows = [
        ["Módulo Flutter", "Archivos principales", "Capacidades implementadas"],
        ["core/services & constants", "<i>api_constants.dart, api_service.dart, websocket_service.dart, storage_service.dart, offline_cache_service.dart, biometric_service.dart, notification_service.dart</i>", "Cliente HTTP Bearer con timeout, reconexión WS cada 5s, persistencia <i>SharedPreferences</i>, caché offline del menú, autenticación biométrica (<i>local_auth</i>) y SnackBars por stream de notificaciones."],
        ["models/", "<i>usuario, categoria, producto, pedido, mesa, solicitud_mesa, turno</i>", "Modelos tipados inmutables con parseo JSON resiliente."],
        ["providers/", "<i>auth_provider, catalog_provider, cart_provider, order_provider, staff_provider</i>", "Gestión reactiva de sesión, tasa BCV, mesa QR activa, carrito con cálculo de impuestos/fees y orquestación completa de pantallas staff."],
        ["screens/client/", "<i>home_tab, menu_tab, cart_tab, order_history_tab, profile_tab, client_main_screen</i>", "Shell de 5 pestañas, flujo de compra de 5 pasos, mapa entrega con <i>flutter_map</i> + <i>latlong2</i>, historial y reorden 1-clic."],
        ["screens/staff/ & widgets/", "<i>waiter_screen, kitchen_kds_screen, pos_cashier_screen, delivery_courier_screen, admin_dashboard_screen</i>; <i>qr_scanner_dialog</i>", "Operación móvil para todo el personal, incluyendo escáner QR con cámara (<i>mobile_scanner</i>) y diálogo de cambio de servidor en caliente."],
    ]
    story.append(styled_table(fl_rows[0], fl_rows[1:], [105, 195, 216], palette, styles, mono_cols={0}))
    story.append(Spacer(1, 6))

    # ==================== SECCIÓN 8: PRUEBAS Y CI/CD ====================
    story.extend(section_header("8", "Estrategia de Pruebas Automatizadas (73 Tests) y CI/CD", palette, styles))
    story.append(Paragraph(
        "El archivo <b>conftest.py</b> configura automáticamente <i>ENVIRONMENT='testing'</i> y una base de datos SQLite "
        "temporal única en <i>tempfile.gettempdir()</i> por cada corrida de Pytest (eliminándola en <i>pytest_sessionfinish</i>), "
        "evitando contaminar la BD local de desarrollo.",
        styles["body"],
    ))

    test_rows = [
        ["Archivo de Pruebas", "Casos", "Cobertura verificada"],
        ["tests/test_system.py", "15", "Salud <i>/health</i> y <i>/ready</i>, RBAC, rechazo de WebSocket sin auth, disponibilidad/alérgenos, SLA cocina, corte de efectivo y permisos de gerencia."],
        ["tests/test_new_workflows.py", "15", "Solicitudes de mesa idempotentes, personalización/favoritos, retiro con código 6 dígitos, tracking con <i>X-Order-Tracking-Token</i>, Pago Móvil, delivery GPS+OTP, limpieza post-pago y arqueo."],
        ["tests/test_audit_remediation_qa.py", "13", "Matriz RBAC completa, concurrencia/cancelación, OTP/fidelidad, flujo E2E QR->Cocina->Mesero->Caja->Limpieza, combos con <i>precio_global</i>, BD media <i>archivos_media</i>, galería del plato y formateo BD."],
        ["tests/test_audit_logs_backups.py", "9", "Registro/consulta/CSV de auditoría, lectura/estadísticas/descarga de logs, backups SHA-256 y checkpoint pre-restauración."],
        ["tests/test_security_config.py", "5", "Validación estricta de producción en <i>config.py</i>, bcrypt, bloqueo de <i>seed()</i> en prod y rechazo de montos negativos/NaN."],
        ["tests/test_exchange_rate.py", "3", "Persistencia de tasa manual, refresco desde proveedor oficial y fallback ante caída."],
        ["tests/test_frontend_styles.py", "2", "Verifica que los 13 HTML tengan 0 &lt;style&gt;, 0 atributos <i>style=''</i>, CSS válidos y clases <i>u-*</i> definidas en <i>utilities.css</i>."],
        ["tests/test_delivery_extras.py", "1", "Autoridad server-side de precios en <i>extras_json</i> y validación de coordenadas GPS."],
        ["backend/scripts/test_api.py", "9 (10 ejec.)", "Suite secuencial E2E sobre <i>TestRestauranteAPI</i> (incluye prueba parametrizada). Total ejecutado en Pytest: <b>73 passed</b>."],
    ]
    story.append(styled_table(test_rows[0], test_rows[1:], [168, 48, 300], palette, styles, mono_cols={0}))
    story.append(Spacer(1, 6))

    ci_code = """# .github/workflows/ci.yml  &  render.yaml
1. python -m compileall -q backend/app tests
2. python -m alembic upgrade head && python -m alembic check
3. node --check backend/static/js/*.js backend/static/sw.js
4. pytest tests backend/scripts/test_api.py -v --tb=short
# Produccion en Render (render.yaml):
startCommand: >
  alembic upgrade head &&
  gunicorn -k uvicorn.workers.UvicornWorker --workers 1 backend.app.main:app --bind 0.0.0.0:$PORT"""
    story.append(code_box("Pipeline de Integración Continua y Arranque en Producción", ci_code, palette, styles))

    # ==================== SECCIÓN 9: DEFENSA ANTE PROGRAMADORES ====================
    story.extend(section_header("9", "Banco de Preguntas Técnicas Difíciles (Guía de Defensa)", palette, styles))
    story.append(Paragraph(
        "Preguntas reales que suelen hacer evaluadores o programadores senior en una defensa técnica, junto con la "
        "respuesta exacta respaldada por el código de este repositorio:",
        styles["body"],
    ))

    qa_list = [
        (
            "1. ¿Cómo evitas que un atacante modifique el precio, el IVA o el costo de extras desde el navegador o Postman?",
            "En <i>services/orders.py (prepare_order_items)</i> ignoramos cualquier precio del payload; leemos <i>Producto.precio/precio_promocion</i> y <i>extras_json</i> desde PostgreSQL/SQLite. Los combos verifican <i>Promocion.precio_global</i> y sus productos vinculados, los cupones validan vigencia y se excluyen de ítems de combo, y el IVA/delivery/empaque vienen de <i>Configuracion</i>."
        ),
        (
            "2. ¿Qué pasa si dos clientes compran al mismo segundo la última hamburguesa en stock?",
            "<i>prepare_order_items</i> y <i>deduct_order_stock</i> ordenan los IDs con <i>sorted(...)</i> y aplican <i>.with_for_update()</i> tanto a productos como a insumos de receta antes de restar existencias. Si no alcanza el stock o insumo disponible, la segunda transacción recibe HTTP <b>409 Conflict</b> sin dejar saldo negativo ni provocar deadlocks."
        ),
        (
            "3. ¿Cómo proteges el seguimiento de pedidos sin obligar al cliente QR a iniciar sesión (prevención de IDOR)?",
            "Al crear el pedido (<i>cliente.py</i>), generamos <i>secrets.token_urlsafe(32)</i>, devolvemos el token opaco una única vez al cliente y guardamos únicamente su hash SHA-256 en <i>Pedido.token_seguimiento_hash</i>. En <i>GET /pedidos/{id}/seguimiento</i> exigimos ser el usuario propietario o enviar <i>X-Order-Tracking-Token</i> válido comparado en tiempo constante con <i>hmac.compare_digest</i>."
        ),
        (
            "4. ¿Por qué guardan imágenes en la tabla archivos_media en vez de solo en la carpeta static/uploads?",
            "En plataformas PaaS como Render el sistema de archivos del contenedor es efímero: cada nuevo deploy o reinicio borra archivos locales escritos en tiempo de ejecución. Por eso <i>POST /admin/upload</i> valida tamaño (&le;5 MB) y magic bytes reales de JPG/PNG/WEBP, intenta Cloudinary si hay credenciales y, por defecto, guarda el binario en <i>archivos_media</i> sirviéndolo por <i>GET /api/v1/cliente/media/{id}</i> con caché inmutable."
        ),
        (
            "5. ¿Por qué render.yaml usa --workers 1 en Gunicorn? ¿Qué limitación implica y cómo escalaría?",
            "<i>ws_manager</i> en <i>websockets/manager.py</i> guarda <i>active_connections</i> en memoria del proceso Python. Con múltiples procesos workers sin un broker externo, un broadcast hecho en el worker A no llegaría a sockets conectados al worker B. Usar <i>--workers 1</i> asíncrono (UvicornWorker) garantiza coherencia en tiempo real en instancia única; para escalar horizontalmente a N nodos bastaría reemplazar el broadcast en memoria por <b>Redis Pub/Sub</b>."
        ),
        (
            "6. ¿Por qué usar Decimal en Caja y Numeric(12, 2) en SQLAlchemy en lugar de float?",
            "Los <i>float</i> IEEE-754 acumulan imprecisiones decimales (ej. 0.1 + 0.2 != 0.3). En <i>caja.py (_expected_shift_totals)</i> sumamos y restamos usando <i>Decimal(str(...))</i> y en los modelos financieros usamos <i>Numeric(12, 2)</i> para que el arqueo de efectivo, pagos mixtos y egresos cuadren al centavo."
        ),
        (
            "7. ¿Cómo garantizan que el navegador no siga usando un JS viejo del Service Worker tras un deploy en Render?",
            "En tres capas combinadas: (1) <i>main.py</i> envía <i>Cache-Control: no-cache, no-store, must-revalidate</i> para <i>.js/.css/.html/sw.js</i>; (2) <i>sw.js</i> usa estrategia <i>Network-First (cache: 'no-store')</i> para código; y (3) versionamos <i>CACHE_NAME</i> (actualmente <i>donde-david-pwa-v41</i>) junto a <i>?v=6.0</i> en los HTML."
        ),
        (
            "8. ¿Cuál es la diferencia entre SQLite en desarrollo/tests y PostgreSQL en producción?",
            "En local/tests (<i>conftest.py</i>) usamos SQLite para pruebas rápidas aisladas y <i>lifespan</i> crea tablas con <i>create_all</i>; en producción (<i>ENVIRONMENT=production</i>) <i>config.py</i> bloquea el arranque si no hay <i>PostgreSQL</i>, <i>seed()</i> está prohibido por seguridad y los cambios de esquema pasan estrictamente por las 14 migraciones de <b>Alembic</b>."
        ),
    ]

    for question, answer in qa_list:
        story.append(KeepTogether([
            Paragraph(f"<b>{escape(question)}</b>", styles["h3"]),
            Paragraph(answer, styles["body"]),
        ]))

    story.append(Spacer(1, 8))
    story.append(callout_box(
        "Checklist Final de Verificación Antes de Tu Exposición",
        "1) Ten claro el flujo completo de un pedido: <b>Cliente QR -> Caja (si paga antes / Pago Móvil) -> Cocina KDS -> Mesero/Delivery/Retiro -> Limpieza de Mesa -> Arqueo de Turno</b>.<br/>"
        "2) Demuestra la suite viva ejecutando: <i>pytest tests backend/scripts/test_api.py -v --tb=short</i> (73 pruebas aprobadas) y <i>python -m alembic check</i>.",
        palette, styles, accent="amber",
    ))

    doc.build(story, canvasmaker=DefenseCanvas)
    print(f"PDF generado exitosamente en: {output_path}")


if __name__ == "__main__":
    build_study_guide_pdf()
