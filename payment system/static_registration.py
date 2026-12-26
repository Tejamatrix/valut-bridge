# from db import get_db, get_message
import psycopg
from fastapi import FastAPI
from pydantic import BaseModel,Field
from sqlalchemy import create_engine,Column,Integer,String
from sqlalchemy.orm import sessionmaker,declarative_base

DATABASE_URL = "postgresql+psycopg://postgres:PASSWORD@localhost:5432/postgres"

engine = create_engine(DATABASE_URL)

Base = declarative_base()

app = FastAPI()

class Model(BaseModel):
    id:int = Field(ge=0)
    name:str = Field(max_length=25,min_length=4)
    email:str
    password:str = Field(min_length=8)


class login_Model(BaseModel):
    email:str
    password:str = Field(min_length=8)

class order_Model(BaseModel):
    id:int = Field(ge=0)
    name:str = Field(max_length=25,min_length=4)
    email:str
    order:str = Field(max_length=50,min_length=1)


session_local = sessionmaker(
    bind = engine,
    autoflush=False,
    autocommit=False
)


class User(Base):
    __tablename__ = "accounts"

    id = Column(Integer, primary_key=True)
    name = Column(String(50))
    email = Column(String(100),primary_key=True)
    password = Column(String(50))
    

class Orders(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True)
    name = Column(String(50))
    email = Column(String(100), primary_key=True)
    order = Column(String(50))
Base.metadata.create_all(engine)

@app.post("/register")
def register_user(user : Model):
    db = session_local()
    new_user = User(
        id = user.id,
        name = user.name,
        email = user.email,
        password = user.password
    )
    db.add(new_user)
    db.commit()
    db.close()
    return user


@app.post("/login")
def register_user(user : login_Model):
    db = session_local()
    db_verify = db.query(User).filter(User.email == user.email).first()
    if not db_verify:
        return {"message": "No user found"}
    if db_verify.password != user.password:
        return {"message": "Invalid credentials"}
    return {
    "email": db_verify.email,
    "details": "successfully logged in"
}

@app.post("/order")
def place_order(order: order_Model):
    db = session_local()
    new_order = Orders(
        id=order.id,
        name=order.name,
        email=order.email,
        order=order.order
    )
    db.add(new_order)
    db.commit()
    db.close()
    return order

@app.get("/orders/{email}")
def get_orders(email: str):
    db = session_local()
    orders = db.query(Orders).filter(Orders.email == email).all()
    if not orders:
        return {"message": "No orders found for this email"}
    db.close()
    return orders