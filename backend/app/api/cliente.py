import hashlib
import json
import logging
import math
import os
import re
import secrets
import hmac
import uuid
from typing import List, Optional
from decimal import Decimal, InvalidOperation
from fastapi import APIRouter, Depends, File, Header, HTTPException, Request, Response, UploadFile, status, Query
from sqlalchemy import func
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.core.rate_limit import limiter
from backend.app.core.security import get_current_user_optional, get_current_user
from backend.app.services.exchange_rate import get_bcv_rate, get_eur_rate, get_extra_currencies
from backend.app.services.ocr_service import extract_pago_movil_ocr
from backend.app.models.categoria import Categoria
from backend.app.models.producto import Producto
from backend.app.models.pedido import Pedido
from backend.app.models.detalle_pedido import DetallePedido
from backend.app.models.turno import Turno
from backend.app.models.configuracion import Configuracion
from backend.app.models.promocion import Promocion
from backend.app.models.puntos_log import PuntosLog
from backend.app.models.usuario import Usuario
from backend.app.models.mesa import Mesa
from backend.app.models.guia_item import GuiaItem
from backend.app.models.resena import Resena
from backend.app.models.publicacion import Publicacion
from backend.app.models.movimiento_inventario import MovimientoInventario
from backend.app.models.favorito_cliente import FavoritoCliente
from backend.app.models.archivo_media import ArchivoMedia
from backend.app.schemas.schemas import (
    CategoriaOut,
    ProductoOut,
    PedidoCreate,
    PedidoCreadoOut,
    OTPVerifyRequest,
    ResenaCreate,
    ResenaPedidoCreate,
    ResenaOut,
    PublicacionOut,
    CambiarMesaRequest,
    SolicitudMesaCreate,
    CuponValidarRequest,
)
from backend.app.models.solicitud_mesa import SolicitudMesa
from backend.app.websockets.manager import ws_manager
from backend.app.services.tables import has_active_table_orders, parse_table_number, refresh_table_state
from backend.app.services.orders import (
    get_pricing_config,
    prepare_order_items,
    apply_promo_bundles_pricing,
    apply_coupon_discount,
    collect_stock_alerts,
    deduct_order_stock,
    is_promotion_currently_valid,
    validate_store_schedule,
)

router = APIRouter(prefix="/cliente", tags=["Cliente QR / App"])
logger = logging.getLogger(__name__)


def _parse_ocr_amount(value: object) -> Optional[Decimal]:
    raw = re.sub(r"[^0-9.,]", "", str(value or "")).strip()
    if not raw:
        return None
    if "," in raw and "." in raw:
        decimal_separator = "," if raw.rfind(",") > raw.rfind(".") else "."
        grouping_separator = "." if decimal_separator == "," else ","
        raw = raw.replace(grouping_separator, "").replace(decimal_separator, ".")
    elif "," in raw or "." in raw:
        separator = "," if "," in raw else "."
        whole, _, fraction = raw.rpartition(separator)
        raw = f"{whole.replace(separator, '')}.{fraction}" if len(fraction) in (1, 2) else raw.replace(separator, "")
    try:
        amount = Decimal(raw)
    except InvalidOperation:
        return None
    return amount if amount.is_finite() and amount >= 0 else None


def _normalize_payment_identity(value: object) -> str:
    return re.sub(r"[^A-Z0-9]", "", str(value or "").upper())


def _normalize_payment_phone(value: object) -> str:
    digits = re.sub(r"\D", "", str(value or ""))
    if digits.startswith("00"):
        digits = digits[2:]
    if digits.startswith("58"):
        digits = digits[2:]
    if len(digits) == 10 and digits.startswith(("2", "4")):
        digits = f"0{digits}"
    return digits


@router.get("/configuraciones-publicas")
async def get_configuraciones_publicas(db: Session = Depends(get_db)):
    configs = db.query(Configuracion).all()
    res = {c.clave: c.valor for c in configs}
    if res.get("moneda_referencia_tasa") not in {"USD", "EUR"}:
        res["moneda_referencia_tasa"] = "USD"
    rate_status = get_bcv_rate(db)
    if rate_status["tasa_cambio_bs"] is not None:
        res["tasa_cambio_bs"] = str(rate_status["tasa_cambio_bs"])
    res["tasa_fuente"] = rate_status["tasa_fuente"] or ""
    res["tasa_actualizada_at"] = rate_status["tasa_actualizada_at"] or ""
    res["tasa_estado"] = rate_status["tasa_estado"]
    res["tasa_respaldo"] = str(rate_status["tasa_respaldo"]).lower()

    eur_status = get_eur_rate(db)
    if eur_status["tasa_cambio_eur"] is not None:
        res["tasa_cambio_eur"] = str(eur_status["tasa_cambio_eur"])
    res["tasa_eur_fuente"] = eur_status["tasa_eur_fuente"] or ""
    res["tasa_eur_actualizada_at"] = eur_status["tasa_eur_actualizada_at"] or ""
    res["divisas"] = get_extra_currencies(db)

    if rate_status.get("changed") or eur_status.get("changed"):
        await ws_manager.broadcast(
            "TASA_ACTUALIZADA",
            {
                "tasa_cambio_bs": rate_status["tasa_cambio_bs"],
                "tasa_cambio_eur": eur_status["tasa_cambio_eur"],
                "divisas": res["divisas"],
                "origen": "automatica",
                "mensaje": (
                    f"💱 Tasa actualizada automáticamente: "
                    f"USD {rate_status['tasa_cambio_bs'] or '—'} Bs | "
                    f"EUR {eur_status['tasa_cambio_eur'] or '—'} Bs"
                ),
            },
        )
    
    # Public brand and footer copy are configurable from the admin portal.
    public_defaults = {
        "nombre_restaurante": "DONDE DAVID | FAST FOOD",
        "historia_restaurante": "Las mejores hamburguesas artesanales de res 100% preparadas al instante.",
        "direccion_restaurante": "📍 Valencia • Sede Principal",
        "footer_enlaces_titulo": "ENLACES RÁPIDOS",
        "footer_inicio_texto": "🏠 Inicio",
        "footer_menu_texto": "🍔 Menú Interactivo",
        "footer_puntos_texto": "🎁 Puntos de Fidelidad",
        "footer_atencion_titulo": "HORARIO & ATENCIÓN",
        "horario_atencion": "Todos los días: 11:00 AM - 11:00 PM",
        "servicio_restaurante": "Delivery directo & Pedidos QR en mesa",
        "medios_pago_texto": "Pago Móvil • Zelle • Tarjetas • Efectivo",
        "landing_titulo": "¡BUEN SABOR, RÁPIDO Y RECIÉN HECHO!",
        "landing_descripcion": "Hamburguesas artesanales de carne 100% res, perros calientes con toppings crocantes y malteadas heladas. Pide por QR en mesa o solicita delivery.",
    }
    for key, value in public_defaults.items():
        res.setdefault(key, value)

    legacy_names = {"donde david fresh & tasty!", "donde david - fresh & tasty!"}
    if str(res.get("nombre_restaurante", "")).strip().casefold() in legacy_names:
        res["nombre_restaurante"] = public_defaults["nombre_restaurante"]
    legacy_story = str(res.get("historia_restaurante", "")).casefold()
    if "toon gourmet" in legacy_story or "hamburguesas artesanales gigantes" in legacy_story:
        res["historia_restaurante"] = public_defaults["historia_restaurante"]

    if "instagram_link" not in res:
        res["instagram_link"] = "https://instagram.com/dondedavid"
    if "tiktok_link" not in res:
        res["tiktok_link"] = "https://tiktok.com/@dondedavid"
    if "whatsapp_contacto" not in res:
        res["whatsapp_contacto"] = "+502 4112 5554"
    if "costo_empaque" not in res:
        res["costo_empaque"] = "3.00"
    if "costo_delivery" not in res:
        res["costo_delivery"] = "5.00"
    if "tiempo_delivery_estimado_minutos" not in res:
        res["tiempo_delivery_estimado_minutos"] = "30"
    res["google_maps_api_key"] = res.get("google_maps_api_key", "").strip()
    if "impuesto_porcentaje" not in res:
        res["impuesto_porcentaje"] = "16.00"
    if "iva_activo" not in res:
        res["iva_activo"] = "true"
    if "horario_apertura" not in res:
        res["horario_apertura"] = "09:00"
    if "horario_cierre" not in res:
        res["horario_cierre"] = "23:00"
    if "validar_horario_pedidos" not in res:
        res["validar_horario_pedidos"] = "false"
        
    return res

