from fastapi import FastAPI,Header,Depends,HTTPException

employees = [
    {"id": 1, "name": "Ravi", "salary": 45000},
    {"id": 2, "name": "Priya", "salary": 60000},
    {"id": 3, "name": "Arjun", "salary": 35000}
]

app = FastAPI()
def verify_api_key(x_api_key:str | None = Header(default=None)):
    if x_api_key!="tejabonda":
        raise HTTPException(
            status_code=401,
            detail="provide a valid key"
        )
    return True

@app.get("/home")
def home():
    return {"welcome to home beta"}

@app.get("/employees")
def get_employees(key:bool = Depends(verify_api_key)):
    return employees

@app.get("/employees/{id}")
def get_id(id:int,key:bool = Depends(verify_api_key)):
    for e in employees:
        if e["id"] == id:
            return e
        raise HTTPException(
            status_code=404,
            detail="not found"
        )