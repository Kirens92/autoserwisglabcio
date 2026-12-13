import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const templates = [
  ["serwis-peugeot","Serwis Peugeot"],
  ["serwis-citroen","Serwis Citroën"],
  ["serwis-stellantis","Serwis Stellantis"],
  ["naprawa-12-puretech","Naprawa silników 1.2 PureTech"],
  ["naprawa-15-bluehdi","Naprawa silników 1.5 BlueHDi"],
  ["elektryka-samochodowa","Elektryka samochodowa"],
  ["diagnostyka-komputerowa","Diagnostyka komputerowa"]
];
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const validSlug = value => typeof value === "string" && value.length <= 100 && slugPattern.test(value);
function invalid(message, status = 400) { const error = new Error(message); error.status = status; throw error; }
function clean(value, max, required = false) {
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) invalid("Uzupełnij wymagane pola i sprawdź ich długość.");
  return value.trim();
}
function initial() {
  return templates.map(([slug,title]) => ({
    slug, title: title + " – Ostrów Wielkopolski", metaTitle: title + " Ostrów Wielkopolski | Gl@bcio",
    description: "", intro: "", body: "", image: "", imageAlt: "", faq: [], related: [], published: false, updatedAt: null
  }));
}
function validate(input) {
  if (!input || !validSlug(input.slug) || typeof input.published !== "boolean") invalid("Nieprawidłowy adres lub status.");
  const item = { slug: input.slug, title: clean(input.title, 150, true), metaTitle: clean(input.metaTitle, 150, true),
    description: clean(input.description, 320), intro: clean(input.intro, 600), body: clean(input.body, 12000),
    image: clean(input.image, 300), imageAlt: clean(input.imageAlt, 200), published: input.published };
  if (item.image && !/^\/uploads\/[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp|avif)$/i.test(item.image)) invalid("Podaj lokalny adres zdjęcia /uploads/... (PNG, JPG, WebP lub AVIF).");
  if (item.image && !item.imageAlt) invalid("Dodaj opis alternatywny zdjęcia.");
  if (!Array.isArray(input.faq) || input.faq.length > 12 || !Array.isArray(input.related) || input.related.length > 12) invalid("Maksymalnie 12 pytań i 12 realizacji.");
  item.faq = input.faq.map(row => ({question: clean(row?.question,250,true), answer: clean(row?.answer,1500,true)}));
  item.related = [...new Set(input.related.map(slug => {
    const value = clean(slug, 160, true);
    if (!/^[\p{L}\p{N}_-]+$/u.test(value)) invalid("Nieprawidłowy adres realizacji.");
    return value;
  }))];
  if (item.published && (item.description.length < 50 || item.intro.length < 40 || item.body.length < 150)) invalid("Przed publikacją uzupełnij opis SEO (min. 50 znaków), wstęp (40) i treść (150).");
  return item;
}
export function readLandingPages(dir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(dir,"seo-landing-pages.json"),"utf8"));
    if (!Array.isArray(parsed) || parsed.length > 100) throw Error("Invalid landing store");
    return parsed.map(row => ({...validate(row), updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : null}));
  } catch (error) {
    if (error.code === "ENOENT") return initial();
    throw error;
  }
}
export function publishedLandingPages(dir) {
  try { return readLandingPages(dir).filter(p => p.published); }
  catch { return []; } // A damaged optional store cannot take down existing pages.
}
export function saveLandingPage(dir,input,existingRealizations) {
  const page = validate(input);
  const pages = readLandingPages(dir);
  const index = pages.findIndex(p => p.slug === page.slug);
  if (index >= 0 && pages[index].updatedAt !== (input.updatedAt ?? null)) invalid("Strona została zmieniona. Odśwież edytor.",409);
  if (index < 0 && pages.length >= 100) invalid("Limit 100 podstron.");
  if (page.published && page.related.some(slug => !existingRealizations.includes(slug))) invalid("Wybierz istniejące realizacje.");
  if (page.published && page.image && !fs.existsSync(path.join(dir,page.image.slice(1)))) invalid("Nie znaleziono zdjęcia w zasobach CMS.");
  const saved = {...page, updatedAt: new Date().toISOString()};
  if (index >= 0) pages[index] = saved; else pages.push(saved);
  fs.mkdirSync(dir,{recursive:true});
  const target = path.join(dir,"seo-landing-pages.json");
  const temporary = target + "." + randomUUID() + ".tmp";
  try { fs.writeFileSync(temporary,JSON.stringify(pages,null,2),{flag:"wx",mode:0o600}); fs.renameSync(temporary,target); }
  finally { if(fs.existsSync(temporary)) fs.unlinkSync(temporary); }
  return pages;
}
