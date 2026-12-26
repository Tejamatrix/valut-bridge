import psycopg
from fastapi import FastAPI,Depends,HTTPException
from database import get_db
from typing import Optional

app = FastAPI()
@app.get("/get_details/")
def get_fromdb(age:int,conn = Depends(get_db)):
    try:
        with conn.cursor() as cursor:
                cursor.execute(
                    """SELECT * FROM details 
                    WHERE age >= %s
                    """,
                    (
                        age,
                    )
                )
                result = cursor.fetchall()
                if not result:
                      raise HTTPException(
                          status_code=404,
                          detail="not found in db"
                          )
                return result
                
    except Exception as e:    
              raise HTTPException(
                   status_code=400,
                   detail=str(e)
              )

@app.get("/get_dynamic/")
def get_dynamic(age:int,name:str,conn = Depends(get_db)):
    try:
        with conn.cursor() as cursor:
                cursor.execute(
                    """SELECT * FROM details 
                    WHERE age >= %s
                    AND name = %s
                    """,
                    (
                        age,name
                    )
                )
                result = cursor.fetchall()
                if not result:
                      raise HTTPException(
                          status_code=404,
                          detail="not found in db"
                          )
                return result
                
    except Exception as e:    
              raise HTTPException(
                   status_code=400,
                   detail=str(e)
              )


@app.get("/get_optional/")
def get_dynamic(age:int,name:str,conn = Depends(get_db)):
    try:
        with conn.cursor() as cursor:
                cursor.execute(
                    """SELECT * FROM details 
                    WHERE age >= %s
                    AND name = %s
                    """,
                    (
                        age,name
                    )
                )
                result = cursor.fetchall()
                if not result:
                      raise HTTPException(
                          status_code=404,
                          detail="not found in db"
                          )
                return result
                
    except Exception as e:    
              raise HTTPException(
                   status_code=400,
                   detail=str(e)
              )



@app.get("/get_oldest/")
def get_oldest(conn = Depends(get_db)):
    try:
        with conn.cursor() as cursor:
                cursor.execute(
                    """SELECT MAX(age) FROM details                     
                    """
                )
                result = cursor.fetchone()
                if not result:
                      raise HTTPException(
                          status_code=404,
                          detail="not found in db"
                          )
                return {"max_age":result}
                
    except Exception as e:    
              raise HTTPException(
                   status_code=400,
                   detail=str(e)
              )



@app.get("/details_join")
def join_tables(conn = Depends(get_db)):
      with conn.cursor() as cursor:
            cursor.execute(
                  """SELECT d.name,m.marks FROM details d INNER JOIN marks m ON d.id = m.id """
            )
            result = cursor.fetchall()

            return result

