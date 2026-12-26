const arr = [0, 1, 0, 3, 12];

let write = 0;

for (let read = 0; read < arr.length; read++) {
    if(arr[read]!==0)
    {
         [arr[write], arr[read]] = [arr[read], arr[write]];
         write++
    }
}

console.log(arr);