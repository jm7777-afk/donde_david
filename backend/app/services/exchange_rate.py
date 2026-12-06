import json
import logging
from datetime import datetime, timedelta, timezone
from urllib.error import URLError
from urllib.request import Request, urlopen

from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.models.configuracion import Configuracion

logger = logging.getLogger(__name__)
RATE_CACHE_MINUTES = 30
RATE_MAX_AGE = timedelta(hours=48)


def _get_config(db: Session, key: str) -> Configuracion | None:
    return db.query(Configuracion).filter(Configuracion.clave == key).first()


def _set_config(db: Session, key: str, value: str) -> None:
    config = _get_config(db, key)
    if config is None:
        db.add(Configuracion(clave=key, valor=value))
    else:
        config.valor = value


def _read_saved_rate(db: Session) -> dict:
    rate = _get_config(db, "tasa_cambio_bs")
    source = _get_config(db, "tasa_fuente")
    updated = _get_config(db, "tasa_actualizada_at")
    if rate is None:
        return {"tasa_cambio_bs": None, "tasa_fuente": None, "tasa_actualizada_at": None}
    return {
        "tasa_cambio_bs": float(rate.valor),
        "tasa_fuente": source.valor if source else "Manual (origen sin registrar)",
        "tasa_actualizada_at": updated.valor if updated else None,
    }


def _parse_currency_provider_rate(api_url: str, expected_currency: str) -> tuple[float, datetime]:
    request = Request(
        api_url,
        headers={"Accept": "application/json", "User-Agent": "DondeDavid/2.0"},
    )
    with urlopen(request, timeout=5) as response:
        data = json.loads(response.read().decode("utf-8"))

    if not isinstance(data, dict) or data.get("moneda") != expected_currency or data.get("fuente") != "oficial":
        raise ValueError(f"El proveedor no devolvió una tasa oficial {expected_currency} reconocible.")
    rate = float(data.get("promedio") or 0)
    if not 0 < rate < 1_000_000:
        raise ValueError("La tasa recibida está fuera de rango.")

    updated = datetime.fromisoformat(data["fechaActualizacion"].replace("Z", "+00:00"))
    if updated.tzinfo is None:
        updated = updated.replace(tzinfo=timezone.utc)
    now = datetime.now(timezone.utc)
    if updated > now + timedelta(minutes=10) or now - updated > RATE_MAX_AGE:
        raise ValueError("La tasa del proveedor está vencida o tiene una fecha futura.")
    return rate, updated.astimezone(timezone.utc)


def _parse_provider_rate() -> tuple[float, datetime]:
    return _parse_currency_provider_rate(settings.BCV_RATE_API_URL, "USD")


def _parse_eur_provider_rate() -> tuple[float, datetime]:
    return _parse_currency_provider_rate(settings.EUR_RATE_API_URL, "EUR")


