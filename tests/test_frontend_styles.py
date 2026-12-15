from html.parser import HTMLParser
from pathlib import Path
import re
from urllib.parse import urlsplit


STATIC_DIR = Path(__file__).resolve().parents[1] / "backend" / "static"


class StylesheetParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.style_blocks = 0
        self.inline_style_attributes = 0
        self.stylesheet_links = []
        self.utility_classes = set()

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "style":
            self.style_blocks += 1
        if "style" in attributes:
            self.inline_style_attributes += 1
        self.utility_classes.update(
            name for name in attributes.get("class", "").split() if name.startswith("u-")
        )
        if tag == "link" and "stylesheet" in attributes.get("rel", "").lower().split():
            self.stylesheet_links.append(attributes.get("href", ""))


def parse_styles(path):
    parser = StylesheetParser()
    parser.feed(path.read_text(encoding="utf-8"))
    return parser


def test_static_html_has_no_embedded_style_blocks_and_css_links_resolve():
    pages = sorted(STATIC_DIR.rglob("*.html"))
    assert pages
    defined_utilities = set(
        re.findall(
            r"\.([a-z0-9-]+)\s*\{",
            (STATIC_DIR / "css" / "utilities.css").read_text(encoding="utf-8"),
        )
    )

    for page in pages:
        parser = parse_styles(page)
        assert parser.style_blocks == 0, f"Embedded <style> block in {page}"
        assert parser.inline_style_attributes == 0, f"Inline style attribute in {page}"
        assert any(
            urlsplit(href).path == "/static/css/utilities.css"
            for href in parser.stylesheet_links
        ), f"Missing utility stylesheet in {page}"
        assert parser.utility_classes <= defined_utilities, (
            f"Undefined utility class in {page}: "
            f"{parser.utility_classes - defined_utilities}"
        )
        for href in parser.stylesheet_links:
            path = urlsplit(href).path
            if path.startswith("/static/css/"):
                stylesheet = STATIC_DIR / path.removeprefix("/static/")
                assert stylesheet.is_file(), f"Missing stylesheet {href} in {page}"


def test_employee_login_has_no_inline_styles():
    parser = parse_styles(STATIC_DIR / "login.html")
    source = (STATIC_DIR / "login.html").read_text(encoding="utf-8")
    css_source = (STATIC_DIR / "css" / "login.css").read_text(encoding="utf-8")

    assert parser.inline_style_attributes == 0
    assert any(urlsplit(href).path == "/static/css/login.css" for href in parser.stylesheet_links)
    assert "/static/vendor/lucide-0.468.0.min.js" in source
    assert 'src="/static/images/logo-donde.png"' in source
    assert "var(--dd-color-canvas)" in css_source
    assert "@media (max-width: 820px)" in css_source
    assert "forgot-password-toggle" in source
    assert not re.search(r"\bon(?:click|input|change|error|keydown|submit)\s*=", source, re.IGNORECASE)
    assert not any(
        0x1F300 <= ord(char) <= 0x1FAFF or 0x2600 <= ord(char) <= 0x27BF
        for char in source
    )


def test_client_login_modal_matches_employee_login_visual_system():
    page = STATIC_DIR / "cliente" / "app.html"
    page_source = page.read_text(encoding="utf-8")
    css_source = (STATIC_DIR / "css" / "pages" / "cliente-app.css").read_text(encoding="utf-8")
    staff_login_css = (STATIC_DIR / "css" / "login.css").read_text(encoding="utf-8")

    assert 'href="/static/css/pages/cliente-app.css?v=7.6"' in page_source
    assert 'href="/static/css/login.css?v=7.1"' in page_source
    assert 'class="product-modal-card auth-modal-card auth-client-login-card"' in page_source
    assert 'class="auth-client-login-story login-story"' in page_source
    assert 'class="auth-client-login-panel portal-card"' in page_source
    assert 'id="login-username-input"' in page_source
    assert 'id="login-pass-input"' in page_source
    assert 'data-client-action="submitClientLogin"' in page_source
    assert ".product-modal-card.auth-modal-card.auth-client-login-card" in css_source
    assert ".login-story::before" in staff_login_css
    assert 'class="login-story-content"' in page_source
    assert ".auth-client-login-panel .form-control:focus" in css_source
    assert ".auth-client-login-panel :is(button, a, input):focus-visible" in css_source
    assert "@media (max-width: 760px)" in css_source
    assert ".auth-client-login-story ul" in css_source
    assert "@media (prefers-reduced-motion: reduce)" in css_source


