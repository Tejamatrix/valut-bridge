function subarraySum(nums, k) {
    added = []
    for(i=0;i<=nums.length();i++)
    {
        added+= nums[i]
    }
}

console.log(subarraySum([1, 2, 3], 3));
// Expected: 2

console.log(subarraySum([1, 1, 1], 2));
// Expected: 2

console.log(subarraySum([1, -1, 1, -1], 0));
// Expected: 4

console.log(subarraySum([0, 0, 0], 0));
// Expected: 6