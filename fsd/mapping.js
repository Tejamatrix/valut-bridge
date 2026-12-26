const { act } = require("react");

const users = [
  { id: 1, name: "Ravi", age: 22, active: true },
  { id: 2, name: "Priya", age: 19, active: false },
  { id: 3, name: "Arjun", age: 25, active: true },
  { id: 4, name: "Sneha", age: 20, active: true }
];


const filter = users.filter(n => n.active === true);
console.log(filter);

const activenames = filter.map(n=> n.name)
console.log(activenames)

const eligibleUsers = filter.filter(n=> n.age >= 21)
console.log(eligibleUsers)

const total = filter.reduce((acc,n) => {return acc+n.age},0 )


const orders = [
  { id: 1, amount: 500, status: "delivered" },
  { id: 2, amount: 300, status: "pending" },
  { id: 3, amount: 700, status: "delivered" },
  { id: 4, amount: 200, status: "cancelled" }
];


const delivered = orders.filter(n => n.status === "delivered")

const calculations = delivered.reduce((acc,n) => {return acc+n.amount},0)