def test_admin_table_qr_has_a_branded_print_card_and_checks_its_table_url():
    page_source = (STATIC_DIR / "admin" / "index.html").read_text(encoding="utf-8")
    script_source = (STATIC_DIR / "js" / "admin-toon.js").read_text(encoding="utf-8")
    shell_source = (STATIC_DIR / "js" / "appShell.js").read_text(encoding="utf-8")
    css_source = (STATIC_DIR / "css" / "pages" / "admin-index.css").read_text(encoding="utf-8")

    assert 'id="qr-print-card"' in page_source
    assert 'id="qr-modal-table-number"' in page_source
    assert 'data-admin-action="printQrMesa"' in page_source
    assert 'src="/static/images/logo-donde.png"' in page_source
    assert 'accessUrl.searchParams.get("mesa") !== String(tableNumber)' in script_source
    assert 'imageUrl.searchParams.get("data") !== data.url_acceso' in script_source
    assert 'image.addEventListener("load"' in script_source
    assert 'image.addEventListener("error"' in script_source
    assert '"dd-qr-print"' in script_source
    assert "printClass = \"\"" in shell_source
    assert ".qr-table-card" in css_source
    assert ".qr-print-poster" in css_source
    assert ".dd-print-only.dd-qr-print" in css_source


def test_admin_categories_can_be_edited_and_choose_saved_media():
    page_source = (STATIC_DIR / "admin" / "index.html").read_text(encoding="utf-8")
    script_source = (STATIC_DIR / "js" / "admin-toon.js").read_text(encoding="utf-8")
    css_source = (STATIC_DIR / "css" / "pages" / "admin-index.css").read_text(encoding="utf-8")

    assert 'data-admin-action="openCategoryModal"' in page_source
    assert 'id="cat-media-gallery"' in page_source
    assert 'id="cat-media-grid"' in page_source
    assert 'id="cat-img-preview"' in page_source
    assert 'data-admin-action="openEditCategoryModal"' in script_source
    assert 'data-admin-action="selectCategoryMedia"' in script_source
    assert '`/api/v1/admin/media?offset=${requestedOffset}&limit=24`' in script_source
    assert 'method: isEditing ? "PUT" : "POST"' in script_source
    assert "/api/v1/admin/categorias/${editingCategoryId}" in script_source
    assert ".category-media-grid" in css_source
    assert ".category-media-card:focus-visible" in css_source


def test_checkout_flow_uses_qr_home_and_single_table_payment_choice():
    page_source = (STATIC_DIR / "cliente" / "app.html").read_text(encoding="utf-8")
    script_source = (STATIC_DIR / "js" / "cliente-toon.js").read_text(encoding="utf-8")
    css_source = (STATIC_DIR / "css" / "pages" / "cliente-app.css").read_text(encoding="utf-8")
    theme_css_source = (STATIC_DIR / "css" / "toon-theme.css").read_text(encoding="utf-8")

    assert 'src="/static/js/cliente-toon.js?v=8.1"' in page_source
    assert 'src="/static/js/appShell.js?v=7.2"' in page_source
    assert 'href="/static/css/toon-theme.css?v=7.4"' in page_source
    assert 'id="checkout-step4-mesa-mode"' not in page_source
    assert page_source.count('name="modo_pago"') == 2  # two radio choices, one step
    assert 'id="mesa-payment-option-modal"' not in page_source
    assert "function chooseMesaPaymentMode(" not in script_source
    assert 'id="checkout-summary-continue-button"' in page_source
    assert 'id="checkout-type" class="form-control" hidden' in page_source
    assert 'id="screen-checkout-summary"' not in page_source
    assert 'data-checkout-progress="5"' not in page_source
    assert 'id="checkout-deferred-payment-note"' in page_source
    assert "const requestedScreen = hasValidMesaQr" in script_source
    assert 'isTableQrSession && currentDetectedMesa' in script_source
    assert "window.clientQrSessionActive = true" in script_source
    assert "if (!force) return;" in page_source
    assert 'orderType === "mesa" && paymentMode === "PAGAR_DESPUES"' in script_source
    assert 'updateCheckoutProgress(screenId)' in script_source
    assert 'if (screenId === "screen-checkout-summary") screenId = "screen-checkout";' in script_source
    assert "function startCheckoutFlow()" in script_source
    assert "function updateCheckoutModalityVisibility()" in script_source
    assert "section.hidden = isQrMesa" in script_source
    assert 'enterCheckout(isTableQrSession && currentDetectedMesa ? "mesa" : "llevar")' in script_source
    assert "startCheckoutFlow();" in script_source
    assert 'showScreen("screen-checkout");' in script_source
    assert "cambiar-mesa" not in page_source
    assert "#checkout-type[hidden]" in css_source
    assert '"screen-tracking": 4' in script_source
    assert "function updateCartPricingView(" in script_source
    assert 'scheduleClientProductSearchRender("all")' in script_source
    assert 'scheduleClientProductSearchRender("menu")' in script_source
    assert "content-visibility: auto" in css_source
    assert "function isOrderableTable(mesaNum)" in script_source
    assert 'id="checkout-delivery-step-label"' in page_source
    assert 'id="checkout-summary-step-label"' in page_source
    assert 'id="product-detail-modal">\n    <div class="product-detail-panel">' in page_source
    assert "function openProductModal(prodId)" in script_source
    assert "#product-detail-modal .product-detail-panel" in theme_css_source
    assert "#product-detail-modal .product-detail-card" not in theme_css_source
    assert 'id="order-modality-modal"' not in page_source
    assert "order-modality-dialog" not in theme_css_source
    assert "function selectOrderModality(" not in script_source
    assert "window.loadSharedPublicRestaurantConfig = loadSharedPublicRestaurantConfig" in (STATIC_DIR / "js" / "appShell.js").read_text(encoding="utf-8")
    assert "window.loadSharedPublicRestaurantConfig()" in script_source
    assert 'function setClientProductSort(sortMode)' in script_source
    assert 'clientProductSort === "precio_asc"' in script_source
    assert 'clientProductSort === "categoria_precio"' in script_source
    assert 'data-client-action="setRatingComment"' in page_source
    assert "function setRatingComment(" in script_source
    assert "function getMobilePaymentOcrMismatch(" in script_source
    assert 'id="track-invoice-download"' in page_source
    assert 'id="track-pickup-code-value"' in page_source
    assert "function renderTrackedInvoice(" in script_source
    assert 'canvas.toDataURL("image/png")' in script_source
    assert ".client-invoice-image" in css_source
    load_categories_function = script_source.split(
        "async function loadToonCategories() {", 1
    )[1].split("\n}\n", 1)[0]
    assert "renderToonProducts();" in load_categories_function
    assert "checkout-payment-reference" in page_source
    assert "color: #f8fafc" in css_source
    assert "caret-color" in css_source
    assert "body: JSON.stringify({" in script_source
    table_request_function = script_source.split(
        "async function sendTableServiceRequest(type) {", 1
    )[1].split("\n}\n", 1)[0]
    assert "numero_mesa: Number(currentDetectedMesa)" in table_request_function
    assert "pedido_id" not in table_request_function


