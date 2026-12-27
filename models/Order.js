const mongoose = require("mongoose");

const itemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    qty: { type: String, default: "" },
    amount: { type: Number, default: 0 },
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    customer: { type: String, required: true, trim: true },
    items: [itemSchema],
    total: { type: Number, default: 0 },
    sender: { type: String, default: "" },
    rawText: { type: String, default: "" },
    needsReview: { type: Boolean, default: false },
    parseMethod: { type: String, default: "rules" },
    messageId: { type: String, default: null },
    lineNo: { type: Number, default: 0 },
    paymentStatus: { type: String, default: "paid" },
    paymentMode: { type: String, default: null },
    status: { type: String, default: "active" },
  },
  { timestamps: true },
);
orderSchema.index(
  { messageId: 1, lineNo: 1 },
  { unique: true, partialFilterExpression: { messageId: { $type: "string" } } },
);
module.exports = mongoose.model("Order", orderSchema);
