// Shared helpers for the serverless functions (Vercel Node runtime, and the Vite dev server in development).
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
export const DATA = require("../src/odyssee/quests.json");

export function findQuest(id) {
  return DATA.quests.find((q) => q.id === id) || null;
}

export async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 64 * 1024) throw new Error("payload too large");
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

export function clean(s, max) {
  return String(s ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, max);
}
