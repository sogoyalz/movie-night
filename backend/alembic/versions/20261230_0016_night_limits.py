"""Each person's limits for a movie night."""
from alembic import op
import sqlalchemy as sa
revision = '20261230_0016'
down_revision = '20261101_0015'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('night_members', sa.Column('limits', sa.JSON(), nullable=False, server_default='{}'))


def downgrade():
    with op.batch_alter_table('night_members') as batch:
        batch.drop_column('limits')
