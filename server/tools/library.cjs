/* For the tests: a library as it is in the server's database. library(<data folder>[, <username>]) → its text, or
   null; without a name the first account's */
const fs = require("fs"), path = require("path"), { DatabaseSync } = require("node:sqlite");
module.exports = (data, name) => {
  const file = path.join(data, "hakobune.db"); if (!fs.existsSync(file)) return null;
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const person = (name ? db.prepare("SELECT id FROM people WHERE name = ?").get(name) : db.prepare("SELECT id FROM people WHERE first = 1").get())?.id, of = q => db.prepare(q).all(person);
    if (!person || !of("SELECT 1 FROM libraries WHERE person = ?").length) return null;
    const items = new Map(of("SELECT part, id, data FROM items WHERE person = ?").map(i => [i.part + "/" + i.id, i.data]));
    return "{" + of("SELECT name, listed, value FROM parts WHERE person = ? ORDER BY place").map(p => JSON.stringify(p.name) + ":" + (p.listed ? "[" + JSON.parse(p.value).map(id => items.get(p.name + "/" + id)).join(",") + "]" : p.value)).join(",") + "}";
  } finally { db.close(); }
};
