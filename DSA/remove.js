const arr = [3, 2, 2, 3, 4, 5, 3];
const val = 3;

let move = 0;

for (let i = 0; i < arr.length; i++) {
    if (arr[i]!==val) {
        arr[move] = arr[i]
        move++
    }
}

console.log(arr.slice(0, move));
console.log(move);