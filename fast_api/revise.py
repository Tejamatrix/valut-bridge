from fastapi import FastAPI, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional

employees = [
    {"id": 1, "name": "Ravi", "salary": 25000},
    {"id": 2, "name": "Teja", "salary": 50000},
    {"id": 3, "name": "Arjun", "salary": 35000},
    {"id": 4, "name": "Priya", "salary": 60000}
]

app = FastAPI()

@app.get("/get_data")
def get():
    for emp in employees:
        if emp["salary"] > 30000:
            return emp