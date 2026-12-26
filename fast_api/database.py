import psycopg

def get_db():
     with psycopg.connect(
             dbname="postgres",
             user="postgres",
             host="localhost",
             port=5432
         ) as conn:
             yield conn

def get_message():
    yield "Database Connected"
