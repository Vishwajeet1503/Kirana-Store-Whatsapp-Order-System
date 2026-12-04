const { parseOrders } = require("./utils/parseOrder");

const sample = `Ramesh - Rice 2KG, 500 RS

Rahul - sugar , 200Rs , 1KG

Komal - Milk , 1ltr , 50Rs
Sanket - Rice 2KG 500, Oil 1L 150
Neel Sugar 1KG 200`;

console.log(JSON.stringify(parseOrders(sample), null, 2));