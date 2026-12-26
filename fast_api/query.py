from fastapi import FastAPI

app = FastAPI()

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

@app.get("/products")
def get_query(id:int,marks:int):
    for m in markss:
        if m["id"] == 2:
            if m["marks"] == 51:
                return {"it actually a ssuccess"}