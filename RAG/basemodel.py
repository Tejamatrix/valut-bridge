from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()

product_db = {
    "id": 1,
    "name": "Laptop",
    "price": 55000,
    "stock": 10,
    "supplier_cost": 42000
}

class ProductResponse(BaseModel):
    id: int
    name: str 
    price: int
    stock:str

@app.get("/products/{product_id}", response_model=ProductResponse)
def get_product(product_id: int):
    for product in [product_db]:
        if product["id"] == product_id:
            return product

