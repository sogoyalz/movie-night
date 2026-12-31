"""Say when and on what kind of browser each account session began."""
from alembic import op
import sqlalchemy as sa
revision = '20261231_0018'
down_revision = '20261230_0017'
branch_labels = None
depends_on = None


def upgrade():
    # Sessions that began before this keep empty values.
    op.add_column('login_sessions', sa.Column('created_at', sa.DateTime(), nullable=True))
    op.add_column('login_sessions', sa.Column('device', sa.String(40), nullable=True))


def downgrade():
    op.drop_column('login_sessions', 'device')
    op.drop_column('login_sessions', 'created_at')