def get_bcv_rate(db: Session, force_refresh: bool = False) -> dict:
    saved = _read_saved_rate(db)
    now = datetime.now(timezone.utc)
    if saved["tasa_cambio_bs"] and saved["tasa_fuente"] == "Manual (administrador)" and not force_refresh:
        return {**saved, "tasa_estado": "manual", "tasa_respaldo": True, "changed": False}
    if saved["tasa_cambio_bs"] and saved["tasa_actualizada_at"] and not force_refresh:
        try:
            updated = datetime.fromisoformat(saved["tasa_actualizada_at"].replace("Z", "+00:00"))
            if updated.tzinfo is None:
                updated = updated.replace(tzinfo=timezone.utc)
            if saved["tasa_fuente"] == "DolarApi (fuente oficial)" and now - updated < timedelta(minutes=RATE_CACHE_MINUTES):
                return {**saved, "tasa_estado": "actualizada", "tasa_respaldo": False, "changed": False}
        except ValueError:
            logger.warning("Stored exchange-rate timestamp is invalid; refreshing from provider.")

    try:
        previous_rate = saved["tasa_cambio_bs"]
        rate, updated = _parse_provider_rate()
        timestamp = updated.isoformat()
        _set_config(db, "tasa_cambio_bs", f"{rate:.4f}")
        _set_config(db, "tasa_fuente", "DolarApi (fuente oficial)")
        _set_config(db, "tasa_actualizada_at", timestamp)
        db.commit()
        changed = previous_rate is None or abs(float(previous_rate) - float(rate)) > 1e-4
        return {
            "tasa_cambio_bs": rate,
            "tasa_fuente": "DolarApi (fuente oficial)",
            "tasa_actualizada_at": timestamp,
            "tasa_estado": "actualizada",
            "tasa_respaldo": False,
            "changed": changed,
        }
    except (URLError, TimeoutError, ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
        logger.warning("BCV rate provider unavailable or invalid: %s", exc)
        db.rollback()
        saved = _read_saved_rate(db)
        if saved["tasa_cambio_bs"] is not None:
            return {**saved, "tasa_estado": "respaldo", "tasa_respaldo": True, "changed": False}
        return {
            **saved,
            "tasa_estado": "no_disponible",
            "tasa_respaldo": True,
            "changed": False,
        }


def save_manual_rate(db: Session, rate: float) -> dict:
    if not 0 < rate < 1_000_000:
        raise ValueError("La tasa debe ser mayor que cero y menor que 1.000.000.")
    previous_rate = _read_saved_rate(db)["tasa_cambio_bs"]
    timestamp = datetime.now(timezone.utc).isoformat()
    _set_config(db, "tasa_cambio_bs", f"{rate:.4f}")
    _set_config(db, "tasa_fuente", "Manual (administrador)")
    _set_config(db, "tasa_actualizada_at", timestamp)
    db.commit()
    changed = previous_rate is None or abs(float(previous_rate) - float(rate)) > 1e-4
    return {
        "tasa_cambio_bs": rate,
        "tasa_fuente": "Manual (administrador)",
        "tasa_actualizada_at": timestamp,
        "tasa_estado": "manual",
        "tasa_respaldo": True,
        "changed": changed,
    }


def _read_saved_eur_rate(db: Session) -> dict:
    rate = _get_config(db, "tasa_cambio_eur")
    source = _get_config(db, "tasa_eur_fuente")
    updated = _get_config(db, "tasa_eur_actualizada_at")
    if rate is None:
        return {"tasa_cambio_eur": None, "tasa_eur_fuente": None, "tasa_eur_actualizada_at": None}
    try:
        numeric_val = float(rate.valor)
    except ValueError:
        numeric_val = None
    return {
        "tasa_cambio_eur": numeric_val,
        "tasa_eur_fuente": source.valor if source else "Manual (origen sin registrar)",
        "tasa_eur_actualizada_at": updated.valor if updated else None,
    }


def get_eur_rate(db: Session, force_refresh: bool = False) -> dict:
    saved = _read_saved_eur_rate(db)
    now = datetime.now(timezone.utc)
    if saved["tasa_cambio_eur"] and saved["tasa_eur_fuente"] == "Manual (administrador)" and not force_refresh:
        return {**saved, "tasa_estado": "manual", "tasa_respaldo": True, "changed": False}
    if saved["tasa_cambio_eur"] and saved["tasa_eur_actualizada_at"] and not force_refresh:
        try:
            updated = datetime.fromisoformat(saved["tasa_eur_actualizada_at"].replace("Z", "+00:00"))
            if updated.tzinfo is None:
                updated = updated.replace(tzinfo=timezone.utc)
            if saved["tasa_eur_fuente"] == "DolarApi EUR (fuente oficial)" and now - updated < timedelta(minutes=RATE_CACHE_MINUTES):
                return {**saved, "tasa_estado": "actualizada", "tasa_respaldo": False, "changed": False}
        except ValueError:
            pass

    try:
        previous_rate = saved["tasa_cambio_eur"]
        rate, updated = _parse_eur_provider_rate()
        timestamp = updated.isoformat()
        _set_config(db, "tasa_cambio_eur", f"{rate:.4f}")
        _set_config(db, "tasa_eur_fuente", "DolarApi EUR (fuente oficial)")
        _set_config(db, "tasa_eur_actualizada_at", timestamp)
        db.commit()
        changed = previous_rate is None or abs(float(previous_rate) - float(rate)) > 1e-4
        return {
            "tasa_cambio_eur": rate,
            "tasa_eur_fuente": "DolarApi EUR (fuente oficial)",
            "tasa_eur_actualizada_at": timestamp,
            "tasa_estado": "actualizada",
            "tasa_respaldo": False,
            "changed": changed,
        }
    except (URLError, TimeoutError, ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
        logger.warning("EUR rate provider unavailable or invalid: %s", exc)
        db.rollback()
        saved = _read_saved_eur_rate(db)
        if saved["tasa_cambio_eur"] is not None:
            return {**saved, "tasa_estado": "respaldo", "tasa_respaldo": True, "changed": False}
        return {
            **saved,
            "tasa_estado": "no_disponible",
            "tasa_respaldo": True,
            "changed": False,
        }


def get_extra_currencies(db: Session) -> list[dict]:
    row = _get_config(db, "divisas_json")
    if not row or not row.valor:
        return []
    try:
        parsed = json.loads(row.valor)
        if not isinstance(parsed, list):
            return []
        result = []
        for item in parsed:
            if not isinstance(item, dict):
                continue
            code = str(item.get("codigo") or "").strip().upper()[:10]
            name = str(item.get("nombre") or code).strip()[:60]
            try:
                rate = float(item.get("tasa_bs") or 0)
            except (TypeError, ValueError):
                rate = 0
            if code and rate > 0:
                result.append({
                    "codigo": code,
                    "nombre": name or code,
                    "tasa_bs": round(rate, 4),
                    "simbolo": str(item.get("simbolo") or code).strip()[:10],
                })
        return result
    except json.JSONDecodeError:
        return []
