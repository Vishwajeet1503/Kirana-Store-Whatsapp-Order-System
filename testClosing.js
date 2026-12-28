require("dotenv").config();
const mongoose = require("mongoose");
const { runClosingSummary } = require("./utils/scheduler");

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await runClosingSummary();
  await mongoose.disconnect();
})();