const arr = [1, 1, 2, 2, 3, 4, 4];

let write = 1;

for(read = 1;read<arr.length;read++){
    if(arr[write-1] !== arr[read])
    {
        arr[write] = arr[read]
        write++
    }
}

console.log(arr)