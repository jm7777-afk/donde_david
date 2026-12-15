import json
import logging
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from fastapi import WebSocket

logger = logging.getLogger("websockets")

class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []
        self.connection_users: Dict[WebSocket, dict] = {}

    async def connect(
        self,
        websocket: WebSocket,
        *,
        accepted: bool = False,
        user: Optional[dict] = None,
    ):
        if not accepted:
            await websocket.accept()
        self.active_connections.append(websocket)
        if user:
            self.connection_users[websocket] = {
                **user,
                "connected_at": datetime.now(timezone.utc).isoformat(),
            }
        logger.info(f"WebSocket connected. Active connections: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
            self.connection_users.pop(websocket, None)
            logger.info(f"WebSocket disconnected. Active connections: {len(self.active_connections)}")

    def online_staff(self) -> List[dict]:
        users: Dict[int, dict] = {}
        for metadata in self.connection_users.values():
            user_id = metadata.get("id")
            if not isinstance(user_id, int):
                continue
            existing = users.get(user_id)
            if existing:
                existing["conexiones"] += 1
                continue
            users[user_id] = {
                "id": user_id,
                "nombre": metadata.get("nombre", ""),
                "nombre_usuario": metadata.get("nombre_usuario", ""),
                "rol": metadata.get("rol", ""),
                "conexiones": 1,
                "conectado_desde": metadata.get("connected_at"),
            }
        return sorted(users.values(), key=lambda user: (user["rol"], user["nombre"].casefold()))

    async def broadcast(self, event_type: str, data: Any):
        payload = json.dumps({"event": event_type, "data": data}, default=str)
        disconnected = []
        for connection in self.active_connections:
            try:
                await connection.send_text(payload)
            except Exception as e:
                logger.error(f"Error sending websocket message: {e}")
                disconnected.append(connection)
        
        for conn in disconnected:
            self.disconnect(conn)

ws_manager = ConnectionManager()
