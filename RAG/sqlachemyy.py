from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker,declarative_base
from sqlalchemy import Column,Integer,String

DATABASE_URL = "postgresql+psycopg://postgres:PASSWORD@localhost:5432/postgres"

engine = create_engine(DATABASE_URL)

session_local = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit = False
)
Base = declarative_base()

class Marks(Base):
    __tablename__ = "marks"

    id = Column(Integer,primary_key=True)

    name = Column(String(40))

    score = Column(Integer)


Base.metadata.create_all(bind = engine)

db = session_local()

read = db.query(Marks)\
       .filter(
          Marks.id == 1 
       ).first()

print(read.score)

update = db.query(Marks)\
        .filter(
            Marks.id == 1
        )\
        .first()

update.score = 95

db.commit()
db.close()

# delete = db.query(Marks)\
#         .filter(
#             Marks.id == 2
#         )\
#         .first()

# db.delete(delete)

