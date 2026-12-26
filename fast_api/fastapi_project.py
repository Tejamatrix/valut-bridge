from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from typing import Optional

app = FastAPI()

votes = []

class Address(BaseModel):
    city: str
    pincode: int

#combination of fields and optional related to typing

class Voter(BaseModel):
    id: int = Field(ge=1, le=10000)
    name: str = Field(min_length=3)
    age: int = Field(ge=18, le=21)
    address: Address
    branch: Optional[str] = None

class UpdateBranch(BaseModel):
    id: int
    branch: str

@app.post("/register")
def register(voter: Voter):

    for v in votes:
        if v.id == voter.id:
            raise HTTPException(
                status_code=400,
                detail="Voter already exists"
            )

    votes.append(voter)

    return {
        "message": "Registered Successfully"
    }

@app.get("/voters")
def get_voters():
    return votes

@app.get("/voters/{id}")
def get_voter(id: int):

    for v in votes:
        if v.id == id:
            return v

    raise HTTPException(
        status_code=404,
        detail="Voter not found"
    )

@app.get("/search")
def search(age: int):

    result = []

    for v in votes:
        if v.age >= age:
            result.append(v)

    return result

@app.put("/update_branch")
def update_branch(data: UpdateBranch):

    for v in votes:

        if v.id == data.id:

            v.branch = data.branch

            return {
                "message": "Updated"
            }

    raise HTTPException(
        status_code=404,
        detail="Voter not found"
    )

@app.delete("/delete/{id}")
def delete_voter(id: int):

    for index, voter in enumerate(votes):

        if voter.id == id:

            votes.pop(index)

            return {
                "message": "Deleted"
            }

    raise HTTPException(
        status_code=404,
        detail="Voter not found"
    )


@app.get("/city/{city}")
def get_city(city:str):
    result = []

    for v in votes:
        if v.address.city.lower() == city.lower():
            result.append(v)

    return result