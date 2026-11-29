import { readFile } from "node:fs/promises";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Defina DATABASE_URL antes de preparar o banco.");

const sql = postgres(url, { max: 1, prepare: false });
try {
  const schema = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
  await sql.unsafe(schema);
  console.log("Estrutura do My Life Hub pronta.");
} finally {
  await sql.end();
}
