const arr = [12, 35, 127, 89, 234, 156];   //234 in large   127 in sec   156 await
let largest = arr[0]
let seclarge = -Infinity
for(i=1;i<=arr.length;i++)
{
    if(arr[i]>largest)
    {
        seclarge = largest
        largest = arr[i]
    }
    else if(largest>arr[i] && arr[i]>seclarge)
    {
        seclarge = arr[i]
    }
}
console.log(largest)
console.log(seclarge)