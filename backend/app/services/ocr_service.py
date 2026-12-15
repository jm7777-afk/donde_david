"""OCR y extracción estructurada de comprobantes de Pago Móvil (Venezuela)."""

import importlib
import json
import logging
import re
from io import BytesIO
from typing import Any, Dict, Optional

import httpx

from backend.app.core.config import settings

logger = logging.getLogger(__name__)

SUDEBAN_BANKS = {
    "0102": "Banco de Venezuela",
    "0104": "Venezolano de Crédito",
    "0105": "Banco Mercantil",
    "0108": "BBVA Provincial",
    "0114": "Bancaribe",
    "0115": "Banco Exterior",
    "0128": "Banco Caroní",
    "0134": "Banesco",
    "0137": "Banco Sofitasa",
    "0138": "Banco Plaza",
    "0151": "BFC Banco Fondo Común",
    "0156": "100% Banco",
    "0157": "DelSur",
    "0163": "Banco del Tesoro",
    "0166": "Banco Agrícola",
    "0168": "Bancrecer",
    "0169": "Mi Banco",
    "0171": "Banco Activo",
    "0172": "Bancamiga",
    "0174": "Banplus",
    "0175": "Banco Bicentenario",
    "0177": "BANFANB",
    "0191": "BNC Banco Nacional de Crédito",
}

BANK_NAME_KEYWORDS = [
    ("banesco", "Banesco"),
    ("mercantil", "Banco Mercantil"),
    ("venezuela", "Banco de Venezuela"),
    ("bdv", "Banco de Venezuela"),
    ("provincial", "BBVA Provincial"),
    ("bbva", "BBVA Provincial"),
    ("bancamiga", "Bancamiga"),
    ("bnc", "BNC Banco Nacional de Crédito"),
    ("tesoro", "Banco del Tesoro"),
    ("bancaribe", "Bancaribe"),
    ("exterior", "Banco Exterior"),
    ("banplus", "Banplus"),
    ("bicentenario", "Banco Bicentenario"),
    ("fondo comun", "BFC Banco Fondo Común"),
    ("bfc", "BFC Banco Fondo Común"),
    ("plaza", "Banco Plaza"),
    ("caroni", "Banco Caroní"),
    ("activo", "Banco Activo"),
    ("delsur", "DelSur"),
    ("sofitasa", "Banco Sofitasa"),
    ("bancrecer", "Bancrecer"),
    ("100% banco", "100% Banco"),
]


def parse_pago_movil_text(raw_text: str) -> Dict[str, Any]:
    """Extrae banco, referencia (y sus últimos 4 dígitos) y monto desde texto OCR."""
    text = (raw_text or "").strip()
    lowered = text.lower()

    banco_detectado: Optional[str] = None
    for keyword, label in BANK_NAME_KEYWORDS:
        if keyword in lowered:
            banco_detectado = label
            break
    if not banco_detectado:
        for code, label in SUDEBAN_BANKS.items():
            if re.search(rf"\b{code}\b", text):
                banco_detectado = f"{label} ({code})"
                break

    referencia_completa: Optional[str] = None
    ref_patterns = [
        r"(?:ref(?:erencia)?|operaci[oó]n|nro\.?|comprobante|secuencia|recibo)\s*[:#\-]?\s*([0-9]{4,20})",
        r"#\s*([0-9]{4,20})",
    ]
    for pattern in ref_patterns:
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if match:
            referencia_completa = match.group(1)
            break

    if not referencia_completa:
        # Buscar secuencias largas (6-16 dígitos) excluyendo teléfonos celulares 04xx y códigos de banco 01xx
        candidates = re.findall(r"\b([0-9]{6,16})\b", text)
        for cand in candidates:
            if cand.startswith(("0412", "0414", "0424", "0416", "0426")):
                continue
            referencia_completa = cand
            break

    referencia_ultimos_4 = referencia_completa[-4:] if referencia_completa else None

    monto_detectado: Optional[str] = None
    monto_match = re.search(
        r"(?:bs\.?|ves|monto|total)\s*[:\-]?\s*([0-9]{1,3}(?:[.,][0-9]{3})*(?:[.,][0-9]{2})|[0-9]+(?:[.,][0-9]{2}))",
        text,
        flags=re.IGNORECASE,
    )
    if monto_match:
        monto_detectado = monto_match.group(1)

    telefono_destino_match = re.search(
        r"(?:tel[eé]fono|m[oó]vil|celular)\s+(?:de\s+)?(?:destino|beneficiario|receptor)"
        r"\s*[:#\-]?\s*([+]?[0-9][0-9\s\-().]{7,20}[0-9])",
        text,
        flags=re.IGNORECASE,
    )
    rif_destino_match = re.search(
        r"(?:rif|r\.i\.f\.)\s+(?:de\s+)?(?:destino|beneficiario|receptor)"
        r"\s*[:#\-]?\s*([JVEG]\s*[-.]?\s*[0-9][0-9.\-]{7,15})",
        text,
        flags=re.IGNORECASE,
    )

    return {
        "banco_detectado": banco_detectado,
        "referencia_completa": referencia_completa,
        "referencia_4_digitos": referencia_ultimos_4,
        "monto_detectado": monto_detectado,
        "telefono_destino_detectado": (
            re.sub(r"\D", "", telefono_destino_match.group(1))
            if telefono_destino_match else None
        ),
        "rif_destino_detectado": (
            re.sub(r"[^A-Za-z0-9]", "", rif_destino_match.group(1)).upper()
            if rif_destino_match else None
        ),
        "texto_extraido": text[:1500],
    }


