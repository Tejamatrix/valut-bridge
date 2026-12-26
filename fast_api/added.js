const s = "anagram";
const t = "nagaram";

const map1 = new Map();
const map2 = new Map();


for(i=0;i<s.length;i++)
{
    if(map1.has(s[i]))
    {
        map1.set(s[i],map1.get(s[i])+1)
    }
    else
    {
        map1.set(s[i],1)
    }
}

for(j=0;j<t.length;j++)
{
    if(map2.has(t[j]))
    {
        map2.set(t[j],map2.get(t[j])+1)
    }
    else
    {
        map2.set(t[j],1)
    }
}
console.log(map1)
console.log(map2)


let equal = true;

for (const [key, value] of map1) {
   if(map1.has(key) !==map2.has(key))
   {
    equal = false
    break;
   }
}

console.log(equal);