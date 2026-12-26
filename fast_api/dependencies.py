from fastapi import FastAPI,Depends,HTTPException

app = FastAPI()

def get_user():
    return {"name": "Ravi", "role": "admin"}

def api_key():
    auth_key = "tejabonda"
    return auth_key

@app.get("/profile")
def profile(user : dict = Depends(get_user)):
    return user

@app.get("/authenticate/{user_key}")
def get_verified( user_key : str,key = Depends(api_key)):
    if key == user_key:
        return "user authenticate and u got the special offer code is 4nuoobvowerv"
    raise HTTPException(
        status_code=404,
        detail="no"
    )