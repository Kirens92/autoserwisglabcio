import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const seeds = ["mechanik Ostrów Wielkopolski", "serwis Peugeot Ostrów Wielkopolski", "serwis Citroën Ostrów Wielkopolski", "elektryk samochodowy Ostrów Wielkopolski", "diagnostyka komputerowa Ostrów Wielkopolski", "programowanie ECU TCU Ostrów Wielkopolski"];
const tasks = ["Zweryfikuj dane i kategorie Profilu Firmy w Google", "Dodaj aktualne zdjęcie rzeczywistej realizacji", "Poproś klientów o uczciwe opinie bez zachęt", "Sprawdź dane w Bing Places i Apple Business Connect", "Sprawdź spójność danych w lokalnych katalogach", "Przetestuj frazy Google i odpowiedzi AI"];
const rankSources = ["Google organic", "Google Maps", "Bing"];
const aiSources = ["ChatGPT", "Gemini", "Perplexity", "Copilot", "Claude"];
function invalid(message) { const error = new Error(message); error.status = 400; throw error; }
function clean(value, max, required = true) {
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) invalid("Nieprawidłowa lub zbyt długa wartość.");
  return value.trim();
}
function date(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) invalid("Podaj poprawną datę.");
  const parsed = new Date(value + "T00:00:00Z");
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0,10) !== value) invalid("Podaj poprawną datę.");
  return value;
}
function initial() {
  return { version: 1, keywords: seeds.map((phrase,i) => ({ id: "seed-" + i, phrase })), observations: [], tasks: tasks.map((title,i) => ({ id: "task-" + i, title, due: "", done: false })) };
}
export function readMarketing(dataDir) {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(dataDir, "seo-marketing.json"), "utf8"));
    if (data.version !== 1 || !Array.isArray(data.keywords) || !Array.isArray(data.observations) || !Array.isArray(data.tasks)) throw new Error("Invalid marketing store");
    return data;
  } catch (error) {
    if (error.code === "ENOENT") return initial();
    throw error; // Never silently overwrite damaged data.
  }
}
function persist(dataDir, data) {
  fs.mkdirSync(dataDir, { recursive: true });
  const target = path.join(dataDir, "seo-marketing.json");
  const temporary = target + "." + randomUUID() + ".tmp";
  try {
    fs.writeFileSync(temporary, JSON.stringify(data, null, 2), { mode: 0o600, flag: "wx" });
    fs.renameSync(temporary, target);
  } finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
}
export function updateMarketing(dataDir, input) {
  if (!input || typeof input !== "object") invalid("Nieprawidłowe dane.");
  const data = readMarketing(dataDir);
  const id = randomUUID();
  switch (input.action) {
    case "keyword": {
      const phrase = clean(input.phrase, 200);
      if (data.keywords.length >= 200) invalid("Limit 200 fraz.");
      if (data.keywords.some(k => k.phrase.toLocaleLowerCase("pl") === phrase.toLocaleLowerCase("pl"))) invalid("Ta fraza już istnieje.");
      data.keywords.push({ id, phrase });
      break;
    }
    case "observation": {
      const keyword = data.keywords.find(k => k.id === input.keywordId);
      if (!keyword) invalid("Wybierz istniejącą frazę.");
      if (data.observations.length >= 5000) invalid("Limit 5000 obserwacji.");
      const kind = input.kind;
      if (kind !== "rank" && kind !== "ai") invalid("Nieznany typ pomiaru.");
      if (!(kind === "rank" ? rankSources : aiSources).includes(input.source)) invalid("Nieznane źródło.");
      const result = kind === "rank" ? input.result : clean(input.result, 20);
      if (kind === "rank" ? !(result === "not-found" || (Number.isInteger(result) && result >= 1 && result <= 100)) : !["mentioned", "not-mentioned", "unclear"].includes(result)) invalid("Nieprawidłowy wynik.");
      data.observations.push({ id, keywordId: keyword.id, kind, source: input.source, result, date: date(input.date), location: clean(input.location, 150), note: clean(input.note ?? "", 1000, false), createdAt: new Date().toISOString() });
      break;
    }
    case "task": {
      if (data.tasks.length >= 300) invalid("Limit 300 zadań.");
      data.tasks.push({ id, title: clean(input.title, 250), due: input.due ? date(input.due) : "", done: false });
      break;
    }
    case "task-status": {
      const task = data.tasks.find(t => t.id === input.id);
      if (!task || typeof input.done !== "boolean") invalid("Nieprawidłowe zadanie.");
      task.done = input.done;
      break;
    }
    default: invalid("Nieznana operacja.");
  }
  persist(dataDir, data);
  return data;
}
