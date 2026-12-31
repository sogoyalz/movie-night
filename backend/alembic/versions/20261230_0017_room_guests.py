"""Guests who join one movie night by link, without an account."""
from alembic import op
import sqlalchemy as sa
revision = '20261230_0017'
down_revision = '20261230_0016'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('accounts', sa.Column('guest_until', sa.DateTime(), nullable=True))
    op.add_column('night_members', sa.Column('display_name', sa.String(24), nullable=True))


def downgrade():
    # Without the marker a guest would look like a full account.
    op.execute('DELETE FROM accounts WHERE guest_until IS NOT NULL')
    # Never rebuild these tables: on SQLite that would cascade into user data.
    op.drop_column('night_members', 'display_name')
    op.drop_column('accounts', 'guest_until')
