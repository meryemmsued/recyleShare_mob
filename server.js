import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { pool } from "./db.js";

const app = express();
app.use(express.json());

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, "public")));

const isValidRole = (role) => ["user", "collector", "admin"].includes(role);
const isValidItemType = (t) =>
  ["paper", "glass", "electronics", "plastics"].includes(t);
const isValidStatus = (s) => ["available", "reserved", "taken"].includes(s);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/register", async (req, res) => {
  const { name, email, password, role = "user" } = req.body ?? {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: "name, email, password required" });
  }
  if (!isValidRole(role)) {
    return res.status(400).json({ error: "Invalid role" });
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password, role)
       VALUES ($1, $2, $3, $4)
       RETURNING user_id, name, email, role`,
      [name, email, password, role],
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ error: "Email already exists" });
    }
    console.error("register failed", err);
    res.status(500).json({ error: "Register failed" });
  }
});

app.post("/api/login", async (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password required" });
  }
  try {
    const { rows } = await pool.query(
      "SELECT user_id, name, email, role FROM users WHERE email=$1 AND password=$2",
      [email, password],
    );
    if (!rows.length) {
      return res.status(401).json({ error: "Invalid credentials" });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error("login failed", err);
    res.status(500).json({ error: "Login failed" });
  }
});

app.get("/api/users", async (_req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT user_id, name, email, role FROM users ORDER BY user_id",
    );
    res.json(rows);
  } catch (err) {
    console.error("users query failed", err);
    res.status(500).json({ error: "Failed to load users" });
  }
});

app.get("/api/items", async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT i.item_id,
              i.type,
              i.description,
              i.weight_kg,
              i.status,
              i.created_at,
              u.name AS owner_name
       FROM items i
       JOIN users u ON u.user_id = i.owner_id
       ORDER BY i.item_id`,
    );
    res.json(rows);
  } catch (err) {
    console.error("items query failed", err);
    res.status(500).json({ error: "Failed to load items" });
  }
});

app.post("/api/items", async (req, res) => {
  const { owner_id, type, description, weight_kg } = req.body ?? {};
  if (!owner_id || !type || !weight_kg) {
    return res.status(400).json({ error: "owner_id, type, weight_kg required" });
  }
  if (!isValidItemType(type)) {
    return res.status(400).json({ error: "Invalid item type" });
  }
  if (Number(weight_kg) <= 0) {
    return res.status(400).json({ error: "weight_kg must be positive" });
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO items (owner_id, type, description, weight_kg, status)
       VALUES ($1, $2, $3, $4, 'available')
       RETURNING item_id, owner_id, type, description, weight_kg, status, created_at`,
      [owner_id, type, description ?? "", weight_kg],
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error("create item failed", err);
    res.status(500).json({ error: "Failed to create item" });
  }
});

app.get("/api/reservations", async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.res_id,
              r.res_date,
              i.item_id,
              i.type,
              i.weight_kg,
              g.name AS giver,
              c.name AS collector
       FROM reservations r
       JOIN items i ON i.item_id = r.item_id
       LEFT JOIN users g ON g.user_id = r.giver_id
       LEFT JOIN users c ON c.user_id = r.collector_id
       ORDER BY r.res_id`,
    );
    res.json(rows);
  } catch (err) {
    console.error("reservations query failed", err);
    res.status(500).json({ error: "Failed to load reservations" });
  }
});

app.post("/api/reservations", async (req, res) => {
  const { item_id, collector_id, giver_id } = req.body ?? {};
  if (!item_id || !collector_id || !giver_id) {
    return res
      .status(400)
      .json({ error: "item_id, collector_id, giver_id required" });
  }
  try {
    // Ensure item is available
    const { rows: itemRows } = await pool.query(
      "SELECT status FROM items WHERE item_id=$1",
      [item_id],
    );
    if (!itemRows.length) {
      return res.status(404).json({ error: "Item not found" });
    }
    if (itemRows[0].status !== "available") {
      return res.status(409).json({ error: "Item not available" });
    }
    const { rows } = await pool.query(
      `INSERT INTO reservations (item_id, collector_id, giver_id)
       VALUES ($1, $2, $3)
       RETURNING res_id, item_id, collector_id, giver_id, res_date`,
      [item_id, collector_id, giver_id],
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error("create reservation failed", err);
    res.status(500).json({ error: "Failed to create reservation" });
  }
});

app.get("/api/items/unreserved", async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT i.item_id, i.type, i.description, i.weight_kg
       FROM items i
       WHERE NOT EXISTS (
         SELECT 1 FROM reservations r WHERE r.item_id = i.item_id
       )
       ORDER BY i.item_id`,
    );
    res.json(rows);
  } catch (err) {
    console.error("unreserved items query failed", err);
    res.status(500).json({ error: "Failed to load unreserved items" });
  }
});

app.get("/api/collectors/heavy", async (req, res) => {
  const minWeight = Number(req.query.min ?? 20);
  try {
    const { rows } = await pool.query(
      `SELECT r.collector_id,
              c.name AS collector_name,
              SUM(i.weight_kg) AS total_collected
       FROM reservations r
       JOIN items i ON r.item_id = i.item_id
       JOIN users c ON c.user_id = r.collector_id
       GROUP BY r.collector_id, c.name
       HAVING SUM(i.weight_kg) > $1
       ORDER BY total_collected DESC`,
      [minWeight],
    );
    res.json(rows);
  } catch (err) {
    console.error("collector summary query failed", err);
    res.status(500).json({ error: "Failed to load collector summary" });
  }
});

app.get("/api/user/:id/summary", async (req, res) => {
  const uid = Number(req.params.id);
  if (!Number.isInteger(uid)) {
    return res.status(400).json({ error: "Invalid user id" });
  }
  try {
    const { rows } = await pool.query(
      "SELECT * FROM get_user_summary($1)",
      [uid],
    );
    res.json(rows[0] ?? null);
  } catch (err) {
    console.error("user summary query failed", err);
    res.status(500).json({ error: "Failed to load user summary" });
  }
});

// Catch-all to serve the front-end
app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

const port = process.env.PORT ?? 3000;
app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});

