from fastapi import FastAPI,HTTPException
from pydantic import BaseModel

app = FastAPI()

documents = []

markss = [
     {
          "id":1,
          "marks":21,
          "grade":"C"
     },
      {
        "id":2,
         "marks":51,
          "grade":"b"
      },
      {
                "id":3,
                "marks":71,
                "grade":"A"
           },
            {
              "id":7,
               "marks":91,
                "grade":"O"
            },
            {
                          "id":2,
                           "marks":99,
                            "grade":"O"
                        },
     
     
]

@app.post("/documentz")
def post_info(id:int,roll:int):
    documents.append({
    "id": id,
    "roll": roll
})
    return {"created"}

@app.get("/documents")
def get_info():
    return documents

@app.put("/update")
def update_info(id:int,roll:int):
    for document in documents:
        if document["id"] == id:
                document["roll"] = roll
                return "success"

@app.delete("/delete")
def delete_info(id:int):
     for document in documents:
          if document["id"]== id:
               del document["roll"]

@app.get("/documents/{document_id}")
def get_path(document_id:int):
     return {document_id}



@app.get("/marks")
def marks(marks:int,id:int):
     results = []
     for m in markss:
          if m["marks"] > marks and m["id"] > id :
               results.append({
                    m["marks"],
                    m["id"]
               })
     return results


class Model(BaseModel):
     id:int
     

@app.get("/marks")
def model_get(model:Model):
     for m in markss:
          if m["id"] == model.id:
               return m["marks"]