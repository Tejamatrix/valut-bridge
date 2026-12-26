# Requirements:
# - Find the account using account_id.
# - If the deposit is zero or negative, print "Invalid deposit amount".
# - Otherwise, add the deposit to the existing balance.
# - Stop the loop after processing the account.
# - Print the updated accounts list.
# Expected output:
# [    {"id": 1, "balance": 10000},    {"id": 2, "balance": 13000},    {"id": 3, "balance": 15000}]



accounts = [
    {"id": 1, "balance": 10000},
    {"id": 2, "balance": 8000},
    {"id": 3, "balance": 15000}
]

account_id = 2
deposit = 5000

for a in accounts:
    if a["id"] == id:
         if deposit >=0:
                a["balance"]+=deposit
                break
         else:
              print("invalid amount")
        
print(accounts)
