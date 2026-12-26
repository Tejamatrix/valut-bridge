from fastapi import FastAPI, Header, Depends, HTTPException

app = FastAPI()

def verify(key:str):
    key = "tejabonda"
    return key

@app.get("/details")
def get_students(key:str,verified:str = Depends(verify)):
    if verified != key:
      raise HTTPException(
        status_code=401
      )
    return {"name":"teja"}

