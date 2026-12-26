from database import get_db
from fastapi import FastAPI,Depends,HTTPException
from pydantic import BaseModel
import psycopg
db = get_db()

app = FastAPI()

class Table_schema(BaseModel):
    id:int
    name:str
    age:int

@app.get("/")
def get_home():
    return "this is home page"

@app.post("/posting")
def create_db(model:Table_schema,db=Depends(get_db)):
    with db.cursor() as cursor:
        cursor.execute(
            
            """CREATE TABLE Teja IF NOT EXIST(id INT PRIMARY KEY,name VARCHAR(50),age INT)"""
            
        )
        cursor.execute(
            """INSERT INTO Teja(id,name,age) VALUES(%s,%s,%s)""",
            (model.id,model.name,model.age)
        )
        db.commit()
    return {"executed"}