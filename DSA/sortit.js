const arr = [-10];
let sorted = true

for(i=0;i<=arr.length-1;i++)
{
if(arr[i]>arr[i+1])
{
    sorted = false
    break;
}
}
console.log(sorted)
