const mongoose = require("mongoose");

const auditSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
    action: String, // "edit_amount" | "cancel"
    before: Object,
    after: Object,
    by: String,
  },
  { timestamps: true }
);

module.exports = mongoose.model("Audit", auditSchema);