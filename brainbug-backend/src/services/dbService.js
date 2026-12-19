import BugEntry from "../models/bugEntry.model.js";

export const saveBugEntry = async (bugData) => new BugEntry(bugData).save();

/** A user's history, newest first, with only the fields the insights need. */
export const userHistory = async (userId, limit = 5000) =>
  BugEntry.find({ userId })
    .sort({ timestamp: -1 })
    .limit(limit)
    .select("bugType language filePath projectName timestamp")
    .lean();
