"""Add patient comments to appointments."""

import sqlalchemy as sa
from alembic import op

revision = "0bcf713445af"
down_revision = "1d8f6cd9a421"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "appointment_comments",
        sa.Column("appointment_id", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["appointment_id"], ["appointments.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("appointment_id"),
    )


def downgrade() -> None:
    op.drop_table("appointment_comments")
