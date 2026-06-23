import { connect } from "mongoose";
import dotenv from "dotenv";
import logger from "../logger";

dotenv.config();

export default async function connectMongo() {
  try {
    await connect(String(process.env.DB_URL));
    logger.info("Database is connected");
  } catch (err) {
    logger.error("Database connection error" + err);
  }
}
