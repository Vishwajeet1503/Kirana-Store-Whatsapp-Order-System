const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    customer: { type: String, required: true, trim: true },
    amount: { type: Number, required: true },
    mode: { type: String, default: null }, // "cash" | "upi" | null
    sender: { type: String, default: "" },
    rawText: { type: String, default: "" },
    status: { type: String, default: "active" },
    messageId: { type: String, default: null },
  },
  { timestamps: true },
);

paymentSchema.index(
  { messageId: 1 },
  { unique: true, partialFilterExpression: { messageId: { $type: "string" } } },
);

module.exports = mongoose.model("Payment", paymentSchema);
