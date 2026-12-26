import { DatabaseSync } from "node:sqlite"; // built into Node, nothing to install

export const db = new DatabaseSync(process.env.DB_FILE ?? "todos.db");

const isNew = !db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'todos'").get();

if (isNew) {
  db.exec(`
    CREATE TABLE todos (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      title       TEXT    NOT NULL,
      description TEXT    NOT NULL DEFAULT '',
      completed   INTEGER NOT NULL DEFAULT 0,
      createdAt   TEXT    NOT NULL
    )
  `);
  const add = db.prepare("INSERT INTO todos (title, description, completed, createdAt) VALUES (?, ?, ?, ?)");
  const samples: [string, string, number][] = [
    ["Buy groceries", "Milk, eggs, bread and fruit", 0],
    ["Learn React hooks", "useState and useEffect first", 1],
    ["Build a Flutter list screen", "Use ListView.builder", 0],
    ["Call the dentist", "", 0],
    ["Go for a run", "30 minutes in the park", 1],
    ["Read 20 pages", "", 0],
    ["Pay the electricity bill", "Due at the end of the month", 1],
    ["Plan the weekend trip", "Check trains and hotels", 0],
  ];
  for (const sample of samples) add.run(...sample, new Date().toISOString());
}