def test_client_ui_uses_delegated_events_and_no_inline_styles():
    page = STATIC_DIR / "cliente" / "app.html"
    script = STATIC_DIR / "js" / "cliente-toon.js"
    page_source = page.read_text(encoding="utf-8")
    script_source = script.read_text(encoding="utf-8")
    parser = parse_styles(page)
    inline_event = re.compile(r"\bon(?:click|input|change|error|keydown|submit)\s*=", re.IGNORECASE)

    assert parser.inline_style_attributes == 0
    assert not inline_event.search(page_source)
    assert not inline_event.search(script_source)
    assert not re.search(r"\bstyle\s*=", script_source, re.IGNORECASE)
    assert 'class="client-menu-search-control client-home-search-control"' in page_source
    assert 'id="home-filter-pills" class="client-home-filter-pills"' in page_source
    filter_wrapper = re.search(
        r'<div class="([^"]*)"[^>]*>\s*<div class="client-home-filter-bar">',
        page_source,
    )
    assert filter_wrapper
    assert "u-position-sticky" not in filter_wrapper.group(1)
    assert 'id="home-categories-grid"' in page_source
    assert 'class="client-home-category-pills"' in script_source

    declared_actions = set(re.findall(r'data-client-(?:action|input|change)="([^"]+)"', page_source + script_source))
    allowed_actions_match = re.search(
        r"const CLIENT_DELEGATED_ACTIONS = new Set\(\[(.*?)\]\);",
        script_source,
        re.DOTALL,
    )
    assert allowed_actions_match
    allowed_actions = set(re.findall(r'"([^"]+)"', allowed_actions_match.group(1)))
    special_actions = {
        "reload-page",
        "close-lightbox-backdrop",
        "switch-register-to-login",
        "switch-login-to-register",
        "logout",
    }
    assert declared_actions - special_actions <= allowed_actions


def test_client_profile_email_is_rendered_as_text():
    script_source = (STATIC_DIR / "js" / "cliente-toon.js").read_text(encoding="utf-8")

    assert 'email.textContent = String(u.email || "")' in script_source
    assert "${u.email}" not in script_source


