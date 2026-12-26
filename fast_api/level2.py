from fastapi import FastAPI,HTTPException
from pydantic import BaseModel,Field
from typing import List,Optional
app = FastAPI()

students = [
    {
        "id": 1,
        "name": "Teja",
        "password": "123"
    },
    {
        "id": 2,
        "name": "Ravi",
        "password": "456"
    }
]
class Marks(BaseModel):
    id:int
    name:str
class Student(BaseModel):
    id: int
    name: str

#response model ante oka structure which is used to hide the non pydantic data anamata

@app.get("/student",response_model = Student)
def get_detials():
    return {
    "id":1,
    "name":"teja",
    "age":21
    }


@app.get("/marks", response_model=List[Marks])
def get_marks():
    return students

#optional where fields can be optional anthe

class optional(BaseModel):
    id:int
    name:str
    age: Optional[int]=None


class must(BaseModel):
    id:int
    name:str
    age: int

@app.post("/post")
def post_oprional(optional:optional):
    return optional

@app.post("/postnew")
def post_new(must:must):
    return must


#fields which are used to set boundaries for input data

votes = []
class fields(BaseModel):
    id:int = Field(ge=1,le=10000)
    name:str = Field(min_length=3)
    age: int = Field(ge=18,le=21)

@app.post("/voting")
def voting_data(voting:fields):
    votes.append(voting)
    return votes

@app.get("/records/{id}")
def get_voters(id:int):
    for v in votes:
        if v.id == id and v.age > 18:
            return v
        
    raise HTTPException(
                status_code=404,
                detail="not found and verified"
            )


#nested pydantic crucial

class Address(BaseModel):
    city: str

class Student(BaseModel):
    id: int
    address: Address

@app.post("/get_details")
def get_nested(details:Student):
    return details.address.city

