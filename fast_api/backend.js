function add(a, b) {
    return a+b
}

console.log(add(1,2))

function numbers(a,b,operation){
    return operation(a,b)
}

const result = numbers(2,3,(a,b)=>a*b)

console.log(result)

function banking(){
    let balance = 0;
    return function deposite(amount){
        balance+=amount
        return balance
    }
}

const resulting = banking()

console.log(resulting(100))
console.log(resulting(200))
console.log(resulting(300))
