const arr = [1, 1, 1, 2, 2, 3, 3, 3];
let write = 2
for(read =2;read<arr.length;read++)
{
    if(arr[read]!==arr[write-2])
    {
        arr[write] = arr[read]
        write++
    }
}

console.log(arr)
