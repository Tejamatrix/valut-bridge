from fastapi import FastAPI,HTTPException
import asyncio

# app = FastAPI()

accounts = [
    {"id": 1, "name": "Ravi", "salary": 45000},
    {"id": 2, "name": "Priya", "salary": 60000},
    {"id": 3, "name": "Arjun", "salary": 350}
]

result = []

async def showcase(id,time):
    try:
        for a in accounts:
                if a["id"] == id:
                    result.append(a)
                    print("success")
        await asyncio.sleep(time)
        print(result)
    except Exception as e:
     print(f"Invalid request: {e}")


async def main():
    print("exucution started")
    res = await showcase(1,2)
    print("process is done")
    res = await showcase(2,2)
    print("process finished")
    res = await showcase(25,2)


asyncio.run(main())