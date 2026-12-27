require("dotenv").config();
const mongoose = require("mongoose");
const Order = require("./models/Order");
const Payment = require("./models/Payment");
const { getBalance } = require("./utils/ledger");

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const re = /^ravi test$/i;

  const orders = await Order.find({ customer: re }).lean();
  console.log("ORDERS:");
  orders.forEach((o) =>
    console.log(" ", o._id.toString(), o.total, o.paymentStatus, o.status, o.createdAt.toISOString())
  );

  const pays = await Payment.find({ customer: re }).lean();
  console.log("PAYMENTS:");
  pays.forEach((p) =>
    console.log(" ", p._id.toString(), p.amount, p.mode, p.status, p.createdAt.toISOString())
  );

  console.log("BALANCE:", await getBalance("Ravi Test"));
  await mongoose.disconnect();
})();