@router.get("/publicaciones", response_model=List[PublicacionOut])
def get_publicaciones_publicas(db: Session = Depends(get_db)):
    return db.query(Publicacion).filter(Publicacion.activo == True).order_by(Publicacion.fecha_creacion.desc()).all()

@router.get("/mesas")
def get_mesas_publicas(db: Session = Depends(get_db)):
    mesas = db.query(Mesa).order_by(Mesa.numero_mesa.asc()).all()
    return [
        {
            "id": m.id,
            "numero_mesa": m.numero_mesa,
            "zona": m.zona or "Salón",
            "capacidad": m.capacidad,
            "estado": m.estado,
        }
        for m in mesas
    ]


@router.get("/promociones")
def get_promociones(db: Session = Depends(get_db)):
    promos = (
        db.query(Promocion)
        .filter(Promocion.activo == True)
        .order_by(Promocion.id.asc())
        .all()
    )
    result = []
    for promo in promos:
        if not is_promotion_currently_valid(promo):
            continue
        linked = [
            {
                "id": prod.id,
                "nombre": prod.nombre,
                "descripcion": prod.descripcion,
                "precio": float(prod.precio or 0),
                "precio_promocion": float(prod.precio_promocion) if prod.precio_promocion is not None else None,
                "imagen_url": prod.imagen_url,
                "categoria_id": prod.categoria_id,
                "disponible": bool(prod.disponible),
                "stock": int(prod.stock or 0),
                "puntos_fidelidad": int(prod.puntos_fidelidad or 0),
                "tiempo_preparacion": int(prod.tiempo_preparacion or 15),
            }
            for prod in (promo.productos or [])
            if prod.activo
        ]
        result.append({
            "id": promo.id,
            "titulo": promo.titulo,
            "descripcion": promo.descripcion,
            "descuento_pct": float(promo.descuento_pct or 0.0),
            "precio_global": float(promo.precio_global) if promo.precio_global is not None else None,
            "tipo_promocion": promo.tipo_promocion or "promo",
            "cantidad_productos": promo.cantidad_productos,
            "codigo_cupon": promo.codigo_cupon,
            "banner_url": promo.banner_url,
            "activo": bool(promo.activo),
            "fecha_inicio": promo.fecha_inicio.isoformat() if promo.fecha_inicio else None,
            "fecha_fin": promo.fecha_fin.isoformat() if promo.fecha_fin else None,
            "dias_semana": promo.dias_semana,
            "hora_inicio": promo.hora_inicio,
            "hora_fin": promo.hora_fin,
            "producto_ids": [item["id"] for item in linked],
            "productos": linked,
        })
    return result


@router.post("/cupones/validar")
def validar_cupon_promocion(data: CuponValidarRequest, db: Session = Depends(get_db)):
    cleaned = data.codigo_cupon.strip()
    promo = db.query(Promocion).filter(
        Promocion.activo == True,
        func.upper(Promocion.codigo_cupon) == cleaned.upper(),
    ).first()
    if not promo or not is_promotion_currently_valid(promo):
        raise HTTPException(status_code=404, detail="Cupón no encontrado o fuera de horario de vigencia.")
    pct = float(promo.descuento_pct or 0.0)
    if pct <= 0 or pct > 100:
        raise HTTPException(status_code=422, detail="Este código pertenece a un combo; agrégalo desde Promociones.")
    promo_pids = [p.id for p in (promo.productos or [])]
    if promo_pids and data.producto_ids and not set(data.producto_ids).intersection(promo_pids):
        raise HTTPException(status_code=422, detail="Ningún producto en tu carrito califica para este cupón.")
    return {
        "valido": True,
        "promocion_id": promo.id,
        "titulo": promo.titulo,
        "codigo_cupon": promo.codigo_cupon,
        "descuento_pct": pct,
        "producto_ids": promo_pids,
    }


