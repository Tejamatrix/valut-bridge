from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI()

account = {
    "account_id": 101,
    "balance": 2000
}

class WithdrawRequest(BaseModel):
    amount: int = Field(gt=0)


@app.post("/withdraw")
def withdraw(request: WithdrawRequest):
    if request.amount > account["balance"]:
        raise HTTPException(status_code=400, detail="Insufficient balance")
    account["balance"] -= request.amount
    return {"message": f"Withdrawal of {request.amount} successful", "remaining_balance": account["balance"]}



    