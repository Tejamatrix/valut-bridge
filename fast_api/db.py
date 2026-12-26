import psycopg
from fastapi import FastAPI,HTTPException
from pydantic import BaseModel

app = FastAPI()

class Model(BaseModel):
    id: int
    name: str
    age: int

@app.post("/details")
def post_db(model: Model):

    with psycopg.connect(
    dbname="postgres",
    user="postgres",
    password="YOUR_PASSWORD",
    host="localhost",
    port=5432
) as conn:

        with conn.cursor() as cursor:

            cursor.execute(
                """
                INSERT INTO details
                (id, name, age)
                VALUES (%s, %s, %s)
                """,
                (model.id, model.name, model.age)
            )

    return model


@app.get("/details")
def get_db():
     with psycopg.connect(
        dbname="postgres",
        user="postgres",
        password="YOUR_PASSWORD",
        host="localhost",
        port=5432
    ) as conn:
    
            with conn.cursor() as cursor:
    
                cursor.execute(
                   "SELECT * FROM details"
                )
                results = cursor.fetchall()

            return results


@app.get("/details/{id}")
def get_dbbyid(id:int):
     with psycopg.connect(
        dbname="postgres",
        user="postgres",
        password="YOUR_PASSWORD",
        host="localhost",
        port=5432
    ) as conn:
    
            with conn.cursor() as cursor:
    
                cursor.execute(
                   "SELECT * FROM details WHERE id = %s",(id,)
                )
                results = cursor.fetchone()

            return results


@app.put("/put/{name}/{id}")
def put_in(name:str,id:int):
     with psycopg.connect(
             dbname="postgres",
             user="postgres",
             password="YOUR_PASSWORD",
             host="localhost",
             port=5432
         ) as conn:
         
                 with conn.cursor() as cursor:
         
                     cursor.execute(
                        "update details set name = %s where id = %s",(
                             name,id
                        )
                     )
                     if cursor.rowcount ==0:
                          raise HTTPException(
                               status_code=404,
                               detail="not found"
                          )


@app.delete("/del/{id}")
def del_data(id:int):
     with psycopg.connect(
             dbname="postgres",
             user="postgres",
             password="YOUR_PASSWORD",
             host="localhost",
             port=5432
         ) as conn:
         
                 with conn.cursor() as cursor:
         
                     cursor.execute(
                        "DELETE FROM details WHERE id = %s",(id,)
                        )
                     return {"row deleted"}