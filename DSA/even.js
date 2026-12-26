const arr = [4, -2, 7, -5, 0, -1, 8, -3];
let neg = 0
for(pos = 0;pos<arr.length;pos++){
    if(arr[pos]<0){
        [arr[neg],arr[pos]] = [arr[pos],arr[neg]]
        neg++
    }
}

console.log(arr)