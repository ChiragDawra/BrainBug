import bcrypt from "bcryptjs";
import User from "../models/user.model.js";
import { signToken } from "../middleware/auth.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const publicUser = (u) => ({ id: String(u._id), name: u.name, email: u.email });

export const signup = async (req, res) => {
  try {
    const name = String(req.body?.name ?? "").trim();
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    if (!name) return res.status(400).json({ error: "Name is required" });
    if (!EMAIL.test(email)) return res.status(400).json({ error: "Enter a valid email address" });
    if (password.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });
    if (await User.findOne({ email })) {
      return res.status(409).json({ error: "An account with this email already exists" });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash });
    return res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    console.error("Error in signup:", err);
    return res.status(500).json({ error: "Could not create the account" });
  }
};

export const login = async (req, res) => {
  try {
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    const user = await User.findOne({ email }).select("+passwordHash");
    // Same message whether the email or the password is wrong.
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: "Email or password is incorrect" });
    }
    return res.json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    console.error("Error in login:", err);
    return res.status(500).json({ error: "Could not sign in" });
  }
};

export const me = async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(401).json({ error: "Account not found" });
    return res.json({ user: publicUser(user) });
  } catch (err) {
    console.error("Error in me:", err);
    return res.status(500).json({ error: "Could not load the account" });
  }
};
