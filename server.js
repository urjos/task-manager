const express = require("express");
const cors = require("cors");
const Database = require("better-sqlite3");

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