@router.get("/favoritos")
def listar_favoritos_cliente(
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    rows = db.query(FavoritoCliente).filter(FavoritoCliente.usuario_id == current_user.id).all()
    return [row.producto_id for row in rows]


@router.post("/favoritos/{producto_id}", status_code=status.HTTP_201_CREATED)
def agregar_favorito_cliente(
    producto_id: int,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    prod = db.query(Producto).filter(Producto.id == producto_id, Producto.activo == True).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")
    existing = db.query(FavoritoCliente).filter(
        FavoritoCliente.usuario_id == current_user.id,
        FavoritoCliente.producto_id == producto_id,
    ).first()
    if not existing:
        db.add(FavoritoCliente(usuario_id=current_user.id, producto_id=producto_id))
        db.commit()
    return {"producto_id": producto_id, "favorito": True}


@router.delete("/favoritos/{producto_id}")
def quitar_favorito_cliente(
    producto_id: int,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    deleted = db.query(FavoritoCliente).filter(
        FavoritoCliente.usuario_id == current_user.id,
        FavoritoCliente.producto_id == producto_id,
    ).delete()
    db.commit()
    return {"producto_id": producto_id, "favorito": False, "eliminado": bool(deleted)}

@router.get("/resenas", response_model=List[ResenaOut])
def get_resenas_publicas(db: Session = Depends(get_db)):
    return db.query(Resena).filter(Resena.activo == True).order_by(Resena.fecha_creacion.desc()).all()

@router.post("/resenas", response_model=ResenaOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/hour")
def crear_resena_publica(
    request: Request,
    response: Response,
    resena_in: ResenaCreate,
    db: Session = Depends(get_db)
):
    nueva = Resena(
        nombre_cliente=resena_in.nombre_cliente,
        comentario=resena_in.comentario,
        estrellas=resena_in.estrellas or 5,
        foto_url=resena_in.foto_url
    )
    db.add(nueva)
    db.commit()
    db.refresh(nueva)
    return nueva

@router.get("/guia")
def get_guia_cliente(tipo: Optional[str] = None, db: Session = Depends(get_db)):
    query = db.query(GuiaItem).filter(GuiaItem.activo == True)
    if tipo:
        query = query.filter(GuiaItem.tipo_vista.in_([tipo, "ambos"]))
    return query.order_by(GuiaItem.orden.asc()).all()

@router.get("/media/{media_id}")
def get_media_cliente(media_id: str, request: Request, db: Session = Depends(get_db)):
    clean_id = (media_id or "").strip()
    if not clean_id or len(clean_id) > 36:
        raise HTTPException(status_code=404, detail="Archivo multimedia no encontrado.")
    media = db.query(ArchivoMedia).filter(ArchivoMedia.id == clean_id).first()
    if not media:
        raise HTTPException(status_code=404, detail="Archivo multimedia no encontrado.")

    data = bytes(media.contenido or b"")
    total_size = len(data)
    base_headers = {
        "Cache-Control": "public, max-age=31536000, immutable",
        "Accept-Ranges": "bytes",
    }
    range_header = (request.headers.get("range") or "").strip()
    if range_header.startswith("bytes=") and total_size > 0:
        spec = range_header[6:].split(",", 1)[0].strip()
        start_str, _, end_str = spec.partition("-")
        try:
            if start_str == "" and end_str:
                suffix = int(end_str)
                start = max(0, total_size - suffix)
                end = total_size - 1
            else:
                start = int(start_str) if start_str else 0
                end = int(end_str) if end_str else total_size - 1
        except ValueError:
            raise HTTPException(status_code=416, detail="Rango inválido.")
        if start < 0 or end < start or start >= total_size:
            raise HTTPException(
                status_code=416,
                detail="Rango fuera de los límites del archivo.",
                headers={"Content-Range": f"bytes */{total_size}"},
            )
        end = min(end, total_size - 1)
        chunk = data[start : end + 1]
        return Response(
            content=chunk,
            status_code=206,
            media_type=media.content_type,
            headers={
                **base_headers,
                "Content-Range": f"bytes {start}-{end}/{total_size}",
                "Content-Length": str(len(chunk)),
            },
        )

    return Response(
        content=data,
        media_type=media.content_type,
        headers={**base_headers, "Content-Length": str(total_size)},
    )


@router.get("/categorias", response_model=List[CategoriaOut])
def get_categorias(db: Session = Depends(get_db)):
    return db.query(Categoria).filter(Categoria.activo == True).order_by(Categoria.orden.asc()).all()

@router.get("/productos", response_model=List[ProductoOut])
def get_productos(categoria_id: Optional[int] = None, search: Optional[str] = None, db: Session = Depends(get_db)):
    query = db.query(Producto).filter(
        Producto.activo == True,
        Producto.disponible == True,
        Producto.stock > 0,
    )
    if categoria_id:
        query = query.filter(Producto.categoria_id == categoria_id)
    if search:
        query = query.filter(Producto.nombre.ilike(f"%{search}%"))
    return query.all()

MAX_PAYMENT_SCREENSHOT_BYTES = 5 * 1024 * 1024


@router.post("/pago-movil/captura")
@limiter.limit("20/hour")
async def upload_pago_movil_captura(
    request: Request,
    response: Response,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    extension = os.path.splitext(file.filename or "")[1].lower()
    supported_images = {
        ".jpg": ("image/jpeg", {"image/jpeg", "image/jpg", "image/pjpeg", "application/octet-stream", ""}, lambda content: content.startswith(b"\xff\xd8\xff")),
        ".jpeg": ("image/jpeg", {"image/jpeg", "image/jpg", "image/pjpeg", "application/octet-stream", ""}, lambda content: content.startswith(b"\xff\xd8\xff")),
        ".png": ("image/png", {"image/png", "image/x-png", "application/octet-stream", ""}, lambda content: content.startswith(b"\x89PNG\r\n\x1a\n")),
        ".webp": ("image/webp", {"image/webp", "application/octet-stream", ""}, lambda content: content.startswith(b"RIFF") and content[8:12] == b"WEBP"),
    }
    file_type = supported_images.get(extension)
    raw_mime = (file.content_type or "").split(";")[0].strip().lower()
    if not file_type or raw_mime not in file_type[1]:
        raise HTTPException(status_code=415, detail="Solo se permiten capturas en imagen (JPG, PNG o WEBP).")

    content = await file.read(MAX_PAYMENT_SCREENSHOT_BYTES + 1)
    if len(content) > MAX_PAYMENT_SCREENSHOT_BYTES:
        raise HTTPException(status_code=413, detail="La captura supera el límite de 5 MB.")
    if not content or not file_type[2](content):
        raise HTTPException(status_code=415, detail="El archivo no corresponde a una imagen válida.")

    media_id = uuid.uuid4().hex
    clean_filename = os.path.basename(file.filename or f"pago_movil_{media_id}{extension}")[:250]
    media_record = ArchivoMedia(
        id=media_id,
        nombre_archivo=clean_filename,
        content_type=file_type[0],
        tamano_bytes=len(content),
        contenido=content,
        tipo_uso="pago_movil",
    )
    db.add(media_record)
    db.commit()

    ocr_data = await extract_pago_movil_ocr(content, clean_filename, file_type[0])
    return {
        "url": f"/api/v1/cliente/media/{media_id}",
        "media_id": media_id,
        "content_type": file_type[0],
        "ocr": ocr_data,
    }


@router.post("/pedidos", response_model=PedidoCreadoOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("20/hour")
async def crear_pedido(
    request: Request,
    response: Response,
    pedido_in: PedidoCreate, 
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user_optional)
):
    if not pedido_in.detalles or len(pedido_in.detalles) == 0:
        raise HTTPException(status_code=400, detail="El pedido debe contener productos.")
    validate_store_schedule(db)
    
    pricing = get_pricing_config(db)
    tax_rate = pricing["tax_rate"]
    delivery_fee = pricing["delivery_fee"] if pedido_in.tipo == "delivery" else 0.0
    costo_empaque_val = pricing["package_fee"] if pedido_in.tipo == "llevar" else 0.0

    deferred_payment = pedido_in.tipo == "mesa" and pedido_in.modo_pago == "PAGAR_DESPUES"
    if pedido_in.modo_pago not in {"PAGAR_ANTES", "PAGAR_DESPUES"}:
        raise HTTPException(status_code=422, detail="La modalidad de cobro no es válida.")
    if pedido_in.modo_pago == "PAGAR_DESPUES" and pedido_in.tipo != "mesa":
        raise HTTPException(status_code=422, detail="La cuenta abierta solo está disponible para pedidos en mesa.")
    metodo_pago = None if deferred_payment else (pedido_in.metodo_pago or "Efectivo")
    moneda_pago = pedido_in.moneda_pago or "USD"
    if not deferred_payment and metodo_pago not in {"Pago Móvil", "Efectivo", "Punto de Venta"}:
        raise HTTPException(status_code=422, detail="Método de pago no admitido.")
    mobile_pay_ocr_str: Optional[str] = None
    cleaned_banco_origen: Optional[str] = None
    cleaned_captura_url: Optional[str] = None
    cleaned_ref: Optional[str] = None
    if not deferred_payment and metodo_pago == "Pago Móvil":
        cleaned_ref = (pedido_in.referencia_pago or "").strip()
        cleaned_banco_origen = (pedido_in.banco_origen or "").strip()
        cleaned_captura_url = (pedido_in.captura_pago_url or "").strip()
        if moneda_pago != "VES":
            raise HTTPException(status_code=422, detail="Pago Móvil requiere moneda Bs. (VES).")
        if len(cleaned_banco_origen) < 2:
            raise HTTPException(status_code=422, detail="Debes indicar el banco origen de tu Pago Móvil.")
        if not re.fullmatch(r"\d{4}", cleaned_ref):
            raise HTTPException(
                status_code=422,
                detail="Ingresa exactamente los últimos 4 dígitos numéricos de la referencia.",
            )
        if not cleaned_captura_url.startswith("/api/v1/cliente/media/"):
            raise HTTPException(
                status_code=422,
                detail="Debes adjuntar la captura de pantalla del Pago Móvil.",
            )
        existing_ref = (
            db.query(Pedido.id)
            .filter(
                Pedido.metodo_pago == "Pago Móvil",
                Pedido.referencia_pago == cleaned_ref,
                Pedido.estado != "CANCELADO",
                Pedido.estado_pago != "RECHAZADO",
            )
            .first()
        )
        if existing_ref:
            raise HTTPException(
                status_code=409,
                detail=f"La referencia {cleaned_ref} ya fue registrada anteriormente en un Pago Móvil.",
            )
        required_bank_config = db.query(Configuracion).filter(
            Configuracion.clave.in_([
                "pago_movil_banco",
                "pago_movil_telefono",
                "pago_movil_rif",
                "pago_movil_titular",
            ])
        ).all()
        if len(required_bank_config) != 4 or any(not item.valor.strip() for item in required_bank_config):
            raise HTTPException(status_code=409, detail="El restaurante todavía no configuró los datos de Pago Móvil.")

        media_id = cleaned_captura_url.rsplit("/", 1)[-1].split("?")[0]
        media_row = db.query(ArchivoMedia).filter(
            ArchivoMedia.id == media_id,
            ArchivoMedia.tipo_uso == "pago_movil",
        ).first()
        if not media_row:
            raise HTTPException(status_code=422, detail="La captura de Pago Móvil no existe o no es válida.")
        ocr_payload = await extract_pago_movil_ocr(
            bytes(media_row.contenido),
            media_row.nombre_archivo,
            media_row.content_type,
        )
        if not isinstance(ocr_payload, dict):
            raise HTTPException(status_code=422, detail="No se pudieron verificar los datos de la captura.")
        ocr_ref = str(ocr_payload.get("referencia_4_digitos") or "").strip()
        if ocr_ref and ocr_ref != cleaned_ref:
            raise HTTPException(status_code=422, detail="La referencia ingresada no coincide con la captura.")
        mobile_pay_ocr_str = json.dumps(ocr_payload, ensure_ascii=False)
    elif not deferred_payment and (pedido_in.referencia_pago or pedido_in.banco_origen or pedido_in.captura_pago_url):
        raise HTTPException(status_code=422, detail="Los datos de Pago Móvil solo aplican al seleccionar Pago Móvil.")

    rate_status = get_bcv_rate(db) if moneda_pago == "VES" and not deferred_payment else None
    if not deferred_payment and moneda_pago == "VES" and rate_status["tasa_cambio_bs"] is None:
        raise HTTPException(status_code=503, detail="No hay una tasa BCV válida disponible para pagos en bolívares.")
    rate_snapshot = rate_status["tasa_cambio_bs"] if rate_status else None

    turno_activo = db.query(Turno).filter(Turno.activo == True).order_by(Turno.id.desc()).first()
    turno_id = turno_activo.id if turno_activo else None

    # Validar Mesa si es en local
    num_mesa_clean = pedido_in.numero_mesa.strip()
    if pedido_in.tipo == "mesa":
        try:
            mesa_num_val = int(num_mesa_clean.lower().replace("mesa", "").strip())
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="El número de mesa no es válido.") from exc
        mesa_obj = db.query(Mesa).filter(Mesa.numero_mesa == mesa_num_val).with_for_update().first()
        if not mesa_obj:
            raise HTTPException(status_code=404, detail=f"La Mesa #{mesa_num_val} no existe.")
        if mesa_obj.estado in {"OCUPADA", "RESERVADA"} or has_active_table_orders(db, mesa_num_val):
            waiter_request = db.query(SolicitudMesa).filter(
                SolicitudMesa.mesa_id == mesa_obj.id,
                SolicitudMesa.tipo == "LLAMAR_MESERO",
                SolicitudMesa.estado == "PENDIENTE",
            ).order_by(SolicitudMesa.id.desc()).first()
            if not waiter_request:
                waiter_request = SolicitudMesa(
                    mesa_id=mesa_obj.id,
                    usuario_id=current_user.id if current_user else None,
                    tipo="LLAMAR_MESERO",
                    nota="Intento de pedido bloqueado: esta mesa ya tiene un cliente activo.",
                )
                db.add(waiter_request)
                db.commit()
                db.refresh(waiter_request)
            await ws_manager.broadcast("SOLICITUD_MESA", {
                "id": waiter_request.id,
                "mesa": mesa_obj.numero_mesa,
                "tipo": "LLAMAR_MESERO",
                "estado": waiter_request.estado,
                "nota": "La mesa está ocupada y requiere atención del mesero.",
            })
            raise HTTPException(
                status_code=409,
                detail=f"La Mesa #{mesa_num_val} ya está ocupada. Se avisó al mesero; solicita ayuda antes de continuar.",
            )
        if mesa_obj.estado in {"PENDIENTE_LIMPIEZA", "EN_LIMPIEZA"}:
            raise HTTPException(status_code=409, detail="La mesa debe quedar limpia antes de recibir otro pedido.")
        mesa_obj.estado = "OCUPADA"
        mesa_obj.cliente_actual = current_user.nombre if current_user else f"Cliente Mesa {mesa_num_val}"

    products, requested_quantities, stock_before, detalles_db, subtotal_final = prepare_order_items(
        db, pedido_in.detalles
    )
    subtotal_final, descuento_promo = apply_promo_bundles_pricing(
        db, detalles_db, pedido_in.promociones
    )
    subtotal_final, descuento_promo, _applied_coupon = apply_coupon_discount(
        db, detalles_db, pedido_in.codigo_cupon, descuento_promo
    )
    propina_val = round(float(pedido_in.propina or 0.0), 2)
    impuesto_monto = round(subtotal_final * (tax_rate / 100.0), 2)
    total_final = round(subtotal_final + impuesto_monto + delivery_fee + costo_empaque_val + propina_val, 2)

    if not deferred_payment and metodo_pago == "Pago Móvil":
        expected_amount = Decimal(str(round(total_final * rate_snapshot, 2)))
        detected_amount = _parse_ocr_amount(ocr_payload.get("monto_detectado"))
        if detected_amount is not None and abs(detected_amount - expected_amount) > Decimal("0.02"):
            raise HTTPException(
                status_code=422,
                detail=f"El monto de la captura (Bs. {detected_amount:.2f}) no coincide con el total requerido (Bs. {expected_amount:.2f}).",
            )
        configured_values = {item.clave: item.valor.strip() for item in required_bank_config}
        detected_phone = _normalize_payment_phone(ocr_payload.get("telefono_destino_detectado"))
        configured_phone = _normalize_payment_phone(configured_values.get("pago_movil_telefono"))
        if detected_phone and detected_phone != configured_phone:
            raise HTTPException(status_code=422, detail="El teléfono destino de la captura no coincide con el registrado por el restaurante.")
        detected_rif = _normalize_payment_identity(ocr_payload.get("rif_destino_detectado"))
        configured_rif = _normalize_payment_identity(configured_values.get("pago_movil_rif"))
        if detected_rif and detected_rif != configured_rif:
            raise HTTPException(status_code=422, detail="El RIF destino de la captura no coincide con el registrado por el restaurante.")
        ocr_payload["monto_esperado"] = f"{expected_amount:.2f}"
        ocr_payload["coincidencia_monto"] = detected_amount is None or abs(detected_amount - expected_amount) <= Decimal("0.02")
        ocr_payload["coincidencia_referencia"] = bool(ocr_ref and ocr_ref == cleaned_ref)
        mobile_pay_ocr_str = json.dumps(ocr_payload, ensure_ascii=False)

    # Generar código OTP de 6 dígitos
    otp_code = f"{secrets.randbelow(900000) + 100000:06d}"
    tracking_token = secrets.token_urlsafe(32)

    is_mobile_payment = metodo_pago == "Pago Móvil"
    nuevo_pedido = Pedido(
        numero_mesa=(
            num_mesa_clean if pedido_in.tipo == "mesa"
            else "Mostrador" if pedido_in.tipo == "llevar"
            else "Delivery"
        ),
        codigo_qr=pedido_in.codigo_qr,
        token_seguimiento_hash=hashlib.sha256(tracking_token.encode("utf-8")).hexdigest(),
        tipo=pedido_in.tipo or "mesa",
        modo_pago=pedido_in.modo_pago or "PAGAR_ANTES",
        estado="PAGO_PENDIENTE" if is_mobile_payment else "PENDIENTE",
        subtotal=subtotal_final,
        impuesto=impuesto_monto,
        costo_empaque=costo_empaque_val,
        descuento=descuento_promo,
        propina=propina_val,
        total=total_final,
        metodo_pago=metodo_pago,
        estado_pago="PENDIENTE_VALIDACION" if is_mobile_payment else "PENDIENTE",
        moneda_pago=moneda_pago,
        monto_pago=None if deferred_payment else (round(total_final * rate_snapshot, 2) if moneda_pago == "VES" else total_final),
        tasa_cambio_pago=rate_snapshot,
        referencia_pago=cleaned_ref,
        banco_origen=cleaned_banco_origen,
        captura_pago_url=cleaned_captura_url,
        pago_movil_ocr_json=mobile_pay_ocr_str,
        estado_delivery="PENDIENTE" if pedido_in.tipo == "delivery" else None,
        observaciones=pedido_in.observaciones,
        nombre_cliente_delivery=pedido_in.nombre_cliente_delivery or (current_user.nombre if current_user else "Cliente Local"),
        telefono_delivery=pedido_in.telefono_delivery,
        direccion_delivery=pedido_in.direccion_delivery,
        delivery_lat=pedido_in.delivery_lat if pedido_in.tipo == "delivery" else None,
        delivery_lng=pedido_in.delivery_lng if pedido_in.tipo == "delivery" else None,
        nombre_factura=pedido_in.nombre_cliente_delivery or (current_user.nombre if current_user else "Consumidor Final"),
        codigo_otp=otp_code,
        otp_verificado=False,
        codigo_retiro=f"{secrets.randbelow(900000) + 100000:06d}" if pedido_in.tipo == "llevar" else None,
        estado_retiro="PENDIENTE" if pedido_in.tipo == "llevar" else None,
        usuario_id=current_user.id if current_user else None,
        turno_id=turno_id,
        detalles=detalles_db
    )

    db.add(nuevo_pedido)
    db.flush()
    if pedido_in.tipo == "delivery":
        nuevo_pedido.numero_mesa = f"Delivery #{nuevo_pedido.id + 100}"
    touched_insumos = deduct_order_stock(
        db,
        nuevo_pedido.id,
        products,
        requested_quantities,
        stock_before,
        current_user.id if current_user else None,
    )
    stock_alerts = collect_stock_alerts(products, touched_insumos)
    db.commit()
    db.refresh(nuevo_pedido)

    if stock_alerts:
        await ws_manager.broadcast("ALERTA_STOCK_CRITICO", {
            "pedido_id": nuevo_pedido.id,
            "alertas": stock_alerts,
        })

    physical_delivery_payment = (
        nuevo_pedido.tipo == "delivery"
        and nuevo_pedido.metodo_pago in {"Efectivo", "Punto de Venta"}
        and nuevo_pedido.estado_pago == "PENDIENTE"
    )
    if deferred_payment or physical_delivery_payment:
        await ws_manager.broadcast("NUEVO_PEDIDO", {
            "id": nuevo_pedido.id,
            "numero_mesa": nuevo_pedido.numero_mesa,
            "estado": nuevo_pedido.estado,
            "modo_pago": nuevo_pedido.modo_pago,
            "total": nuevo_pedido.total,
            "tipo": nuevo_pedido.tipo,
            "metodo_pago": nuevo_pedido.metodo_pago,
            "moneda_pago": nuevo_pedido.moneda_pago,
            "monto_pago": float(nuevo_pedido.monto_pago or nuevo_pedido.total or 0),
            "detalles_count": len(nuevo_pedido.detalles),
            "fecha": str(nuevo_pedido.fecha_creacion)
        })
    if is_mobile_payment:
        await ws_manager.broadcast("PAGO_MOVIL_PENDIENTE", {
            "id": nuevo_pedido.id,
            "numero_mesa": nuevo_pedido.numero_mesa,
            "total": float(nuevo_pedido.total or 0),
            "monto_pago": float(nuevo_pedido.monto_pago or 0),
            "tipo": nuevo_pedido.tipo,
            "metodo_pago": nuevo_pedido.metodo_pago,
            "moneda_pago": nuevo_pedido.moneda_pago,
            "fecha": str(nuevo_pedido.fecha_creacion),
        })
    elif not deferred_payment:
        await ws_manager.broadcast("PEDIDO_PENDIENTE_COBRO", {
            "id": nuevo_pedido.id,
            "numero_mesa": nuevo_pedido.numero_mesa,
            "total": float(nuevo_pedido.total or 0),
            "metodo_pago": nuevo_pedido.metodo_pago,
            "moneda_pago": nuevo_pedido.moneda_pago,
            "monto_pago": float(nuevo_pedido.monto_pago or nuevo_pedido.total or 0),
            "tipo": nuevo_pedido.tipo,
            "fecha": str(nuevo_pedido.fecha_creacion),
        })

    response_order = PedidoCreadoOut.model_validate(nuevo_pedido)
    response_order.codigo_otp = None
    response_order.token_seguimiento = tracking_token
    return response_order


@router.get("/pedidos/{pedido_id}/seguimiento")
@limiter.limit("30/minute")
def obtener_seguimiento_pedido(
    request: Request,
    response: Response,
    pedido_id: int,
    db: Session = Depends(get_db),
    tracking_token: Optional[str] = Header(default=None, alias="X-Order-Tracking-Token"),
    current_user: Optional[Usuario] = Depends(get_current_user_optional),
):
    pedido = db.query(Pedido).filter(Pedido.id == pedido_id).first()
    if not pedido:
        raise HTTPException(status_code=404, detail="Pedido no encontrado.")

    owns_order = (
        current_user is not None
        and current_user.rol == "cliente"
        and pedido.usuario_id == current_user.id
    )
    has_valid_tracking_token = False
    if tracking_token and pedido.token_seguimiento_hash:
        token_digest = hashlib.sha256(tracking_token.encode("utf-8")).hexdigest()
        has_valid_tracking_token = hmac.compare_digest(token_digest, pedido.token_seguimiento_hash)
    if not owns_order and not has_valid_tracking_token:
        raise HTTPException(status_code=404, detail="Pedido no encontrado.")

    invoice = None
    if pedido.estado_pago == "PAGADO" and pedido.factura_numero:
        invoice = {
            "restaurante": "Donde David - Fresh & Tasty!",
            "factura_numero": pedido.factura_numero,
            "fecha": str(pedido.fecha_creacion),
            "nit_cliente": pedido.nit_cliente or "CF",
            "nombre_factura": pedido.nombre_factura or "Consumidor Final",
            "tipo_pedido": pedido.tipo,
            "numero_mesa": pedido.numero_mesa,
            "direccion_delivery": pedido.direccion_delivery,
            "detalles": [
                {
                    "producto": detail.producto.nombre if detail.producto else "Producto",
                    "cantidad": detail.cantidad,
                    "precio_unitario": float(detail.precio_unitario or 0),
                    "subtotal": float(detail.subtotal or 0),
                }
                for detail in pedido.detalles
            ],
            "subtotal": float(pedido.subtotal or 0),
            "descuento": float(pedido.descuento or 0),
            "propina": float(pedido.propina or 0),
            "impuesto_iva": float(pedido.impuesto or 0),
            "total": float(pedido.total or 0),
            "metodo_pago": pedido.metodo_pago or "Efectivo",
            "pagos_mixtos": json.loads(pedido.pagos_mixtos_json) if pedido.pagos_mixtos_json else [],
            "moneda_pago": pedido.moneda_pago or "USD",
            "monto_pago": float(pedido.monto_pago or pedido.total or 0),
            "tasa_cambio_pago": float(pedido.tasa_cambio_pago) if pedido.tasa_cambio_pago else None,
            "monto_recibido": float(pedido.monto_recibido or pedido.total or 0),
            "cambio": float(pedido.cambio or 0),
        }

    return {
        "id": pedido.id,
        "tipo": pedido.tipo,
        "numero_mesa": pedido.numero_mesa,
        "estado": pedido.estado,
        "estado_pago": pedido.estado_pago,
        "estado_delivery": pedido.estado_delivery,
        "modo_pago": pedido.modo_pago,
        "estado_retiro": pedido.estado_retiro,
        "codigo_retiro": (
            pedido.codigo_retiro
            if pedido.tipo == "llevar"
            and pedido.estado != "CANCELADO"
            and pedido.estado_retiro != "RETIRADO"
            else None
        ),
        "factura": invoice,
        "total": float(pedido.total or 0),
        "subtotal": float(pedido.subtotal or 0),
        "impuesto": float(pedido.impuesto or 0),
        "costo_empaque": float(pedido.costo_empaque or 0),
        "moneda_pago": pedido.moneda_pago,
        "monto_pago": float(pedido.monto_pago) if pedido.monto_pago is not None else None,
        "tasa_cambio_pago": float(pedido.tasa_cambio_pago) if pedido.tasa_cambio_pago is not None else None,
        "metodo_pago": pedido.metodo_pago,
        "fecha_creacion": pedido.fecha_creacion,
        "fecha_pago": pedido.fecha_pago,
        "fecha_entrega": pedido.fecha_entrega,
        "fecha_retiro": pedido.fecha_retiro,
        "direccion_delivery": pedido.direccion_delivery,
        "delivery_lat": float(pedido.delivery_lat) if pedido.delivery_lat is not None else None,
        "delivery_lng": float(pedido.delivery_lng) if pedido.delivery_lng is not None else None,
        "repartidor_lat": float(pedido.repartidor_lat) if pedido.repartidor_lat is not None else None,
        "repartidor_lng": float(pedido.repartidor_lng) if pedido.repartidor_lng is not None else None,
        "ubicacion_repartidor_actualizada_at": pedido.ubicacion_repartidor_actualizada_at,
        "repartidor_nombre": (
            f"{pedido.repartidor.nombre} {pedido.repartidor.apellido}"
            if pedido.repartidor else None
        ),
        "repartidor_telefono": pedido.repartidor.telefono if pedido.repartidor else None,
        "codigo_otp": (
            pedido.codigo_otp
            if pedido.tipo == "delivery"
            and pedido.estado != "CANCELADO"
            and pedido.estado_delivery == "EN_CAMINO"
            else None
        ),
    }


@router.post("/pedidos/{pedido_id}/resena", response_model=ResenaOut, status_code=status.HTTP_201_CREATED)
async def crear_resena_pedido(
    pedido_id: int,
    data: ResenaPedidoCreate,
    db: Session = Depends(get_db),
    tracking_token: Optional[str] = Header(default=None, alias="X-Order-Tracking-Token"),
    current_user: Optional[Usuario] = Depends(get_current_user_optional),
):
    pedido = db.query(Pedido).filter(Pedido.id == pedido_id).first()
    if not pedido:
        raise HTTPException(status_code=404, detail="Pedido no encontrado.")

    owns_order = (
        current_user is not None
        and current_user.rol == "cliente"
        and pedido.usuario_id == current_user.id
    )
    has_valid_tracking_token = False
    if tracking_token and pedido.token_seguimiento_hash:
        token_digest = hashlib.sha256(tracking_token.encode("utf-8")).hexdigest()
        has_valid_tracking_token = hmac.compare_digest(token_digest, pedido.token_seguimiento_hash)
    if not owns_order and not has_valid_tracking_token:
        raise HTTPException(status_code=403, detail="No autorizado para calificar este pedido.")

    if pedido.estado not in {"LISTO", "COBRADO", "ENTREGADO"} and pedido.estado_pago != "PAGADO":
        raise HTTPException(status_code=409, detail="Podrás calificar el pedido cuando esté listo o entregado.")

    if db.query(Resena).filter(Resena.pedido_id == pedido_id).first():
        raise HTTPException(status_code=409, detail="Este pedido ya fue calificado.")

    reviewer_name = (
        (data.nombre_cliente or "").strip()
        or (f"{current_user.nombre} {current_user.apellido}".strip() if current_user else "")
        or (pedido.nombre_cliente_delivery or "Cliente Donde David")
    )
    nueva = Resena(
        pedido_id=pedido.id,
        usuario_id=current_user.id if current_user else pedido.usuario_id,
        nombre_cliente=reviewer_name[:100],
        comentario=data.comentario.strip(),
        estrellas=data.estrellas,
        activo=True,
    )
    db.add(nueva)
    db.commit()
    db.refresh(nueva)
    await ws_manager.broadcast("NUEVA_RESENA", {
        "pedido_id": pedido.id,
        "estrellas": nueva.estrellas,
        "nombre_cliente": nueva.nombre_cliente,
    })
    return nueva

@router.post("/pedidos/{pedido_id}/cambiar-mesa")
@limiter.limit("10/minute")
async def cliente_cambiar_mesa(
    request: Request,
    response: Response,
    pedido_id: int,
    data: CambiarMesaRequest,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    pedido = db.query(Pedido).filter(Pedido.id == pedido_id).with_for_update().first()
    if not pedido:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    if pedido.usuario_id != current_user.id:
        raise HTTPException(status_code=403, detail="No tienes permiso para cambiar esta mesa.")
    if pedido.tipo != "mesa" or pedido.estado in ["COBRADO", "ENTREGADO", "CANCELADO"]:
        raise HTTPException(status_code=409, detail="Este pedido ya no puede cambiar de mesa.")

    nueva_mesa_num = data.nueva_mesa
    nueva_mesa_obj = db.query(Mesa).filter(
        Mesa.numero_mesa == nueva_mesa_num
    ).with_for_update().first()
    if not nueva_mesa_obj:
        raise HTTPException(status_code=404, detail=f"La Mesa #{nueva_mesa_num} no existe")
    try:
        mesa_anterior_num = parse_table_number(pedido.numero_mesa)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail="No se pudo determinar la mesa actual del pedido.") from exc
    if mesa_anterior_num == nueva_mesa_num:
        raise HTTPException(status_code=409, detail="El pedido ya está asignado a esa mesa.")
    if nueva_mesa_obj.estado != "LIBRE":
        raise HTTPException(status_code=409, detail="La nueva mesa no está disponible.")

    nueva_mesa_obj.estado = "OCUPADA"
    nueva_mesa_obj.cliente_actual = pedido.nombre_factura or f"Cliente Mesa #{nueva_mesa_num}"

    pedido.numero_mesa = f"Mesa {nueva_mesa_num}"
    refresh_table_state(db, mesa_anterior_num)
    db.commit()

    await ws_manager.broadcast("CAMBIO_ESTADO_PEDIDO", {
        "pedido_id": pedido.id,
        "nuevo_estado": pedido.estado,
        "numero_mesa": pedido.numero_mesa,
        "accion": "CAMBIO_MESA_CLIENTE"
    })

    return {"mensaje": f"Has cambiado exitosamente a Mesa #{nueva_mesa_num}", "nueva_mesa": f"Mesa {nueva_mesa_num}"}

@router.post("/pedidos/verificar-otp")
@limiter.limit("10/minute")
def verificar_otp_pedido(
    request: Request,
    response: Response,
    req: OTPVerifyRequest,
    db: Session = Depends(get_db),
    tracking_token: Optional[str] = Header(default=None, alias="X-Order-Tracking-Token"),
    current_user: Optional[Usuario] = Depends(get_current_user_optional),
):
    pedido = db.query(Pedido).filter(Pedido.id == req.pedido_id).with_for_update().first()
    if not pedido:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")

    is_staff = current_user is not None and current_user.rol in {"admin", "supervisor", "caja", "repartidor"}
    owns_order = current_user is not None and pedido.usuario_id == current_user.id
    has_valid_token = False
    if tracking_token and pedido.token_seguimiento_hash:
        token_digest = hashlib.sha256(tracking_token.encode("utf-8")).hexdigest()
        has_valid_token = hmac.compare_digest(token_digest, pedido.token_seguimiento_hash)
    if not (is_staff or owns_order or has_valid_token):
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    if pedido.tipo != "delivery" or pedido.estado == "CANCELADO":
        raise HTTPException(status_code=409, detail="Este pedido no admite verificación OTP.")

    if pedido.codigo_otp and hmac.compare_digest(pedido.codigo_otp, req.codigo_otp):
        pedido.otp_verificado = True
        db.commit()
        return {"valido": True, "mensaje": "Verificación OTP completada exitosamente"}
    else:
        raise HTTPException(status_code=400, detail="Código OTP incorrecto. Por favor verifica e intenta de nuevo.")

@router.get("/pedidos/historial")
def get_historial_pedidos(db: Session = Depends(get_db), current_user = Depends(get_current_user)):
    pedidos = db.query(Pedido).filter(Pedido.usuario_id == current_user.id).order_by(Pedido.fecha_creacion.desc()).all()
    return pedidos


@router.get("/personalizacion")
def get_personalizacion_cliente(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    orders = (
        db.query(Pedido)
        .filter(
            Pedido.usuario_id == current_user.id,
            Pedido.estado_pago == "PAGADO",
            Pedido.estado != "CANCELADO",
        )
        .order_by(Pedido.fecha_creacion.desc())
        .limit(40)
        .all()
    )
    valid_orders = [
        order for order in orders
        if order.detalles
    ]
    latest = valid_orders[0] if valid_orders else None
    bought_counts = {}
    pair_counts = {}
    recent_order_product_ids = set()
    for order in valid_orders:
        product_ids = {
            detail.producto_id for detail in order.detalles
            if detail.producto_id is not None
        }
        if order is latest:
            recent_order_product_ids = product_ids
        for detail in order.detalles:
            bought_counts[detail.producto_id] = bought_counts.get(detail.producto_id, 0) + detail.cantidad
        for product_id in product_ids:
            pair_counts[product_id] = pair_counts.get(product_id, {})
            for co_product_id in product_ids - {product_id}:
                pair_counts[product_id][co_product_id] = (
                    pair_counts[product_id].get(co_product_id, 0) + 1
                )

    popular_rows = (
        db.query(DetallePedido.producto_id, func.sum(DetallePedido.cantidad).label("unidades"))
        .join(Pedido, Pedido.id == DetallePedido.pedido_id)
        .filter(Pedido.estado_pago == "PAGADO")
        .group_by(DetallePedido.producto_id)
        .all()
    )
    popular_counts = {row.producto_id: int(row.unidades or 0) for row in popular_rows}
    available_products = (
        db.query(Producto)
        .filter(Producto.activo == True, Producto.disponible == True, Producto.stock > 0)
        .all()
    )
    last_product_ids = recent_order_product_ids
    scored_products = []
    for product in available_products:
        if product.id in last_product_ids:
            continue
        pair_score = sum(
            counts.get(product.id, 0) for counts in pair_counts.values()
        )
        score = (
            pair_score * 3
            + min(bought_counts.get(product.id, 0), 6) * 0.5
            + popular_counts.get(product.id, 0) * 0.05
        )
        if score > 0:
            scored_products.append((score, popular_counts.get(product.id, 0), pair_score, product))

    scored_products.sort(key=lambda row: (-row[0], -row[1], row[3].nombre.casefold()))

    last_order = None
    if latest:
        last_order = {
            "id": latest.id,
            "total": float(latest.total or 0),
            "fecha_creacion": latest.fecha_creacion,
            "items": [
                {
                    "producto_id": detail.producto_id,
                    "nombre": detail.producto.nombre if detail.producto else "Producto no disponible",
                    "cantidad": detail.cantidad,
                    "precio_unitario": float(detail.precio_unitario or 0),
                    "subtotal": float(detail.subtotal or 0),
                    "personalizaciones": detail.personalizaciones,
                }
                for detail in latest.detalles
            ],
        }

    return {
        "saludo": f"¡Hola, {current_user.nombre}!",
        "puntos_fidelidad": int(current_user.puntos_fidelidad or 0),
        "ultima_orden": last_order,
        "recomendaciones": [
            {
                "id": product.id,
                "nombre": product.nombre,
                "descripcion": product.descripcion,
                "precio": float(product.precio_promocion or product.precio or 0),
                "imagen_url": product.imagen_url,
                "stock": product.stock,
                "puntos_fidelidad": int(product.puntos_fidelidad or 0),
                "unidades_vendidas": popular_counts.get(product.id, 0),
                "motivo": (
                    "Combinación basada en tus pedidos" if pair_score
                    else "Ya lo has pedido antes" if bought_counts.get(product.id, 0)
                    else "Popular entre nuestros clientes"
                ),
            }
            for _, _, pair_score, product in scored_products[:3]
        ],
    }


@router.post("/solicitudes-mesa", status_code=status.HTTP_201_CREATED)
@limiter.limit("6/minute")
async def crear_solicitud_mesa(
    request: Request,
    response: Response,
    data: SolicitudMesaCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user_optional),
):
    mesa = db.query(Mesa).filter(Mesa.numero_mesa == data.numero_mesa).first()
    if not mesa:
        raise HTTPException(status_code=404, detail="La mesa indicada no existe.")
    if data.pedido_id:
        pedido = db.query(Pedido).filter(
            Pedido.id == data.pedido_id,
            Pedido.tipo == "mesa",
            Pedido.numero_mesa.in_([str(data.numero_mesa), f"Mesa {data.numero_mesa}"]),
        ).first()
        if not pedido:
            raise HTTPException(status_code=404, detail="El pedido no corresponde a esta mesa.")
    existing = db.query(SolicitudMesa).filter(
        SolicitudMesa.mesa_id == mesa.id,
        SolicitudMesa.tipo == data.tipo,
        SolicitudMesa.estado == "PENDIENTE",
    ).order_by(SolicitudMesa.id.desc()).first()
    if existing:
        await ws_manager.broadcast("SOLICITUD_MESA", {
            "id": existing.id,
            "mesa": mesa.numero_mesa,
            "tipo": existing.tipo,
            "estado": existing.estado,
        })
        return {
            "id": existing.id,
            "mesa": mesa.numero_mesa,
            "tipo": existing.tipo,
            "estado": existing.estado,
            "mensaje": "Ya hay una solicitud igual pendiente para esta mesa.",
        }
    solicitud = SolicitudMesa(
        mesa_id=mesa.id,
        pedido_id=data.pedido_id,
        usuario_id=current_user.id if current_user else None,
        tipo=data.tipo,
        nota=data.nota.strip() if data.nota else None,
    )
    db.add(solicitud)
    db.commit()
    db.refresh(solicitud)
    await ws_manager.broadcast("SOLICITUD_MESA", {
        "id": solicitud.id,
        "mesa": mesa.numero_mesa,
        "tipo": solicitud.tipo,
        "estado": solicitud.estado,
    })
    return {
        "id": solicitud.id,
        "mesa": mesa.numero_mesa,
        "tipo": solicitud.tipo,
        "estado": solicitud.estado,
        "mensaje": "Solicitud enviada al equipo de sala.",
    }
@router.post("/puntos/canjear")
def canjear_puntos(
    recompensa: str = Query(...),
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    # Define reward cost mapping (hardcoded)
    reward_costs = {
        "Papas Gratis": 100,
        "Bebida Gratis": 50,
        "Descuento 10%": 150,
    }
    if recompensa not in reward_costs:
        raise HTTPException(status_code=400, detail="Recompensa no válida")
    costo = reward_costs[recompensa]
    locked_user = db.query(Usuario).filter(Usuario.id == current_user.id).with_for_update().first()
    if not locked_user or int(locked_user.puntos_fidelidad or 0) < costo:
        raise HTTPException(status_code=400, detail="Puntos insuficientes para canjear esta recompensa")
    # Deduct points
    locked_user.puntos_fidelidad = int(locked_user.puntos_fidelidad or 0) - costo
    # Log redemption
    db.add(PuntosLog(
        usuario_id=locked_user.id,
        puntos=-costo,
        concepto=f"Canje de {recompensa}",
        pedido_id=None
    ))
    db.commit()
    db.refresh(locked_user)
    return {"mensaje": "Recompensa canjeada exitosamente", "puntos_restantes": locked_user.puntos_fidelidad}


@router.get("/puntos/historial")
def get_puntos_historial(db: Session = Depends(get_db), current_user = Depends(get_current_user)):
    logs = db.query(PuntosLog).filter(PuntosLog.usuario_id == current_user.id).order_by(PuntosLog.fecha.desc()).all()
    return {
        "puntos_actuales": current_user.puntos_fidelidad,
        "historial": [
            {"id": l.id, "puntos": l.puntos, "concepto": l.concepto, "fecha": str(l.fecha)}
            for l in logs
        ]
    }
