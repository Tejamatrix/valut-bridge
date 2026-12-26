
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()

documents = []

class model(BaseModel):
    id : int
    title : str
    content : str

@app.post("/documents")
def post_documents(model:model):
    documents.append(model)
    raise HTTPException(
        status_code=200,
        detail="created"
    )
    return documents

@app.get("/documents")
def get_documents():
    return documents

@app.get("/documents/{get_id}")
def get_info(get_id:int):
    if documents["id"] == get_id:
     return documents
    else:
        raise HTTPException(
            status_code=404,
            detail="not found"
        )