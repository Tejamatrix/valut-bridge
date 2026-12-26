from fastapi import FastAPI,Depends,Header,HTTPException
from pydantic import BaseModel
from pydantic import BaseModel
app = FastAPI()

class model(BaseModel):
    item_id: str
    value: str

items = [
    {"item_id": "foo", "value": "The Foo Wrestlers"},
    {"item_id": "bar", "value": "The Bar Fighters"},
    {"item_id": "baz", "value": "The Baz Slammers"}
]

def key():
    api_key = "mysecretkey"
    return api_key

@app.get("/items/")
def get_all():
    return items

@app.get("/items/{item_id}")
def get_id(item_id: str, api_key: str = Depends(key)):
    for item in items:
        if item["item_id"] == item_id:
            return item
    raise HTTPException(status_code=404, detail="Item not found")

@app.post("/items/item")
def post_items(item: model, api_key: str = Depends(key)):
    items.append(item.dict())
    return item

@app.put("/items/{item_id}")
def put_items(item_id: str, item: model, api_key: str = Depends(key)):
    for i in range(len(items)):
        if items[i]["item_id"] == item_id:
            items[i] = item.dict()
            return items[i]
    raise HTTPException(status_code=404, detail="Item not found")


@app.delete("/items/{item_id}")
def delete_items(item_id: str, api_key: str = Depends(key)):
    for i in range(len(items)):
        if items[i]["item_id"] == item_id:
            deleted_item = items.pop(i)
            return {"message": "Item deleted", "item": deleted_item}
    raise HTTPException(status_code=404, detail="Item not found")