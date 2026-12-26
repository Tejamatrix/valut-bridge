from sqlalchemy import create_engine
from sqlalchemy import Column,Integer,String,ForeignKey,func
from sqlalchemy.orm import sessionmaker,declarative_base,relationship,joinedload


DATABASE_URL = "postgresql+psycopg://postgres:PASSWORD@localhost:5432/postgres"

engine = create_engine(DATABASE_URL)

session_local = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit= False
)

base = declarative_base()

class Employee(base):

    __tablename__ = "employee"
    id = Column(Integer,primary_key=True)
    name = Column(String(40))
    marks= Column(Integer)
    salaries = relationship(
        "Salary",back_populates=  "employee"
    )

class Salary(base):
    __tablename__ = "salaries"
    id = Column(Integer,primary_key=True)
    employee_id = Column(
        Integer,
        ForeignKey("employee.id")
        )
    grades = Column(String(40))
    employee = relationship(
        "Employee",back_populates= "salaries"
        )

base.metadata.create_all(bind = engine)


enter_data_employee = [
    Employee(
        id = 1,
        name = "teja",
        marks = 40
    ),
    Employee(
            id = 2,
            name = "rohit",
            marks = 70
        ),
    Employee(
            id = 3,
            name = "babby",
            marks = 90
        )
]

# enter_data_salaries = [
#         Salary(
#         id = 1,
#         employee_id = 1,
#         grades = "c"
#     ),
#     Salary(
#             id = 2,
#             employee_id = 2,
#             grades = "b"
#         ),
#     Salary(
#             id = 3,
#             employee_id = 3,
#             grades = "A"
#         )
# ]

db = session_local()


# db.add_all(enter_data_employee)
# db.add_all(enter_data_salaries)
# db.commit()
# db.close()


# employee_data = db.query(Employee)\
#     .filter(
#         Employee.id == 2
#     ).first()

# salary_data = db.query(Salary)\
#     .filter_by(
#         id = 2
#    ).first()

# print(employee_data.name)
# print("=================")
# print(employee_data.salaries[0].grades)
# print("===================")
# print(salary_data.employee.name)


# employee_data = db.query(Employee)\
#     .options(
#         joinedload(Employee.salaries)\
#     ).all()

# for data in employee_data:
#     print(data.name,data.salaries[0].grades)


#min 

min = db.query(
    func.min(Employee.id)
).scalar()

print(min)

#max

max = db.query(
    func.max(Employee.id)
).scalar()

print(max)

#sum
max = db.query(
    func.sum(Employee.id)
).scalar()

print(max)

#group by 

# group = db.query(
#     Employee.name,
#     func.count(Employee.id)\
# ).group_by(Employee.name)\
#     .all()

# print(group)


#having

# having = db.query(
#     Employee.name,\
# ).group_by(Employee.name)\
#    .having(Employee.id == 1).scalar()

# print(having)


# Find the employee(s) with highest marks.

highest_marks = db.query(
    func.max(Employee.marks)
).scalar()

print(highest_marks)


# Find employees whose marks are greater than the average marks.

average_marks = db.query(
    func.avg(Employee.marks)
).scalar()

highest = db.query(Employee)\
.filter(Employee.marks > average_marks)\
    .all()

for h in highest:
    print(h.name)


# Find employees whose marks are lower than the average marks.

print("=================================")

lowest = db.query(Employee)\
.filter(Employee.marks < average_marks)\
    .all()

for l in lowest:
    print(l.name)