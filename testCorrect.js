require("dotenv").config();
const mongoose = require("mongoose");
const { findOrders, applyEditAmount } = require("./utils/corrections");

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const found = await findOrders("Radha");
  console.log("Found:", found.map((o) => ({ id: o._id.toString(), total: o.total })));
  if (!found.length) return mongoose.disconnect();

  const updated = await applyEditAmount(found[0]._id, "Rice", 1000, "test");
  console.log("Updated total:", updated?.total);
  await mongoose.disconnect();
})();