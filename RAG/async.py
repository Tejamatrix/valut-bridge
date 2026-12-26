import asyncio

async def download_pdf():
    print("Downloading PDF...")
    await asyncio.sleep(5)
    return "document.pdf"


async def check_database():
    print("Checking database...")
    await asyncio.sleep(3)
    return "Database connected"


async def extract_text(filename):
    print("Extracting text from", filename)
    await asyncio.sleep(4)
    return "Extracted PDF content"


async def main():
    # Step 1: Run download_pdf and
    # check_database concurrently

    # Step 2: Store their returned results

    # Step 3: Extract text using the filename

    # Step 4: Print the extracted text

    pass


asyncio.run(main())