import mongoose from "mongoose";
import env from "./env.js";

const connectDB = async (): Promise<void> => {
  await mongoose.connect(env.DATABASE_URL);
  console.log("MongoDB connected successfully");
};

export default connectDB;
