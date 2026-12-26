from sqlalchemy import create_engine,Column,Integer,String,ForeignKey
from sqlalchemy.orm import declarative_base,sessionmaker

Db_key = "postgresql+psycopg://postgres:PASSWORD@localhost:5432/postgres"

engine = create_engine(Db_key)

session_local = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit = False
)

base = declarative_base()

class Worker(base):
    __tablename__ = "workers"
    id = Column(Integer , primary_key=True)
    name = Column(String(40))
    work_type = Column(String(40))

class Wages(base):
    __tablename__ = "wages"

    id = Column(Integer)

    salary = Column(Integer)
    
    remarks = Column(String(40))

base.metadata.create_all(bind = engine)
