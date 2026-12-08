/** Local verification for lib/pageReader: SSRF, robots, partial results, late-text policy. */
import { readPage, readPages, type PageTransport } from "../lib/pageReader";

const SAMPLE_HTML = `<!doctype html><html><head><title>Brussels guide</title></head><body>
<nav>Home | About | Contact</nav><div class="cookie-banner">Accept cookies and tracking</div>
<main><article>
<p>Brussels is the capital city of Belgium and the administrative centre of the European Union. It sits in the centre of the country.</p>
<p>The city is known for its medieval Grand Place, its art museums and its waffles. Brussels also hosts NATO headquarters.</p>
<p>Public transport in Brussels includes trams, metro lines and buses run by STIB. The airport is at Zaventem.</p>
</article></main><footer>All rights reserved. Subscribe to our newsletter.</footer></body></html>`;

const body = (s: string) => Buffer.from(s, "utf8");

async function ssfrChecks() {
  console.log("=== SSRF checks (readPage, default transport) ===");
  const urls = [
    "http://localhost:3000",
    "http://127.0.0.1",
    "http://169.254.169.254",
    "http://192.168.1.1",
    "file:///etc/passwd",
  ];
  for (const url of urls) {
    const r = await readPage(url);
    console.log(`${url} -> readInFull=${r.readInFull} reason="${r.reason}"`);
  }

  const redirectTransport: PageTransport = async (url) => {
    if (url.pathname === "/robots.txt") return { status: 404 };
    if (url.pathname === "/redirect") {
      return { status: 302, location: "http://127.0.0.1:9999/secret" };
    }
    return { status: 200, contentType: "text/html", body: body(SAMPLE_HTML) };
  };
  const redirected = await readPage("http://93.184.216.34/redirect", { transport: redirectTransport });
  console.log(`public URL -> private redirect -> readInFull=${redirected.readInFull} reason="${redirected.reason}"`);
}

async function budgetCheck() {
  console.log("=== Shared time budget (deadline 600ms, one 5s page) ===");
  const transport: PageTransport = async (url) => {
    if (url.pathname === "/robots.txt") return { status: 404 };
    if (url.pathname === "/slow") {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      return { status: 200, contentType: "text/html", body: body(SAMPLE_HTML) };
    }
    return { status: 200, contentType: "text/html", body: body(SAMPLE_HTML) };
  };
  const started = Date.now();
  const result = await readPages(
    ["http://93.184.216.34/fast", "http://93.184.216.35/slow"],
    { query: "Brussels capital EU", totalTimeoutMs: 600, transport }
  );
  console.log(`returned after ${Date.now() - started}ms; keys=${Object.keys(result).join(", ")}`);
  for (const [url, r] of Object.entries(result)) {
    console.log(`${url} -> readInFull=${r.readInFull} chars=${r.chars} ms=${r.ms}`);
    if (r.readInFull) console.log(`  sample: ${r.text.slice(0, 300).replace(/\n/g, " ")}`);
  }
  await new Promise((resolve) => setTimeout(resolve, 5200));
  console.log(`after the slow page finished, result keys still=${Object.keys(result).join(", ")} (late text ignored)`);
}

async function realPage() {
  console.log("=== Real page extraction ===");
  for (const [url, query] of [
    ["https://en.wikipedia.org/wiki/Grand_Place", "Grand Place Brussels"],
    ["https://nodejs.org/api/http.html", "Node.js http request API"],
  ] as const) {
    const r = await readPage(url, { query });
    console.log(`${url} -> readInFull=${r.readInFull} chars=${r.chars} ms=${r.ms} reason="${r.reason || ""}"`);
    if (r.readInFull) console.log(`  sample: ${r.text.slice(0, 300).replace(/\n/g, " ")}`);
  }
}

(async () => {
  await ssfrChecks();
  await budgetCheck();
  await realPage();
})();
