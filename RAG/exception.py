a = 20
b= 100

try:
    div = a/b
    print(div)
except:
    print(ZeroDivisionError)
finally:
    print("hello")


    