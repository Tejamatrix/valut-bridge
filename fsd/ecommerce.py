# get_user()	2 seconds	Independent
# get_product()	3 seconds	Independent
# check_inventory()	4 seconds	Requires product
# get_discount()	2 seconds	Requires user
# generate_invoice()	1 second	Requires inventory and discount results
import asyncio
async def get_user():
    print("getting users")
    await asyncio.sleep(2)
    return "teja"

async def get_product():
    print("wait the products are loading")
    await asyncio.sleep(3)
    return "laptop"

async def check_inventory(product):
    print("wait the products checkings are loading")
    await asyncio.sleep(4)
    return f"{product} available"

async def get_discount(user):
    print("validating your coupon")
    await asyncio.sleep(2)
    return "coupon applied"

async def generate_invoice(user,product,inventory,discounts):
    print("generating invoice")
    await asyncio.sleep(1)
    return f"{inventory}and ur discount is {discounts} and {user} and purchased {product}"


async def main():
    user,product = asyncio.gather(
        get_user(),
        get_product()
    )
    inventory,discount = asyncio.gather(
        check_inventory(product),
        get_discount(user)
    )

    invoice = await generate_invoice(user,product,inventory,discount)

    print(inventory)
    print(discount)
    print(invoice)

asyncio.run(main())




# import asyncio
# import time

# async def get_user():
#     print("Getting user...")
#     await asyncio.sleep(2)
#     return "teja"

# async def get_product():
#     print("Loading product...")
#     await asyncio.sleep(3)
#     return "laptop"

# async def check_inventory(product):
#     print("Checking inventory...")
#     await asyncio.sleep(4)
#     return f"{product} available"

# async def get_discount(user):
#     print("Validating coupon...")
#     await asyncio.sleep(2)
#     return "coupon applied"

# async def generate_invoice(user, product, inventory, discount):
#     print("Generating invoice...")
#     await asyncio.sleep(1)

#     return (
#         f"User: {user}\n"
#         f"Product: {product}\n"
#         f"Inventory: {inventory}\n"
#         f"Discount: {discount}"
#     )

# async def main():
#     start = time.perf_counter()

#     # Stage 1: Independent tasks
#     user, product = await asyncio.gather(
#         get_user(),
#         get_product()
#     )

#     # Stage 2: Dependent tasks
#     inventory, discount = await asyncio.gather(
#         check_inventory(product),
#         get_discount(user)
#     )

#     # Stage 3: Final dependent task
#     invoice = await generate_invoice(
#         user, product, inventory, discount
#     )

#     print("\n----- INVOICE -----")
#     print(invoice)

#     end = time.perf_counter()
#     print(f"\nTotal execution time: {end - start:.2f} seconds")

# asyncio.run(main())