def test_client_icons_and_tip_use_shared_svg_and_fixed_usd_amounts():
    page_source = (STATIC_DIR / "cliente" / "app.html").read_text(encoding="utf-8")
    script_source = (STATIC_DIR / "js" / "cliente-toon.js").read_text(encoding="utf-8")

    assert "/static/vendor/lucide-0.468.0.min.js" in page_source
    assert 'data-lucide="search"' in page_source
    assert 'data-lucide="${name}"' in script_source
    assert 'id="checkout-tip-amount"' in page_source
    assert 'type="number" min="0" step="0.01"' in page_source[page_source.index('id="checkout-tip-amount"'):]
    assert re.findall(r'data-tip-amount="([^"]+)"', page_source) == ["1", "2", "5"]
    assert 'Propina opcional para el equipo (USD)' in page_source
    assert "data-tip-percent" not in page_source
    assert "propina: pricingSnap.tipAmount" in script_source
    assert not any(
        0x1F300 <= ord(char) <= 0x1FAFF or 0x2600 <= ord(char) <= 0x27BF
        for char in page_source + script_source
    )


def test_caja_uses_lucide_icons_and_editable_usd_tip_amounts():
    page_source = (STATIC_DIR / "caja" / "panel.html").read_text(encoding="utf-8")
    script_source = (STATIC_DIR / "js" / "caja.js").read_text(encoding="utf-8")
    css_source = (STATIC_DIR / "css" / "pages" / "caja-panel.css").read_text(encoding="utf-8")

    assert "/static/vendor/lucide-0.468.0.min.js" in page_source
    assert 'id="pos-ticket-panel" class="mc-ticket-panel pos-ticket-panel"' in page_source
    assert 'id="mc-products-area"' in page_source
    assert 'id="pos-products-menu-close"' in page_source
    assert 'id="pos-products-menu-open"' in page_source
    assert 'data-caja-action="togglePosProductsMenu"' in page_source
    assert "pos-products-collapsed" in script_source
    assert ".mc-pos-container.pos-products-collapsed" in css_source
    assert ".pos-ticket-main" in css_source
    assert "grid-template-rows: minmax(0, 1fr) auto" in css_source
    assert "@media (min-width: 851px)" in css_source
    assert ".mc-pos-container.pos-products-collapsed .pos-ticket-main" in css_source
    assert "grid-template-columns: minmax(300px, 0.8fr) minmax(380px, 1.2fr)" in css_source
    assert ".mc-pos-container.pos-products-collapsed .pos-ticket-footer" in css_source
    tabs_strip_rule = re.search(r"\.pos-tabs-strip\s*\{([^}]*)\}", css_source)
    assert tabs_strip_rule
    assert "flex-wrap: nowrap" in tabs_strip_rule.group(1)
    assert "overflow-x: auto" in tabs_strip_rule.group(1)
    theme_css = (STATIC_DIR / "css" / "toon-theme.css").read_text(encoding="utf-8")
    categories_rule = re.search(
        r"body\.pos-body \.mc-categories-bar\s*\{([^}]*)\}",
        theme_css,
    )
    assert categories_rule
    assert "position: sticky" not in categories_rule.group(1)
    assert "flex-direction: row" in categories_rule.group(1)
    assert 'data-caja-action="togglePosShiftToolbar"' in page_source
    assert 'data-caja-action="togglePosTicketWidth"' in page_source
    assert 'id="pos-tip-amount"' in page_source
    assert 'type="number" id="pos-tip-amount"' in page_source
    assert re.findall(r'data-caja-args="\[(1|2|5)\]"', page_source)[:3] == ["1", "2", "5"]
    assert 'id="pos-ticket-items-list"' in page_source
    assert 'id="pos-total"' in page_source
    assert 'data-caja-action="submitPosOrderFast"' in page_source
    assert 'for="pos-received-input"' in page_source
    assert 'data-caja-action="setPosPaymentMethod"' in page_source
    assert "Sin propina</button>" not in page_source
    assert "setPosTipPct" not in script_source
    assert "posTipPct" not in script_source
    assert "let posTipAmount = 0" in script_source
    assert "propina: tipAmount" in script_source
    assert 'data-caja-action="switchPosMainView" data-caja-args=\'["online-users"]\'' in page_source
    assert 'id="view-online-users-container"' in page_source
    assert 'data-caja-action="loadOnlineUsers"' in page_source
    assert "setInterval(loadOnlineUsers, 15000)" in script_source
    assert ".pos-ticket-payment" in css_source
    assert 'data-lucide="search"' in page_source
    assert "window.lucide.createIcons()" in script_source
    assert 'id="pos-mesa-select"' in page_source
    assert 'id="pos-table-availability"' in page_source
    assert 'id="view-btn-payment-records"' in page_source
    assert 'id="verified-payments-tbody"' in page_source
    assert "/api/v1/mesero/mesas" in script_source
    assert "/api/v1/caja/pagos-verificados" in script_source
    assert "#view-btn-payment-records" in css_source


