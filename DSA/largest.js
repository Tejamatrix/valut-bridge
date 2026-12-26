const arr = [12, 35, 127, 89, 234, 56];
let largest = arr[0]

for(i=1;i<=arr.length;i++)
{
    if(arr[i]>largest)
    {
        largest = arr[i]
    }
}
console.log(largest)