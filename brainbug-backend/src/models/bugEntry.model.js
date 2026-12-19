import mongoose from "mongoose";
import { LANGUAGES } from "../services/staticAnalyzer.js";
const { Schema } = mongoose;

const bugEntrySchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  projectName: { type: String, required: true, trim: true },
  language: { type: String, required: true, enum: LANGUAGES },
  filePath: { type: String, required: true, trim: true },
  bugType: { type: String, required: true, index: true },
  rootCause: { type: String, required: true },
  recommendation: { type: String, required: true },
  suggestedFix: { type: String, required: true },
  /** Where the analysis came from: the AI model, or the built-in checks alone. */
  source: { type: String, enum: ["gemini", "static"], default: "static" },
  /** What the built-in checks found, kept so history shows the evidence. */
  findings: [
    {
      _id: false,
      rule: String,
      bugType: String,
      severity: String,
      line: Number,
      message: String,
    },
  ],
  /** True when this user had made the same kind of mistake before. */
  isRepeat: { type: Boolean, default: false },
  timestamp: { type: Date, default: Date.now, index: true },
});

bugEntrySchema.index({ userId: 1, timestamp: -1 });

const BugEntry = mongoose.model("BugEntry", bugEntrySchema);
export default BugEntry;
