from fastapi import FastAPI,Depends,HTTPException
import psycopg
from pydantic import BaseModel,Field
from database import get_db,get_message


app = FastAPI()

class db_model(BaseModel):
    id:int = Field(ge=0)
    name:str = Field(max_length=40)
    age:int = Field(ge=18,le=67)

@app.post("/posting")
def post_data(insert_model:db_model,conn = Depends(get_db),msg = Depends(get_message)):
    with conn.cursor() as cursor:
        cursor.execute(
            """INSERT INTO details VALUES(%s,%s,%s)""",
            (
                insert_model.id,
                insert_model.age,
                insert_model.name
            )
        )
        return {"response":"successful","message":msg}
    raise HTTPException(
        status_code=400,
        detail="errorr"
    )