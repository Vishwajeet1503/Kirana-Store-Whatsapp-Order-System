require("dotenv").config();
const mongoose = require("mongoose");
const Order = require("./models/Order");

const COUNT = 500;
const DAYS = 30;
const EMPLOYEES = ["919000000001", "919000000002", "919000000003"];

const NAMES = [
  "Ramesh",
  "Suresh",
  "Mahesh",
  "Rajesh",
  "Amit",
  "Rahul",
  "Rohit",
  "Vikas",
  "Sanjay",
  "Ajay",
  "Vijay",
  "Anil",
  "Sunil",
  "Manoj",
  "Deepak",
  "Pankaj",
  "Nitin",
  "Sachin",
  "Yogesh",
  "Ganesh",
  "Prakash",
  "Dinesh",
  "Kiran",
  "Sandeep",
  "Mangesh",
  "Ninad",
  "Vedant",
  "Manthan",
  "Sanket",
  "Neel",
  "Piyush",
  "Digvijay",
  "Radha",
  "Komal",
  "Rohini",
  "Pooja",
  "Priya",
  "Anita",
  "Sunita",
  "Kavita",
  "Meena",
  "Rekha",
  "Lata",
  "Shweta",
  "Neha",
  "Jyoti",
  "Savita",
  "Archana",
  "Swati",
  "Madhuri",
];

// name, Hindi name, unit, price per unit, allowed quantities
const ITEMS = [
  ["Rice", "chawal", "KG", 60, [1, 2, 5, 10]],
  ["Sugar", "cheeni", "KG", 45, [1, 2, 5]],
  ["Atta", "atta", "KG", 40, [2, 5, 10]],
  ["Dal", "dal", "KG", 120, [1, 2]],
  ["Salt", "namak", "KG", 25, [1, 2]],
  ["Tea", "chai patti", "KG", 400, [1, 2]],
  ["Oil", "tel", "L", 150, [1, 2, 5]],
  ["Milk", "doodh", "L", 55, [1, 2, 3]],
  ["Soap", "sabun", "PCS", 40, [1, 2, 4]],
  ["Biscuits", "biscuit", "PCS", 20, [2, 5, 10]],
  ["Eggs", "ande", "PCS", 7, [6, 12, 30]],
  ["Maggi", "maggi", "PCS", 14, [2, 5, 10]],
];

const rand = (a) => a[Math.floor(Math.random() * a.length)];
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

function makeItem() {
  const [name, hindi, unit, price, qtys] = rand(ITEMS);
  const q = rand(qtys);
  return { name, hindi, unit, q, amount: Math.round((price * q) / 5) * 5 || 5 };
}

function qtyText(i, style) {
  if (style === "lower") return `${i.q}${i.unit.toLowerCase()}`;
  if (style === "space") return `${i.q} ${i.unit}`;
  return `${i.q}${i.unit}`;
}

function rawFor(customer, items) {
  const f = randInt(1, 6);
  if (f === 1)
    // Name - Item Qty Amount, Item Qty Amount
    return (
      `${customer} - ` +
      items.map((i) => `${i.name} ${qtyText(i)} ${i.amount}`).join(", ")
    );
  if (f === 2)
    // Name - Item Qty, Amount RS
    return (
      `${customer} - ` +
      items
        .map((i) => `${i.name} ${qtyText(i, "space")}, ${i.amount} RS`)
        .join(", ")
    );
  if (f === 3)
    // Name - item , 200Rs , 1KG
    return (
      `${customer} - ` +
      items
        .map(
          (i) =>
            `${i.name.toLowerCase()} , ${i.amount}Rs , ${qtyText(i, "lower")}`,
        )
        .join(" , ")
    );
  if (f === 4)
    // no dash
    return (
      `${customer} ` +
      items.map((i) => `${i.name} ${qtyText(i)} ${i.amount}`).join(", ")
    );
  if (f === 5 && items.length === 1) {
    // Hinglish, single item
    const i = items[0];
    return `${customer} ko ${i.q} ${i.unit === "KG" ? "kilo" : i.unit === "L" ? "litre" : "piece"} ${i.hindi} diya, ${i.amount} rupay`;
  }
  return (
    `${customer} - ` +
    items.map((i) => `${i.name} ${qtyText(i)} Rs ${i.amount}`).join(", ")
  );
}

function randomDate() {
  const d = new Date(Date.now() - randInt(0, DAYS - 1) * 86400000);
  const day = new Date(d.getTime() + 5.5 * 3600000).toISOString().slice(0, 10); // IST date
  const hh = String(randInt(9, 21)).padStart(2, "0");
  const mm = String(randInt(0, 59)).padStart(2, "0");
  return new Date(`${day}T${hh}:${mm}:00+05:30`);
}

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const docs = [];

  for (let n = 0; n < COUNT; n++) {
    const customer = rand(NAMES);
    const picked = [];
    while (picked.length < randInt(1, 3)) {
      const it = makeItem();
      if (!picked.some((p) => p.name === it.name)) picked.push(it);
    }
    const items = picked.map((i) => ({
      name: i.name,
      qty: qtyText(i),
      amount: i.amount,
    }));
    const date = randomDate();
    docs.push({
      customer,
      items,
      total: items.reduce((s, i) => s + i.amount, 0),
      sender: rand(EMPLOYEES),
      rawText: rawFor(customer, picked),
      needsReview: false,
      parseMethod: "seed",
      status: "active",
      createdAt: date,
      updatedAt: date,
    });
  }

  await Order.insertMany(docs);
  console.log(`Inserted ${docs.length} orders`);
  await mongoose.disconnect();
})();
