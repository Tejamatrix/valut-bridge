import psycopg

def get_db():
    with psycopg.connect(
        dbname="bankdb",
        user="postgres",
        host="localhost",
        port=5432
    ) as conn:
        yield conn