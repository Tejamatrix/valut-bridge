from fastapi import FastAPI,Depends,Header,HTTPException
from pydantic import BaseModel
from pydantic import BaseModel
app = FastAPI()

items = [
    {"item_id": "foo", "value": "The Foo Wrestlers"},
    {"item_id": "bar", "value": "The Bar Fighters"},
    {"item_id": "baz", "value": "The Baz Slammers"}
]

element = []

@app.get("/new")
def get_info():
    return items

@app.post("newe/{id}")
def post(id:int):
    element.append(id)
    return element

@app.get("/home")
def get_new():
    return

@app.get("/element")
def getelement():
    return element