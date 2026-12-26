function createWallet() {
    let balance = 1000;

    return function()
    {
        balance+=100
        return balance
    }
}

const wallet = createWallet();

console.log(wallet()); // 1100
console.log(wallet()); // 1200
console.log(wallet()); // 1300


function applyDiscount(price, discountFunction) {
    return discountFunction(price)
}

function tenPercent(price) {
     return price - (price * 10 / 100);
}

function twentyPercent(price) {
     return price - (price * 20 / 100);
}

console.log(applyDiscount(1000, tenPercent));    // 900
console.log(applyDiscount(1000, twentyPercent)); // 800