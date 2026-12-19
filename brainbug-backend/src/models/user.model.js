import mongoose from "mongoose";
const { Schema } = mongoose;

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    /** bcrypt hash; never the password itself. */
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: true },
);

const User = mongoose.model("User", userSchema);
export default User;
