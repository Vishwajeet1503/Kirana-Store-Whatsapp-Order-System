require("dotenv").config();
const mongoose = require("mongoose");
const Order = require("./models/Order");
const Payment = require("./models/Payment");
const { getBalance, getDebtors } = require("./utils/ledger");

(async () => {
  await mongoose.connect(process.env.MONGO_URI);

  await Order.create({
    customer: "Udhar Test", items: [{ name: "Rice", qty: "5KG", amount: 500 }],
    total: 500, sender: "test", paymentStatus: "credit",
  });
  await Order.create({
    customer: "Udhar Test", items: [{ name: "Oil", qty: "1L", amount: 150 }],
    total: 150, sender: "test", paymentStatus: "paid", paymentMode: "upi",
  });
  await Payment.create({ customer: "udhar test", amount: 200, mode: "upi", sender: "test" });

  console.log("Balance:", await getBalance("Udhar Test"));
  console.log("Debtors:", JSON.stringify(await getDebtors(3), null, 2));

  await Order.deleteMany({ sender: "test", customer: "Udhar Test" });
  await Payment.deleteMany({ sender: "test" });
  await mongoose.disconnect();
})();