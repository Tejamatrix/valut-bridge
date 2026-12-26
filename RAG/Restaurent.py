from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()

menu = [
    {"id": 1, "name": "Chicken Biryani", "price": 250},
    {"id": 2, "name": "Pizza", "price": 400},
    {"id": 3, "name": "Burger", "price": 150},
    {"id": 4, "name": "Fried Rice", "price": 180}
]

orders = []

class Order(BaseModel):
    food_id: int
    quantity: int

@app.get("/menu")
def get_menu():
    return menu

@app.get("/menu/{food_id}")
def get_food_item(food_id:int):
    for m in menu:
        if m["id"] == food_id:
            return m

    raise HTTPException(
        status_code=404,
        detail="Food item not found"
    )

@app.post("/orders/")
def place_order(order:Order):
    for m in menu:
        if m["id"] == order.food_id:
            if order.quantity <= 0 or order.quantity > 10:
                raise HTTPException(status_code=400, detail="Quantity must be between 1 and 10")
            total_price = m["price"]*order.quantity
            order_details = {
                "food_id": order.food_id,
                "quantity": order.quantity,
                "total_price": total_price
            }
            orders.append(order_details)
            return order_details
        
