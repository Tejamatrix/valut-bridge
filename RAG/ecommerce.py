from fastapi import FastAPI, HTTPException

app = FastAPI()

orders = [
    {"id": 101, "customer": "Ravi", "amount": 1500, "status": "delivered"},
    {"id": 102, "customer": "Priya", "amount": 800, "status": "pending"},
    {"id": 103, "customer": "Arjun", "amount": 2500, "status": "delivered"},
    {"id": 104, "customer": "Sneha", "amount": 1200, "status": "cancelled"},
    {"id": 105, "customer": "Kiran", "amount": 3500, "status": "delivered"},
    {"id": 106, "customer": "Anu", "amount": 600, "status": "pending"},
    {"id": 107, "customer": "Rahul", "amount": 4500, "status": "delivered"},
    {"id": 108, "customer": "Divya", "amount": 900, "status": "cancelled"}
]

@app.get("/orders/filter")
def filter(status:str , min_amount:int ):
    for order in orders:
        if order["status"].lower() == status.lower() and order["amount"] >= min_amount:
            return order
   