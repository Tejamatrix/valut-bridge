ransomNote = "hello";
magazine = "helloworld";

var canConstruct = function(ransomNote, magazine) {
    const map = new Map();
    for(i=0;i<ransomNote.length;i++)
    {
        if(map.has(ransomNote[i]))
        {
            map.set(ransomNote[i],map.get(ransomNote[i])+1)
        }
        else 
        {
            map.set(ransomNote[i],1)
        }
    }
    for(j=0;j<magazine.length;j++)
    {
        if(map.has(magazine[j]))
        {
            map.set(magazine[j],map.get(magazine[j])-1)
                    if (map.get(magazine[j]) === 0) {
    map.delete(magazine[j]);
}
        }
    }
return map.size === 0
}; 

console.log(canConstruct())
