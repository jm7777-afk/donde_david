"""Add Pago Movil OCR/bank/screenshot fields on pedidos and combo/count fields on promociones.

Revision ID: e5f6a7b8c9d1
Revises: d4e5f6a7b8c0
Create Date: 2026-12-06 08:00:00.000000
"""

from alembic import op
import sqlalchemy as sa


revision = "e5f6a7b8c9d1"
down_revision = "d4e5f6a7b8c0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("pedidos") as batch_op:
        batch_op.add_column(sa.Column("banco_origen", sa.String(length=100), nullable=True))
        batch_op.add_column(sa.Column("captura_pago_url", sa.String(length=500), nullable=True))
        batch_op.add_column(sa.Column("pago_movil_ocr_json", sa.Text(), nullable=True))

    with op.batch_alter_table("promociones") as batch_op:
        batch_op.add_column(
            sa.Column("tipo_promocion", sa.String(length=30), nullable=False, server_default="promo")
        )
        batch_op.add_column(sa.Column("cantidad_productos", sa.Integer(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("promociones") as batch_op:
        batch_op.drop_column("cantidad_productos")
        batch_op.drop_column("tipo_promocion")

    with op.batch_alter_table("pedidos") as batch_op:
        batch_op.drop_column("pago_movil_ocr_json")
        batch_op.drop_column("captura_pago_url")
        batch_op.drop_column("banco_origen")