async def extract_pago_movil_ocr(
    content: bytes,
    filename: str = "captura.png",
    content_type: str = "image/png",
) -> Dict[str, Any]:
    """Ejecuta OCR sobre la captura mediante API externa configurada o pytesseract local."""
    if settings.OCR_SPACE_API_KEY and settings.OCR_API_URL:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    settings.OCR_API_URL,
                    data={
                        "apikey": settings.OCR_SPACE_API_KEY,
                        "language": "spa",
                        "isOverlayRequired": "false",
                        "OCREngine": "2",
                    },
                    files={"file": (filename or "captura.png", content, content_type or "image/png")},
                )
            if resp.status_code == 200:
                payload = resp.json()
                parsed_results = payload.get("ParsedResults") or []
                raw_text = "\n".join(
                    str(item.get("ParsedText") or "") for item in parsed_results if isinstance(item, dict)
                ).strip()
                extracted = parse_pago_movil_text(raw_text)
                return {
                    **extracted,
                    "estado_ocr": "procesado" if raw_text else "sin_texto",
                    "proveedor": "ocr_space_api",
                    "mensaje": "Datos extraídos mediante OCR API." if raw_text else "No se detectó texto legible en la captura.",
                }
            logger.warning("OCR API respondió HTTP %s", resp.status_code)
        except Exception as exc:
            logger.warning("Error invocando OCR API: %s", exc)

    # Respaldo opcional con pytesseract local si está instalado en el servidor
    try:
        pytesseract_spec = importlib.util.find_spec("pytesseract")
        pil_spec = importlib.util.find_spec("PIL")
        if pytesseract_spec and pil_spec:
            pytesseract = importlib.import_module("pytesseract")
            pil_image = importlib.import_module("PIL.Image")
            image = pil_image.open(BytesIO(content))
            raw_text = (pytesseract.image_to_string(image, lang="spa") or "").strip()
            extracted = parse_pago_movil_text(raw_text)
            return {
                **extracted,
                "estado_ocr": "procesado" if raw_text else "sin_texto",
                "proveedor": "pytesseract",
                "mensaje": "Datos extraídos por OCR local." if raw_text else "No se detectó texto legible en la captura.",
            }
    except Exception as exc:
        logger.warning("Respaldo OCR local no disponible: %s", exc)

    return {
        "banco_detectado": None,
        "referencia_completa": None,
        "referencia_4_digitos": None,
        "monto_detectado": None,
        "texto_extraido": "",
        "estado_ocr": "manual_requerido",
        "proveedor": "ninguno",
        "mensaje": "Captura guardada. Configura OCR_SPACE_API_KEY para lectura automática o verifica los datos desde la imagen.",
    }


def parse_ocr_json(raw_json: Optional[str]) -> Optional[Dict[str, Any]]:
    if not raw_json:
        return None
    try:
        data = json.loads(raw_json)
        return data if isinstance(data, dict) else None
    except (TypeError, json.JSONDecodeError):
        return None