def test_caja_uses_delegated_events_and_contains_no_inline_styles_or_emoji():
    page_path = STATIC_DIR / "caja" / "panel.html"
    script_path = STATIC_DIR / "js" / "caja.js"
    page_source = page_path.read_text(encoding="utf-8")
    script_source = script_path.read_text(encoding="utf-8")
    parser = parse_styles(page_path)

    assert parser.inline_style_attributes == 0
    assert not re.search(r"\bonclick\s*=|\boninput\s*=|\bonchange\s*=|\bonerror\s*=|\bstyle\s*=", script_source, re.IGNORECASE)
    assert "data-caja-action" in page_source
    assert "data-caja-action" in script_source
    assert "document.addEventListener(\"click\"" in script_source

    for source in (page_source, script_source):
        assert not any(
            0x1F300 <= ord(char) <= 0x1FAFF or 0x2600 <= ord(char) <= 0x27BF
            for char in source
        )


def test_kitchen_and_waiter_use_lucide_and_delegated_events_without_inline_code():
    page_sources = {
        "kitchen": (STATIC_DIR / "cocina" / "monitor.html").read_text(encoding="utf-8"),
        "waiter": (STATIC_DIR / "mesero" / "panel.html").read_text(encoding="utf-8"),
    }
    script_sources = {
        "kitchen": (STATIC_DIR / "js" / "cocina.js").read_text(encoding="utf-8"),
        "waiter": (STATIC_DIR / "js" / "mesero.js").read_text(encoding="utf-8"),
    }
    inline_code = re.compile(
        r"\bon(?:click|input|change|error|keydown|submit)\s*=|\bstyle\s*=",
        re.IGNORECASE,
    )

    for role, page_source in page_sources.items():
        parser = StylesheetParser()
        parser.feed(page_source)
        script_source = script_sources[role]
        assert parser.inline_style_attributes == 0
        assert "/static/vendor/lucide-0.468.0.min.js" in page_source
        assert not inline_code.search(page_source)
        assert not inline_code.search(script_source)
        assert "data-lucide" in page_source + script_source
        assert 'document.addEventListener("click"' in script_source
        assert not any(
            0x1F300 <= ord(char) <= 0x1FAFF or 0x2600 <= ord(char) <= 0x27BF
            for char in page_source + script_source
        )

    assert "/api/v1/cocina/pedidos/${orderId}/estado" in script_sources["kitchen"]
    assert "/api/v1/mesero/pedidos" in script_sources["waiter"]
    assert 'id="mesero-pickup-orders-list"' in page_sources["waiter"]
    assert "/api/v1/mesero/pedidos-retiro" in script_sources["waiter"]
    assert "/confirmar-retiro" in script_sources["waiter"]
    waiter_css = (STATIC_DIR / "css" / "pages" / "mesero-panel.css").read_text(encoding="utf-8")
    assert ".mesero-pickup-code" in waiter_css
    assert "caret-color: #ffc400" in waiter_css
    caja_css = (STATIC_DIR / "css" / "pages" / "caja-panel.css").read_text(encoding="utf-8")
    assert ".caja-pickup-card input.form-control" in caja_css
    assert "-webkit-text-fill-color: #f8fafc !important" in caja_css
    delivery_css = (STATIC_DIR / "css" / "pages" / "delivery-panel.css").read_text(encoding="utf-8")
    assert ".delivery-otp-field .form-control" in delivery_css
    assert "caret-color: var(--cyan-accent, #00f5d4)" in delivery_css
    assert 'class="btn btn-outline mesa-action"' not in script_sources["waiter"]
    assert "async function loadWaiterProducts()" in script_sources["waiter"]
    assert 'data-mesero-action="retryWaiterProducts"' in script_sources["waiter"]
    assert "No se pudieron cargar los productos para el pedido de mesa:" in script_sources["waiter"]
    assert 'data-kds-action="updateOrderStatus"' in script_sources["kitchen"]
    assert 'data-mesero-action="marcarPedidoEntregado"' in script_sources["waiter"]

    kds_css = (STATIC_DIR / "css" / "app-modules.css").read_text(encoding="utf-8")
    assert ".kds-grid {\n  display: block;" in kds_css
    assert ".kds-columns-layout {\n  display: grid;" in kds_css


def test_shared_notifications_use_delegated_events_and_no_inline_styles():
    source = (STATIC_DIR / "js" / "websocket.js").read_text(encoding="utf-8")

    assert not re.search(r"\bonclick\s*=|\bstyle\s*=", source, re.IGNORECASE)
    assert "data-priority-alert-ack" in source
    assert "icon.dataset.lucide = iconName" in source


