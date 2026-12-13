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

    assert parser.inline_style_attributes == 0
    assert any(urlsplit(href).path == "/static/css/login.css" for href in parser.stylesheet_links)
    assert "lucide@0.468.0" in source
    assert "forgot-password-toggle" in source
    assert not re.search(r"\bon(?:click|input|change|error|keydown|submit)\s*=", source, re.IGNORECASE)
    assert not any(
        0x1F300 <= ord(char) <= 0x1FAFF or 0x2600 <= ord(char) <= 0x27BF
        for char in source
    )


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

    assert "lucide@0.468.0" in page_source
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

    assert "lucide@0.468.0" in page_source
    assert 'id="pos-tip-amount"' in page_source
    assert 'type="number" id="pos-tip-amount"' in page_source
    assert re.findall(r'data-caja-args="\[(1|2|5)\]"', page_source)[:3] == ["1", "2", "5"]
    assert "Sin propina</button>" not in page_source
    assert "setPosTipPct" not in script_source
    assert "posTipPct" not in script_source
    assert "let posTipAmount = 0" in script_source
    assert "propina: tipAmount" in script_source
    assert 'data-lucide="search"' in page_source
    assert "window.lucide.createIcons()" in script_source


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
        assert "lucide@0.468.0" in page_source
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
    assert 'data-kds-action="updateOrderStatus"' in script_sources["kitchen"]
    assert 'data-mesero-action="marcarPedidoEntregado"' in script_sources["waiter"]


def test_shared_notifications_use_delegated_events_and_no_inline_styles():
    source = (STATIC_DIR / "js" / "websocket.js").read_text(encoding="utf-8")

    assert not re.search(r"\bonclick\s*=|\bstyle\s*=", source, re.IGNORECASE)
    assert "data-priority-alert-ack" in source
    assert "icon.dataset.lucide = iconName" in source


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
    assert "lucide@0.468.0" in page_source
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
    assert 'CACHE_NAME = "donde-david-pwa-v62"' in (STATIC_DIR / "sw.js").read_text(encoding="utf-8")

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
    assert "lucide@0.468.0" in page_source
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
    assert "lucide@0.468.0" in page_source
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
    assert "lucide@0.468.0" in page_source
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
