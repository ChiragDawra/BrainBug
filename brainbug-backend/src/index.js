import "dotenv/config";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import { jwtSecret } from "./middleware/auth.js";


// Fail at start-up, not on the first sign-in, if production has no JWT secret.
jwtSecret();
if (!process.env.MONGO_URI) {
  console.error("MONGO_URI is not set");
  process.exit(1);
}
if (!process.env.GEMINI_API_KEY) {
  console.warn("GEMINI_API_KEY is not set: analyses will use the built-in checks only.");
}

const PORT = process.env.PORT || 5001;

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB connected");
    createApp().listen(PORT, () => console.log(`BrainBug backend on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error("Could not connect to MongoDB:", err.message);
    process.exit(1);
  });
