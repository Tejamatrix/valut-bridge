from fastapi import FastAPI, Depends, HTTPException
from pydantic import BaseModel, Field
from database import get_db

app = FastAPI()


class Transfer(BaseModel):
    sender_id: int = Field(gt=0)
    receiver_id: int = Field(gt=0)
    amount: int = Field(gt=0)


@app.post("/accounts/transfer")
def transfer_money(data: Transfer, conn=Depends(get_db)):

    if data.sender_id == data.receiver_id:
        raise HTTPException(
            status_code=400,
            detail="sender and reciever should not be equal"
        )

    with conn.cursor() as cursor:

     cursor.execute(
        """
        SELECT account_id, balance
        FROM accounts
        WHERE account_id IN (%s, %s)
        ORDER BY account_id
        FOR UPDATE
        """,
    (data.sender_id, data.receiver_id)
   )

    accounts = cursor.fetchall()

    if accounts is None:
        raise HTTPException(
           status_code=400,
           detail="no user exist"
        )

    amount = accounts["amount"] 

    if()

        # TASK 5:
        # Deduct money from sender

        # TASK 6:
        # Add money to receiver

        # TASK 7:
        # Retrieve updated balances

        pass

    # TASK 8:
    # Return a success response