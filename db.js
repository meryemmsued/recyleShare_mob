import dotenv from "dotenv";
import pkg from "pg";

dotenv.config();

const { Pool } = pkg;

const connectionString =
  process.env.DATABASE_URL ??
  "postgres://postgres:123@localhost:5432/proje"

export const pool = new Pool({
  connectionString,
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
});

pool.on("error", (err) => {
  // Log to stderr so hosting providers capture it
  console.error("Unexpected PG pool error", err);
});

