const arr = [10, 25, 60, 35, 80, 45, 15, 50];

const min = 20;
const max = 50;

let write = 0;

for(read =0;read<arr.length;read++)
{
    if(arr[read]>=min && arr[read]<=max)
    {
        arr[write] = arr[read]
        write++
    }
}

console.log(arr.slice(0, write));
console.log(write);