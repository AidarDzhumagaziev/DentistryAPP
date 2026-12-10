"""Add allowed cabinets for doctors"""

import sqlalchemy as sa
from alembic import op

revision = "1d8f6cd9a421"
down_revision = "44a5d36dee38"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "doctor_cabinets",
        sa.Column("doctor_id", sa.Integer(), nullable=False),
        sa.Column("cabinet_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["doctor_id"], ["doctors.user_id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["cabinet_id"], ["cabinets.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("doctor_id", "cabinet_id"),
    )
    op.execute(
        "INSERT INTO doctor_cabinets (doctor_id, cabinet_id) "
        "SELECT DISTINCT doctor_id, cabinet_id FROM work_schedules"
    )


def downgrade() -> None:
    op.drop_table("doctor_cabinets")
