import assert from "node:assert/strict";
import { test } from "node:test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, mkdir, writeFile, copyFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";

async function freePort() {
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  return port;
}

async function fixture(t, { noindex = false, robots = "index, follow" } = {}) {
  const root = await mkdtemp(join(tmpdir(), "glabcio-seo-"));
  const dist = join(root, "dist");
  const data = join(root, "data");
  await mkdir(dist);
  await mkdir(data);
  await copyFile(new URL(process.env.SEO_TEST_BUILT === "1" ? "../dist/index.html" : "../index.html", import.meta.url), join(dist, "index.html"));
  await copyFile(new URL("../public/robots.txt", import.meta.url), join(dist, "robots.txt"));
  await writeFile(join(dist, "sample.css"), "body{}");
  await writeFile(join(data, "site-content.json"), JSON.stringify({ seo: {
    title: 'Gl@bcio & <Test> "$&"', description: 'Opis "test" & <tag> $&', robots
  }}));
  await writeFile(join(data, "realizations.json"), JSON.stringify([{slug: "naprawa-żółć", title: "Test", excerpt: "Opis", createdAt: "2025-01-01", updatedAt: "2026-12-01"}]));
  const port = await freePort();
  const base = "http://127.0.0.1:" + port;
  const child = spawn(process.execPath, ["server/serve.mjs"], {
    env: { ...process.env, PORT: String(port), DIST_DIR: dist, DATA_DIR: data, SEO_NOINDEX: noindex ? "1" : "0", ADMIN_LOGIN: "seo-test", ADMIN_PASSWORD: "fixture-password", SESSION_SECRET: "fixture-secret-only-for-tests" },
    stdio: "ignore",
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
    await rm(root, { recursive: true, force: true });
  });
  for (let i = 0; i < 80; i++) {
    try { await fetch(base + "/"); return (path, options = {}) => fetch(base + path, { redirect: "manual", ...options }); } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error("Server did not start");
}

test("SEO foundation: public routes, CMS metadata, redirects and sitemap", async t => {
  const get = await fixture(t);
  const home = await get("/");
  assert.equal(home.status, 200);
  assert.equal(home.headers.get("x-robots-tag"), null);
  const html = await home.text();
  assert.ok(html.includes('<title>Gl@bcio &amp; &lt;Test&gt; &quot;$&amp;&quot;</title>'));
  assert.ok(html.includes('name="robots" content="index, follow"'));
  assert.ok(html.includes('name="twitter:title" content="Gl@bcio &amp;'));
  for (const path of ["/uslugi", "/ecu-tcu", "/partnerzy", "/realizacje", "/regulamin", "/polityka-prywatnosci", "/polityka-cookies", "/realizacje/naprawa-%C5%BC%C3%B3%C5%82%C4%87"]) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.ok((await response.text()).includes('rel="canonical" href="https://autoserwisglabcio.pl' + path + '"'), path);
  }
  for (const path of ["/brak-strony", "/realizacje/brak", "/missing.css"]) {
    const response = await get(path);
    assert.equal(response.status, 404, path);
    assert.match(response.headers.get("x-robots-tag"), /noindex/);
  }
  assert.equal((await get("/sample.css")).status, 200);
  const robots = await get("/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(robots.headers.get("content-type"), /text\/plain/);
  assert.ok((await robots.text()).includes("Sitemap:"));
  const alias = await get("/nowa-strona?utm_source=test");
  assert.equal(alias.status, 301);
  assert.equal(alias.headers.get("location"), "/?utm_source=test");
  const admin = await get("/admin/seo");
  assert.equal(admin.status, 200);
  assert.match(admin.headers.get("x-robots-tag"), /noindex/);
  const sitemap = await (await get("/sitemap.xml")).text();
  assert.ok(sitemap.includes("/partnerzy</loc>"));
  assert.ok(sitemap.includes("<lastmod>2026-12-01</lastmod>"));
  assert.ok(!sitemap.includes("/admin"));
  assert.equal((await get("/api/services")).status, 200);
});

test("Existing CMS noindex is preserved, not silently migrated", async t => {
  const get = await fixture(t, { robots: "noindex, follow" });
  assert.match((await get("/")).headers.get("x-robots-tag"), /noindex/);
  const sitemap = await (await get("/sitemap.xml")).text();
  assert.ok(!sitemap.includes("<loc>https://autoserwisglabcio.pl/</loc>"));
});

test("Staging SEO_NOINDEX protects pages and AI knowledge endpoint", async t => {
  const get = await fixture(t, { noindex: true });
  for (const path of ["/", "/partnerzy", "/llms.txt", "/sitemap.xml"]) {
    const response = await get(path);
    assert.match(response.headers.get("x-robots-tag"), /noindex/, path);
  }
});

test("SEO Center audit is private, read-only and uses actual CMS configuration", async t => {
  const get = await fixture(t);
  const anonymous = await get("/api/admin/seo/audit");
  assert.equal(anonymous.status, 401);
  assert.match(anonymous.headers.get("cache-control"), /no-store/);
  const login = await get("/api/admin/login", {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({login: "seo-test", password: "fixture-password"})});
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const headers = {cookie};
  const response = await get("/api/admin/seo/audit", {headers});
  assert.equal(response.status, 200);
  assert.match(response.headers.get("x-robots-tag"), /noindex/);
  assert.match(response.headers.get("cache-control"), /no-store/);
  const audit = await response.json();
  assert.equal(audit.pages.length, 9);
  assert.equal(audit.sitemapCount, 9);
  assert.equal(audit.realizationCount, 1);
  assert.equal(audit.pages[0].robots, "index, follow");
  assert.ok(audit.pages[0].title.includes("Gl@bcio & <Test>"));
  assert.ok(audit.pages.some(p => p.path === "/partnerzy" && p.inSitemap));
  assert.ok(audit.checks.some(c => c.status === "manual"));
  assert.ok(!JSON.stringify(audit).includes("fixture-secret"));
  assert.equal((await get("/api/admin/seo/audit", {method:"POST", headers})).status, 405);
  const page = await get("/admin/seo-center");
  assert.equal(page.status, 200);
  assert.match(page.headers.get("x-robots-tag"), /noindex/);
});
