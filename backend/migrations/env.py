from logging.config import fileConfig
from alembic import context
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from app.database import engine
from app.database import Base
import app.models.core
from app.config import get_settings

config = context.config
if config.config_file_name:
    fileConfig(config.config_file_name)
target_metadata = Base.metadata

def run_migrations_offline():
    settings = get_settings()
    url = settings.direct_url or str(engine.url)
    context.configure(url=url, target_metadata=target_metadata, literal_binds=True, dialect_opts={"paramstyle":"named"})
    with context.begin_transaction():
        context.run_migrations()

def run_migrations_online():
    settings = get_settings()
    migration_engine = engine
    if settings.direct_url:
        migration_url = make_url(settings.direct_url)
        connect_args = (
            {"sslmode": "require", "connect_timeout": 10}
            if migration_url.get_backend_name() == "postgresql"
            else {}
        )
        migration_engine = create_engine(
            migration_url,
            pool_pre_ping=True,
            connect_args=connect_args,
        )
    with migration_engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()

if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
