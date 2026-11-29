"""org kind: lender, demo template, per-visitor demo sandbox

Revision ID: 5a7e0c1d2b3f
Revises: 34fcb1658fa1
Create Date: 2026-11-29 08:00:00

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "5a7e0c1d2b3f"
down_revision: Union[str, Sequence[str], None] = "34fcb1658fa1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("organizations", sa.Column("kind", sa.String(length=16), nullable=False, server_default="lender"))
    op.create_index("ix_organizations_kind", "organizations", ["kind"])
    # The demo workspace used to be identified by name only; mark it explicitly.
    op.execute("UPDATE organizations SET kind = 'demo_template' WHERE name = 'KhataSense Demo NBFC (synthetic)'")
    op.execute("UPDATE organizations SET kind = 'demo_sandbox' WHERE name = 'Demo NBFC (synthetic, your private copy)'")


def downgrade() -> None:
    op.drop_index("ix_organizations_kind", table_name="organizations")
    op.drop_column("organizations", "kind")
