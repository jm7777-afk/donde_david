import hmac
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.app.models.pedido import Pedido
from backend.app.models.usuario import Usuario
from backend.app.websockets.manager import ws_manager


async def confirm_pickup_order(
    db: Session,
    pedido_id: int,
    codigo_retiro: str,
    confirmed_by: Usuario,
) -> dict:
    pedido = db.query(Pedido).filter(Pedido.id == pedido_id).with_for_update().first()
    if not pedido or pedido.tipo != "llevar":
        raise HTTPException(status_code=404, detail="Pedido de retiro no encontrado.")
    if pedido.estado_retiro != "LISTO_PARA_RETIRAR" or not pedido.codigo_retiro:
        raise HTTPException(status_code=409, detail="El pedido todavía no está listo para retirar.")
    if not hmac.compare_digest(pedido.codigo_retiro, codigo_retiro):
        raise HTTPException(status_code=422, detail="Código de retiro incorrecto.")

    now = datetime.now(timezone.utc)
    pedido.estado_retiro = "RETIRADO"
    pedido.fecha_retiro = now
    pedido.fecha_entrega = now
    pedido.estado = "ENTREGADO"
    db.commit()
    await ws_manager.broadcast("CAMBIO_ESTADO_PEDIDO", {
        "pedido_id": pedido.id,
        "numero_mesa": pedido.numero_mesa,
        "nuevo_estado": pedido.estado,
        "estado_retiro": pedido.estado_retiro,
        "usuario": confirmed_by.nombre,
    })
    return {
        "pedido_id": pedido.id,
        "estado_retiro": pedido.estado_retiro,
        "mensaje": "Retiro confirmado.",
    }
