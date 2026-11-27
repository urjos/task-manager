const express = require("express");
const cors = require("cors");
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const SECRET = process.env.JWT_SECRET || "dev-secret"; // en producción, variable de entorno

const app = express();
app.use(cors());
app.use(express.json());

const db = new Database("tasks.db");
db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL
  )
`);

app.post("/api/auth/register", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password || password.length < 6) {
    return res.status(400).json({ error: "Datos inválidos" });
  }
  try {
    const hash = await bcrypt.hash(password, 10);
    db.prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)").run(
      email.toLowerCase(),
      hash,
    );
    res.status(201).json({ message: "Usuario creado" });
  } catch {
    res.status(409).json({ error: "El email ya está registrado" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;
  const user = db
    .prepare("SELECT * FROM users WHERE email = ?")
    .get((email || "").toLowerCase());
  if (!user || !(await bcrypt.compare(password || "", user.password_hash))) {
    return res.status(401).json({ error: "Credenciales incorrectas" });
  }
  const token = jwt.sign({ sub: user.id }, SECRET, { expiresIn: "1h" });
  res.json({ token });
});

function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "No autenticado" });
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Token inválido o expirado" });
  }
}

app.use("/api/tasks", auth);

app.get("/api/tasks", (req, res) => {
  const rows = db.prepare("SELECT * FROM tasks ORDER BY id DESC").all();
  res.json(rows.map((t) => ({ ...t, done: !!t.done })));
});

app.post("/api/tasks", (req, res) => {
  const { title } = req.body;
  if (typeof title !== "string" || !title.trim()) {
    return res.status(400).json({ error: "title es obligatorio" });
  }
  const info = db
    .prepare("INSERT INTO tasks (title) VALUES (?)")
    .run(title.trim());
  res
    .status(201)
    .json({ id: info.lastInsertRowid, title: title.trim(), done: false });
});

app.patch("/api/tasks/:id", (req, res) => {
  const { done } = req.body;
  const info = db
    .prepare("UPDATE tasks SET done = ? WHERE id = ?")
    .run(done ? 1 : 0, req.params.id);
  if (info.changes === 0)
    return res.status(404).json({ error: "No encontrada" });
  res.json({ id: Number(req.params.id), done: !!done });
});

app.delete("/api/tasks/:id", (req, res) => {
  const info = db.prepare("DELETE FROM tasks WHERE id = ?").run(req.params.id);
  if (info.changes === 0)
    return res.status(404).json({ error: "No encontrada" });
  res.status(204).end();
});

app.listen(3001, () => console.log("API en http://localhost:3001"));
