# get_product() → 3 seconds, returns "Laptop"
# get_price() → 5 seconds, returns 50000
# generate_bill(product, price) → 2 seconds, returns a formatted bill

import asyncio

products = ['laptop','mobile']

async def get_products():
    print("wait the products are loading")
    await asyncio.sleep(3)
    return "laptop"

async def get_price():
    print("wait the prices are loading")
    await asyncio.sleep(5)
    return 50000

async def generate_bill(product, price):
    print("wait the bill is generating")
    await asyncio.sleep(2)
    return f"{product} and the price is {price}"

async def main():
    product,price = await asyncio.gather(
        get_products(),
        get_price()
    )

    bill = await generate_bill(product,price)

    print(bill)

asyncio.run(main())
