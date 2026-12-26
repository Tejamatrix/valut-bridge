import psycopg
from fastapi import FastAPI,Depends
from pydantic import BaseModel
from database import get_db
app = FastAPI()

class Account(BaseModel):
    account_id: int
    customer_name: str
    balance: int

@app.post("/accounts", status_code=201)
def add(account: Account, conn=Depends(get_db)):

        with conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO accounts
                (account_id, customer_name, balance)
                VALUES (%s, %s, %s)
                """,
                (
                    account.account_id,
                    account.customer_name,
                    account.balance
                )
            )

        return account


@app.get("/get_table/{salary}")
def get_info(salary:int,conn = Depends(get_db)):
     with conn.cursor() as cursor:
          cursor.execute("SELECT * FROM accounts WHERE balance >= %s",(salary,))
          balance = cursor.fetchall()
     return balance


@app.put("/get_table/{customer_name}/{balance}")
def get_info(customer_name:str,balance:int,conn = Depends(get_db)):
     with conn.cursor() as cursor:
          cursor.execute("UPDATE accounts SET customer_name = %s, balance = %s WHERE balance = 50000 RETURNING *;",(customer_name,balance))
          updated = cursor.fetchone()

     return {updated}




@app.delete("/get_table/{delete_key}")
def delete_info(delete_key:int,conn = Depends(get_db)):
     with conn.cursor() as cursor:
          cursor.execute("DELETE from accounts WHERE account_id = %s RETURNING *;",(delete_key,))
          deleted = cursor.fetchone()

     return {deleted}