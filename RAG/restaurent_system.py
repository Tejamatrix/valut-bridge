from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI()

class Food:
    def __init__(self, id, name, price, category, available):
        self.id = id
        self.name = name
        self.price = price
        self.category = category
        self.available = available


menu = [
    Food(1, "Chicken Biryani", 250, "Non-Veg", True),
    Food(2, "Paneer Biryani", 200, "Veg", True),
    Food(3, "Chicken Pizza", 350, "Non-Veg", False),
    Food(4, "Veg Burger", 120, "Veg", True),
    Food(5, "French Fries", 100, "Veg", True)
]

class FoodCreate(BaseModel):
    name: str
    price: int = Field(gt=0)
    category: str
    available: bool = True

orders = []
next_food_id = 6
next_order_id = 1

@app.get("/menu")
def get_menu():
    return menu


@app.get("/menu/search")
def get_search(
    category: str | None = None,
    max_price: int | None = None,
    available: bool | None = None
):
    result = menu.copy()

    if category is not None:
        result = [m for m in menu if m["category"] == category]

    if max_price is not None:
        result = [m for m in menu if m["price"] <= max_price]

    if available is not None:
        result = [m for m in menu if m["available"] == True]

    return result

@app.get("/menu/{id}")
def get_menu(id:int):
    for m in menu:
        if m["id"] == id:
            return m

@app.post("/menu")
def post_data(Model:FoodCreate):
    new_data = Food(
        Model.name,
        Model.price,
        Model.category,
        Model.available
    )
    menu.append(new_data)
    return new_data

@app.put("/menu/{id}")
def update_data(Model:FoodCreate):
    for m in menu:
        if m["id"] == id:
            m["name"] = Model.name
            m["price"] = Model.price
            m["category"] = Model.category
            m["available"] = Model.available

            return m

class OrderItem(BaseModel):
    food_id: int
    quantity: int = Field(gt=0)


class OrderCreate(BaseModel):
    customer_name: str
    items: list[OrderItem]

@app.post("/orders")
def order(order:OrderCreate):
    