def test_delivery_payment_visibility_and_cart_upsell_categories():
    client_script = (STATIC_DIR / "js" / "cliente-toon.js").read_text(encoding="utf-8")
    client_css = (STATIC_DIR / "css" / "global.css").read_text(encoding="utf-8")
    courier_script = (STATIC_DIR / "js" / "delivery.js").read_text(encoding="utf-8")
    courier_html = (STATIC_DIR / "delivery" / "panel.html").read_text(encoding="utf-8")
    cashier_script = (STATIC_DIR / "js" / "caja.js").read_text(encoding="utf-8")
    waiter_script = (STATIC_DIR / "js" / "mesero.js").read_text(encoding="utf-8")
    cashier_html = (STATIC_DIR / "caja" / "panel.html").read_text(encoding="utf-8")

    upsell = client_script.split("function renderCartUpsell() {", 1)[1].split("\n}\n", 1)[0]
    assert '["acompan", "helado", "postre", "bebida"]' in upsell
    assert "complementCatIds.has(Number(p.categoria_id))" in upsell
    assert "candidates.length ? candidates" not in upsell
    assert 'PAGO AL RECIBIR CON EL REPARTIDOR' in client_script
    assert "Paga ${formattedDeliveryAmount}" in client_script
    assert "deliveryPaymentAmount" in courier_script
    assert "/api/v1/delivery/nuevos-pedidos" in courier_script
    assert "courier-unassigned-orders" in courier_html
    assert "renderUnassignedOrderCard" in courier_script
    assert "deliveryCashDelivered" in cashier_script
    assert "pay-delivery-reconciliation-note" in cashier_script + cashier_html
    assert "/api/v1/mesero/pedidos-delivery" in waiter_script
    assert 'event !== "PEDIDO_PENDIENTE_COBRO"' in waiter_script
    assert "-webkit-text-fill-color: currentColor" in client_css
    assert "body.toon-theme .form-control:not([class*=\"u-color-\"])" in client_css
    assert "caret-color: var(--dd-color-yellow)" in client_css


def test_static_html_nesting_and_css_braces_are_valid():
    void_tags = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}

    class TagBalanceParser(HTMLParser):
        def __init__(self):
            super().__init__()
            self.stack = []
            self.errors = []

        def handle_starttag(self, tag, attrs):
            t = tag.lower()
            if t not in void_tags:
                self.stack.append((t, self.getpos()[0]))

        def handle_endtag(self, tag):
            t = tag.lower()
            if t in void_tags:
                return
            if self.stack and self.stack[-1][0] == t:
                self.stack.pop()
            else:
                self.errors.append(f"L{self.getpos()[0]} unexpected </{t}> (open={self.stack[-3:]})")

    for page in sorted(STATIC_DIR.rglob("*.html")):
        checker = TagBalanceParser()
        checker.feed(page.read_text(encoding="utf-8"))
        assert not checker.errors, f"HTML tag mismatch in {page}: {checker.errors}"
        assert not checker.stack, f"Unclosed HTML tags in {page}: {checker.stack}"

    for css_file in sorted((STATIC_DIR / "css").rglob("*.css")):
        src = css_file.read_text(encoding="utf-8")
        depth = 0
        line_no = 1
        in_comment = False
        i = 0
        while i < len(src):
            if src[i] == "\n":
                line_no += 1
            if not in_comment and src[i:i + 2] == "/*":
                in_comment = True
                i += 2
                continue
            if in_comment and src[i:i + 2] == "*/":
                in_comment = False
                i += 2
                continue
            if not in_comment:
                if src[i] == "{":
                    depth += 1
                elif src[i] == "}":
                    depth -= 1
                    assert depth >= 0, f"Extra closing brace in {css_file} line {line_no}"
            i += 1
        assert depth == 0, f"Unclosed brace in {css_file} (depth={depth})"


def test_admin_uses_lucide_and_delegated_events_without_inline_code():
    page_path = STATIC_DIR / "admin" / "index.html"
    script_path = STATIC_DIR / "js" / "admin-toon.js"
    page_source = page_path.read_text(encoding="utf-8")
    script_source = script_path.read_text(encoding="utf-8")
    css_source = (STATIC_DIR / "css" / "pages" / "admin-index.css").read_text(encoding="utf-8")
    parser = parse_styles(page_path)
    inline_code = re.compile(
        r"\bon(?:click|input|change|error|keydown|keyup|submit)\s*=|\bstyle\s*=",
        re.IGNORECASE,
    )

    assert parser.inline_style_attributes == 0
    assert "/static/vendor/lucide-0.468.0.min.js" in page_source
    assert not inline_code.search(page_source)
    assert not inline_code.search(script_source)
    assert not re.search(r"\.style(?:\.|\s)", script_source)
    assert 'document.addEventListener("click"' in script_source
    assert 'data-admin-event="click"' in page_source + script_source
    assert "admin-media-thumb--60x40" in css_source
    assert '<progress id="bar-canal-mesa"' in page_source
    assert ":focus-visible" in css_source

    declared_actions = set(
        re.findall(r'data-admin-action="([A-Za-z][A-Za-z0-9]*)"', page_source + script_source)
    )
    allowed_actions_match = re.search(
        r"const ADMIN_DELEGATED_ACTIONS = new Set\(\[(.*?)\]\);",
        script_source,
        re.DOTALL,
    )
    assert allowed_actions_match
    allowed_actions = set(re.findall(r'"([^"]+)"', allowed_actions_match.group(1)))
    assert declared_actions - {"adminLogout", "adminPrint"} <= allowed_actions
    assert 'data-admin-action="${p.activo ? "deleteProducto" : "restoreProducto"}"' in script_source
    assert 'data-admin-action="toggleUserActive"' in script_source
    assert 'CACHE_NAME = "donde-david-pwa-v89"' in (STATIC_DIR / "sw.js").read_text(encoding="utf-8")

    for source in (page_source, script_source):
        assert not any(
            0x1F300 <= ord(char) <= 0x1FAFF or 0x2600 <= ord(char) <= 0x27BF
            for char in source
        )


