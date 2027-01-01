"""Optional two-step sign-in with an authenticator app."""
from alembic import op
import sqlalchemy as sa
revision = '20270101_0019'
down_revision = '20261231_0018'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('accounts', sa.Column('two_step_secret', sa.String(255), nullable=True))
    op.add_column('accounts', sa.Column('two_step_pending', sa.String(255), nullable=True))
    op.add_column('accounts', sa.Column('two_step_used', sa.BigInteger(), nullable=True))


def downgrade():
    op.drop_column('accounts', 'two_step_used')
    op.drop_column('accounts', 'two_step_pending')
    op.drop_column('accounts', 'two_step_secret')
