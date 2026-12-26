from sqlalchemy import create_engine
from sqlalchemy import Column,Integer,String
from sqlalchemy.orm import sessionmaker,declarative_base,relationships


DATABASE_URL = "postgresql+psycopg://postgres:PASSWORD@localhost:5432/postgres"

engine = create_engine(DATABASE_URL)

session_local = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit= False
)

base = declarative_base()

class Students(base):
    __tablename__ = "students"

    id = Column(Integer,primary_key=True)
    name = Column(String(40))
    marks = Column(Integer)

base.metadata.create_all(bind = engine)

insertion_data = [
    Students(
        id=1,
        name="teja",
        marks=50
    ),
    Students(
            id=2,
            name="rohit",
            marks=70
        ),
    Students(
            id=3,
            name="nagesh",
            marks=85
        ),
        Students(
                id=4,
                name="abhishek",
                marks=98
            ),    
]

db = session_local()

db.add_all(insertion_data)

db.commit()



read_all = db.query(Students).all()

for details in read_all:
    print(
        details.id,
        details.name,
        details.marks
    )

print("======================================")

read_filter = db.query(Students)\
               .filter(
                   Students.marks > 70
               ).all()

for detail in read_filter:
    print(
        detail.id,
        detail.name,
        detail.marks
    )


update_rows = db.query(Students)\
               .filter(
                   Students.id == 2
               ).first()

update_rows.marks = 82

db.commit()



delete_rows = db.query(Students)\
               .filter(
                   Students.id == 2
               ).first()

db.delete(delete_rows)

db.commit()
db.close()