def test_shared_shell_uses_lucide_and_delegated_actions_without_inline_code():
    source = (STATIC_DIR / "js" / "appShell.js").read_text(encoding="utf-8")
    inline_code = re.compile(
        r"\bon(?:click|input|change|error|keydown|keyup|submit)\s*=|\bstyle\s*=",
        re.IGNORECASE,
    )

    assert not inline_code.search(source)
    assert not re.search(r"\.style(?:\.|\s)", source)
    assert "data-shell-action" in source
    assert "data-shell-call" in source
    assert "allowedMethods" in source
    assert "window.renderAppIcons" in source
    assert not any(
        0x1F300 <= ord(char) <= 0x1FAFF or 0x2600 <= ord(char) <= 0x27BF
        for char in source
    )


def test_delivery_uses_lucide_and_delegated_actions_without_inline_code():
    page_path = STATIC_DIR / "delivery" / "panel.html"
    script_path = STATIC_DIR / "js" / "delivery.js"
    page_source = page_path.read_text(encoding="utf-8")
    script_source = script_path.read_text(encoding="utf-8")
    parser = parse_styles(page_path)
    inline_code = re.compile(
        r"\bon(?:click|input|change|error|keydown|keyup|submit)\s*=|\bstyle\s*=",
        re.IGNORECASE,
    )

    assert parser.inline_style_attributes == 0
    assert "/static/vendor/lucide-0.468.0.min.js" in page_source
    assert not inline_code.search(page_source + script_source)
    assert "data-delivery-action" in page_source + script_source
    assert 'document.addEventListener("click"' in script_source
    assert "/api/v1/delivery/mis-pedidos" in script_source
    assert "/api/v1/delivery/pedidos/${orderId}/ubicacion" in script_source
    assert "lat: position.coords.latitude" in script_source
    assert "lng: position.coords.longitude" in script_source
    assert not any(
        0x1F300 <= ord(char) <= 0x1FAFF or 0x2600 <= ord(char) <= 0x27BF
        for char in page_source + script_source
    )


def test_manager_uses_lucide_and_delegated_actions_without_inline_code():
    page_path = STATIC_DIR / "gerencia" / "panel.html"
    script_path = STATIC_DIR / "js" / "gerencia.js"
    page_source = page_path.read_text(encoding="utf-8")
    script_source = script_path.read_text(encoding="utf-8")
    parser = parse_styles(page_path)
    inline_code = re.compile(
        r"\bon(?:click|input|change|error|keydown|keyup|submit)\s*=|\bstyle\s*=",
        re.IGNORECASE,
    )

    assert parser.inline_style_attributes == 0
    assert "/static/vendor/lucide-0.468.0.min.js" in page_source
    assert not inline_code.search(page_source + script_source)
    assert 'data-manager-action="refresh"' in page_source
    assert "data-manager-action" in script_source
    assert "/api/v1/gerencia/dashboard" in script_source
    assert "icon.dataset.lucide = \"star\"" in script_source
    assert not any(
        0x1F300 <= ord(char) <= 0x1FAFF or 0x2600 <= ord(char) <= 0x27BF
        for char in page_source + script_source
    )


def test_landing_uses_lucide_and_safe_dynamic_content_without_inline_code():
    page_path = STATIC_DIR / "index.html"
    page_source = page_path.read_text(encoding="utf-8")
    parser = parse_styles(page_path)
    inline_code = re.compile(
        r"\bon(?:click|input|change|error|keydown|keyup|submit)\s*=|\bstyle\s*=",
        re.IGNORECASE,
    )

    assert parser.inline_style_attributes == 0
    assert "/static/vendor/lucide-0.468.0.min.js" in page_source
    assert not inline_code.search(page_source)
    assert "data-landing-slide" in page_source
    assert "getLandingCategoryIcon(c.icono)" in page_source
    assert 'escapeLandingHtml(r.comentario)' in page_source
    assert 'escapeLandingHtml(r.nombre_cliente || "Cliente")' in page_source
    assert "/api/v1/cliente/promociones" in page_source
    assert "/api/v1/cliente/productos" in page_source
    assert "/api/v1/cliente/resenas" in page_source
    assert not any(
        0x1F300 <= ord(char) <= 0x1FAFF or 0x2600 <= ord(char) <= 0x27BF
        for char in page_source
    )


