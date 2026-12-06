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

    assert parser.inline_style_attributes == 0
    assert any(urlsplit(href).path == "/static/css/login.css" for href in parser.stylesheet_links)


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
