// // 


// function greet(name){
//     console.log(name,"hello")
// }

// function process_user(callback){
//     callback("chandu")
// }

// console.log(process_user(greet))

// function verify_key(name,api_key,success,finall){
//     if(api_key === "teja_2322")
//     {
//         console.log(name,"ur eligible pls get access")
//         success()
//     }
//     else{
//         console.log("retry the code")
//     }
//     finall()
// }

// function messsage(){
//     console.log("welcome user ur a great guy")
// }
// function finall(){
//     console.log("ur welcome")
// }

// console.log(verify_key("chandu","teja_2322",messsage,finall))


// function verification(name,age,operation){
//     return operation(name,age)
// }

// function voter(name,age){
//     if(age >=18){
//         console.log("eligible")
//     }
//     else{
//         console.log("not eligible")
//     }
// }

// function aadhar(name,age){
//     if(age >=18){
//         console.log("major")
//     }
//     else{
//         console.log("minor")
//     }
// }

// console.log(verification("teja",19,voter))


// function getEmployees(limit = 10) {
//     console.log(limit+20-"12");
// }

// getEmployees();   // 10
// getEmployees(7);  // 5

// function starting(name,time1,time2){
//     console.log("started")
//     setTimeout(()=>{
//         console.log(name,"1st execution")
//     },time1)
//     setTimeout(()=>{
//         console.log(name,"2nd execution")
//     },time2)
//     console.log("ended")
// }

// starting("mani",2000,3000)
// starting("mani",6000,1000)
// starting("mani",8000,1000)


// function processSalary(salary, callback) {
//     return callback(salary)
// }

// const increment = (salary) => {
//     console.log(salary+salary*0.1)
// };

// const deduction = (salary) => {
//     console.log(salary-salary*0.05)
// };

// console.log(processSalary(20000, increment));
// console.log(processSalary(20000, deduction));



const employees = [
    { id: 1, name: "Ravi", salary: 20000, active: true },
    { id: 2, name: "Priya", salary: 35000, active: false },
    { id: 3, name: "Rahul", salary: 45000, active: true }
];

const find = employees.map(emp => emp.id)

console.log(find)