def test_service_worker_precache_assets_exist_and_vendor_is_self_hosted():
    worker = (STATIC_DIR / "sw.js").read_text(encoding="utf-8")
    client_page = (STATIC_DIR / "cliente" / "app.html").read_text(encoding="utf-8")
    assets = re.findall(r'^\s*"(/static/[^"]+)"\s*,?$', worker, re.MULTILINE)

    assert assets
    for asset in assets:
        assert (STATIC_DIR / asset.removeprefix("/static/")).is_file(), (
            f"Missing Service Worker precache asset: {asset}"
        )

    assert "/static/vendor/leaflet/leaflet.js" in client_page
    assert "/static/vendor/leaflet/leaflet.css" in client_page
    assert "/static/vendor/html5-qrcode-2.3.8.min.js" in client_page
    assert "unpkg.com/leaflet" not in client_page
    assert "unpkg.com/html5-qrcode" not in client_page
    assert "/static/css/pages/cliente-app.css" in worker
    assert "/static/css/utilities.css" in worker
    assert "/static/images/logo-donde.png" in worker
    assert 'fetch(request, { cache: "no-store" })' in worker
    assert 'caches.match(request, { ignoreSearch: true })' in worker


def test_login_story_video_playlist_respects_reduced_motion_and_visibility():
    page = (STATIC_DIR / "login.html").read_text(encoding="utf-8")
    script = (STATIC_DIR / "js" / "login-story-video.js").read_text(encoding="utf-8")
    worker = (STATIC_DIR / "sw.js").read_text(encoding="utf-8")

    assert 'id="login-story-video"' in page
    assert 'poster="/static/images/pwa-icon.jpeg"' in page
    video_markup = page[page.index('<video'):page.index("</video>")]
    assert 'aria-hidden="true"' in video_markup
    assert not re.search(r"\bloop\b", video_markup)
    assert "prefers-reduced-motion: reduce" in script
    assert 'document.addEventListener("visibilitychange"' in script
    assert "video.loop = false" in script
    for index in range(1, 4):
        assert f"/static/video/login/login-story-{index}.mp4" in script
    assert "/static/video/login/" not in worker


def test_admin_dashboard_reports_connection_and_data_freshness_states():
    page = (STATIC_DIR / "admin" / "index.html").read_text(encoding="utf-8")
    script = (STATIC_DIR / "js" / "admin-toon.js").read_text(encoding="utf-8")
    socket = (STATIC_DIR / "js" / "websocket.js").read_text(encoding="utf-8")
    shell = (STATIC_DIR / "js" / "appShell.js").read_text(encoding="utf-8")

    assert 'id="admin-dashboard-data-status"' in page
    assert 'role="status" aria-live="polite"' in page
    assert 'setDashboardDataStatus("stale"' in script
    assert 'setDashboardDataStatus("error"' in script
    assert 'window.addEventListener("offline"' in script
    assert 'window.addEventListener("online"' in script
    for state in ("connected", "reconnecting", "offline", "unauthorized", "forbidden"):
        assert f'"{state}"' in socket
    assert "donde-david:connection-state" in shell
    assert '>—</div>' in page[page.index('id="modal-ops-mesas"'):page.index('id="modal-ops-caja"')]
    assert 'getDashboardMetric("mesas_ocupadas")' in script
    assert 'if (!res.ok) throw new Error(`HTTP ${res.status}`);' in script
    assert 'data-admin-action="openRealtimeOpsModal"' in script


def test_pwa_manifest_does_not_force_portrait_orientation():
    manifest = (STATIC_DIR / "manifest.json").read_text(encoding="utf-8")
    assert '"orientation"' not in manifest
    assert '"/static/images/pwa-icon.jpeg"' in manifest


def test_client_login_modal_accessibility_hooks_survive_shared_modal_helpers():
    client_script = (STATIC_DIR / "js" / "cliente-toon.js").read_text(encoding="utf-8")
    shell_script = (STATIC_DIR / "js" / "appShell.js").read_text(encoding="utf-8")

    assert "function openClientLoginModal()" in client_script
    assert "function closeClientLoginModal(restoreFocus = true)" in client_script
    assert 'window.openClientLoginModal()' in shell_script
    assert 'window.closeClientLoginModal(restoreFocus)' in shell_script
