// Live app verification for the page-reading pipeline.
const queries = [
  {
    label: "NEWS",
    messages: [{ role: "user", content: "What are the latest news headlines about Brussels today?" }],
  },
  {
    label: "DOCS",
    messages: [{ role: "user", content: "How do I make an HTTP request with Node.js http.request?" }],
  },
  {
    label: "FOLLOW-UP",
    messages: [
      { role: "user", content: "I am reading about Brussels, the capital of Belgium." },
      { role: "assistant", content: "Brussels is Belgium's capital and an important EU centre." },
      { role: "user", content: "What is the name of its famous main square there?" },
    ],
  },
];

for (const q of queries) {
  const started = Date.now();
  let out;
  try {
    const res = await fetch("http://localhost:3000/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: q.messages, webSearch: true, stream: false }),
    });
    out = await res.json();
    console.log(`\n=== ${q.label} === status=${res.status} totalMs=${Date.now() - started}`);
    console.log(`sources=${(out.sources || []).length} badges=${JSON.stringify((out.sources || []).map((s) => s.snippetOnly ? "snippet" : "full"))}`);
    console.log(`firstSources=${JSON.stringify((out.sources || []).slice(0, 3).map((s) => ({ domain: s.domain, snippetOnly: s.snippetOnly })))}`);
    console.log(`answer=${String(out.response || out.error || "").slice(0, 420).replace(/\s+/g, " ")}`);
  } catch (e) {
    console.log(`\n=== ${q.label} === ERR ${e.message} after ${Date.now() - started}ms`);
  }
}
