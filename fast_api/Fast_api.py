from fastapi import FastAPI
from pydantic import BaseModel
from typing import Optional
app = FastAPI()

documents =[]

class Model(BaseModel):
    id: int
    name:str
    roll:int

@app.get("/information")
def get_information():
    return documents

@app.post("/information")
def post_base_information(model:Model):
    documents.append(model)
    return {"success"}


@app.put("/information/{id}")
def put_base_information(id:int):
    for document in documents:
        if document["id"] == id:
            document.name = "raju"

    return "teja"


@app.get("/query")
def querying (id:int,name:str):
    if id == 1 and name == "raju":
        return {"user authenticated"}