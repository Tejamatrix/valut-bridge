# Find the product using product_id.
# Check whether the quantity is greater than zero.
# If not, print "Invalid quantity".
# Check whether sufficient stock is available.
# If sufficient, deduct the quantity from the stock.
# Otherwise, print "Insufficient stock".
# Stop the loop after processing the matching product.
# Print the updated products.

products = [
    {"id": 1, "name": "Laptop", "stock": 10},
    {"id": 2, "name": "Mobile", "stock": 20},
    {"id": 3, "name": "Keyboard", "stock": 15}
]

product_id = 2
quantity = 5

for p in products:
    if p["id"] == product_id:
        if quantity > 0:
            if p["stock"] >= quantity:
                p["stock"]-=quantity
            else:
                print("insufficient quantity")
        else:
            print("quantity must be greater then 0")   

        break     

print(products)