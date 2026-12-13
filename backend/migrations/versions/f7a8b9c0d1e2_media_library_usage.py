"""Classify database media for the admin content gallery.

Revision ID: f7a8b9c0d1e2
Revises: e5f6a7b8c9d1
Create Date: 2026-12-13 18:12:00.000000
"""

from alembic import op
import sqlalchemy as sa


revision = "f7a8b9c0d1e2"
down_revision = "e5f6a7b8c9d1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("archivos_media") as batch_op:
        batch_op.add_column(
            sa.Column("tipo_uso", sa.String(length=30), nullable=False, server_default="contenido")
        )
        batch_op.create_index("ix_archivos_media_tipo_uso", ["tipo_uso"], unique=False)

    op.execute(
        sa.text(
            "UPDATE archivos_media SET tipo_uso = 'pago_movil' "
            "WHERE EXISTS ("
            "SELECT 1 FROM pedidos "
            "WHERE pedidos.captura_pago_url LIKE '%/media/' || archivos_media.id || '%'"
            ")"
        )
    )


def downgrade() -> None:
    with op.batch_alter_table("archivos_media") as batch_op:
        batch_op.drop_index("ix_archivos_media_tipo_uso")
        batch_op.drop_column("tipo_uso")
