from fastapi import FastAPI,HTTPException
from pydantic import BaseModel,Field

products = [
    {"id": 1, "name": "Laptop", "price": 50000, "stock": 10},
    {"id": 2, "name": "Mouse", "price": 500, "stock": 25},
    {"id": 3, "name": "Keyboard", "price": 1500, "stock": 0},
    {"id": 4, "name": "Monitor", "price": 12000, "stock": 5}
]
class Model_product(BaseModel):
    id:int 
    name:str
    price:int=Field(ge=0)
    stock:int=Field(ge=0)


app = FastAPI()

@app.get("/products")
def get_all_products():
    return products

@app.get("/products/{id}")
def get_one_products(id:int):
    for p in products:
        if p["id"] == id:
            return p
    raise HTTPException(
        status_code=404,
        detail="not exist"
    )

@app.post("/products")
def add_priducts(Model:Model_product):
    products.append(Model.id,Model.name,Model.price,Model.stock)
    return {"response":"success"}

@app.put("/products/{id}")
def update_product(id:int,Model:Model_product):
    for p in products:
        if p["id"] == id:
            p.name = Model.name
            p.price = Model.price
            p.stock = Model.stock

    return {"response":"successfully updated"}


@app.delete("/products/{id}")
def delete_product(id:int):
    for i, p in enumerate (products):
        if p["id"] == id:
            deleted = p.pop(i)
            return {f"{id} was deleted successfully"}


@app.get("/products/search")
def search_products(
    min_price: float | None = None,
    max_price: float | None = None,
    available: bool | None = None
):
    results = products.copy()
    if min_price is not None:
        results = [p for p in results if p["price"]>=min_price]

    if max_price is not None:
            results = [p for p in results if p["price"] <= max_price]

    if available is not None:
        if available:
            result = [p for p in result if p["stock"] > 0]
        else:
            result = [p for p in result if p["stock"] == 0]

    return result