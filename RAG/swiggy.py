from fastapi import FastAPI, HTTPException

app = FastAPI()



orders = [
    {"order_id": 101, "food": "Biryani", "quantity": 2, "total_price": 500},
    {"order_id": 102, "food": "Pizza", "quantity": 1, "total_price": 400},
    {"order_id": 103, "food": "Burger", "quantity": 4, "total_price": 600},
    {"order_id": 104, "food": "Biryani", "quantity": 3, "total_price": 750},
    {"order_id": 105, "food": "Pizza", "quantity": 2, "total_price": 800},
    {"order_id": 106, "food": "Fried Rice", "quantity": 1, "total_price": 180}
]


@app.get("/orders/filter")
def filter_orders(min_price: int):
    filter_orders = [order for order in orders if order["total_price"] >= min_price]
    if not filter_orders:
        raise HTTPException(status_code=404, detail="No orders found with the specified minimum price") 
    return filter_orders

@app.get("/orders/search")
def search_orders(food: str):
    for order in orders:
        if order["food"].lower() == food.lower():
            return order
    raise HTTPException(status_code=404, detail="Order not found")
@app.get("/orders/sort")
def sort_orders():
    sorted_orders = sorted(orders, key=lambda x: x["total_price"], reverse=True)
    return sorted_orders