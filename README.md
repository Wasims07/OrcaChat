<div align="center">

# OrcaChat

**A privacy-first AI chat that runs on your device and keeps your conversations local.**

Built with **Next.js 16**, **React 19**, and **TypeScript**. Chat history and model keys stay encrypted in your browser; the server only proxies model requests and never stores your conversations.

</div>

---

## ✨ Highlights

- **Privacy by default** — conversations are stored **only in your browser** (IndexedDB), encrypted at rest with **AES-256-GCM** via Web Crypto. Model API keys you add are also encrypted before they touch storage.
- **Free tier included** — try it immediately without adding any key. Two independent shared pools, **Orca O** (OpenRouter) and **Orca G** (Groq); 10 free replies per new chat. Choosing one pins every request to that provider — failover stays *inside* the pool, so an OpenRouter key is never sent to Groq or vice versa.
- **Bring any AI model** — connect your own model from any provider:
  - OpenAI-compatible APIs (OpenAI, DeepSeek, Groq, Mistral, OpenRouter, Ollama…)
  - Anthropic (Claude) Messages API
  - Google Gemini
  - Custom base URLs and models with server-side key verification against the real provider.
  - The provider is auto-detected from your API key prefix, base URL, or model name (OpenRouter, Anthropic, Gemini, Mistral, Hugging Face, DeepSeek, X.AI, Groq, Together, Fireworks, local Ollama/LM Studio…).
- **Web search** — optional real-time web search with cited sources. An 8-engine ladder (Brave API → OpenSERP → SearXNG → OrioSearch → AgentSearch → DuckDuckGo → Brave HTML → Bing RSS) raced against one shared deadline, so search works with no keys at all and a rate-limited engine is skipped rather than retried. Sources are deduplicated (one result per website), Wikipedia is pinned last, and every source carries a snippet. News runs its own 4-rung chain (Brave News → Google News RSS → 10 publisher feeds → GDELT), entirely keyless below rung 1.
- **File & image understanding**
  - PDF parsing, Word (.docx) via Mammoth, Excel (.xlsx) via SheetJS
  - Client-side OCR of images (Tesseract.js, loaded lazily) — image text works with any model, vision-capable or not.
- **Image generation** — switch the composer into Image mode and describe a picture; the result lands in the conversation as a normal reply, with a download link. Pick the aspect ratio (square through ultra-wide) and JPEG or PNG per generation. Backed by **FLUX.2 [klein] 4B**, which is open-weight under Apache 2.0, so the output carries no licensing encumbrance. Anonymous visitors get 2 images a day, resetting at their own midnight; the model id is overridable with `IMAGE_MODEL`.
- **Privacy-friendly retention** — automatic deletion of old chats keeps your browser storage tidy, while **pinned** conversations stay until you remove them.
- **Export to PDF, Word, or Excel** — the Export menu in the chat header turns any conversation into a **PDF** (print dialog → *Save as PDF*, real selectable text and clickable links), a **.docx** (headings, lists, task lists, tables, syntax-styled code blocks, embedded generated images, hyperlinked sources), or an **.xlsx** (one row per message with a sources column). Everything is produced **in the browser from local data** — nothing is uploaded — and the two heavy writers load only when you actually export.
- **Document generation** — ask for "a resume for a data analyst" or "an invitation for a wedding" and you get a finished document, not chat prose. 17 templates (resume, cover letter, invitation, contract, invoice, proposal, meeting minutes, press release…) each with a section outline injected into the prompt, plus a rule against inventing facts — unknown names and dates come back as `[Your Name]` placeholders rather than guesses. Open the result in an **editable preview** and download it as PDF or DOCX; edits you make in the preview are carried into the file.
- **Installable web app** — web-app manifest (add-to-home-screen), dark/light themes, responsive on mobile and desktop.

## 🏗️ System Architecture

```mermaid
flowchart TD
    subgraph client["🖥️ Browser (Client)"]
        UI["React 19 UI<br/>components/"]
        IMG["OCR<br/>Tesseract.js"]
        WEB["Web Search UI<br/>cited sources"]
        WEBX["Web Crypto<br/>AES-256-GCM"]
        DB[("IndexedDB<br/>encrypted chats")]
        LS[("localStorage<br/>encrypted model keys")]
    end

    subgraph server["🛡️ Next.js Server"]
        CHAT["POST /api/chat<br/>streaming + routing"]
        VERIFY["POST /api/verify<br/>key validation"]
        PDF["POST /api/parse-pdf"]
        PREV["GET /api/preview-file"]
        HEALTH["GET /api/healthz"]
        LIMIT["Redis rate limiter<br/>(in-memory fallback)"]
        CACHE["Redis cache<br/>(in-memory fallback)"]
        AUDIT["AES-256-GCM<br/>audit log"]
        LANG["franc<br/>language detection"]
    end

    subgraph external["🌐 External Services"]
        PROVIDERS["OpenRouter • Anthropic • Gemini<br/>OpenAI-compatible • Ollama"]
        SEARCH["Search ladder: Brave → OpenSERP →<br/>SearXNG → DDG → keyless fallbacks"]
        NEWS["News chain: Brave News →<br/>Google RSS → 10 publishers → GDELT"]
        DOCS["Document generation<br/>17 templates → PDF / DOCX"]
        CDN["Pinned CDN<br/>Tesseract workers"]
    end

    UI -->|encrypted at rest| WEBX
    WEBX --> DB
    WEBX --> LS
    UI --> CHAT
    UI --> PDF
    UI --> PREV
    IMG --> CDN
    UI --> WEB
    WEB --> SEARCH
    WEB --> NEWS
    UI --> DOCS

    CHAT --> LIMIT
    CHAT --> CACHE
    CHAT --> LANG
    CHAT --> PROVIDERS
    CHAT --> AUDIT
    VERIFY --> LIMIT
    VERIFY --> PROVIDERS
    PDF --> LIMIT

    style client fill:#0ea5e9,color:#fff
    style server fill:#8b5cf6,color:#fff
    style external fill:#0d9488,color:#fff
```

### Key data flows

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant S as Next.js Server
    participant R as Redis (optional)
    participant P as AI Provider

    U->>U: Type message & send
    U->>S: POST /api/chat (streaming)
    S->>R: Check rate limit + cache
    alt Cache hit
        R-->>S: Cached reply
    else Cache miss
        S->>P: Forward request (auto-detected provider)
        P-->>S: Stream tokens
        S->>R: Cache + update rate-limit window
        S->>U: Stream response
    end
    U->>U: Encrypt session (AES-256-GCM) → IndexedDB
```

### Layer responsibilities

| Layer | Responsibility |
| --- | --- |
| **Presentation** | React chat shell, markdown rendering, sidebar, settings, previews (`components/`) |
| **Client logic** | Chat crypto, storage, auto-delete & pinning, free-tier budgets, OCR, web search (`lib/`) |
| **API layer** | Streaming chat, provider verification, PDF parsing, file previews, health checks (`app/api/`) |
| **Infrastructure** | Redis-accelerated rate limiting & caching (graceful in-memory fallback), optional audit log |
| **External** | AI providers (auto-detected), web search, pinned OCR CDN, browser-only persistence |

> **Privacy boundary** — all conversation data and user-provided API keys live **only in the browser**, encrypted with AES-256-GCM. The server proxies model requests and never persists message content.

## 📦 Installation

### Option A — Use it right now (no install)

- Just open the hosted instance — no account, no API key needed to start. Everything runs in your browser.
- Link: [http://orcachatone.vercel.app](http://orcachatone.vercel.app)


### Option B — Run locally (npm)

```bash
npm install
cp .env.example .env.local   # optional — see Configuration below
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000). Without any keys, the built-in free tier still works.

### Option C — Self-host with Docker

```bash
docker build -t orcachat .
docker run -d -p 3000:3000 \
  -e REDIS_URL=redis://your-redis:6379 \
  -e OPENROUTER_API_KEY_1=sk-or-v1-... \
  -e GROQ_API_KEY_1=gsk_... \
  --name orcachat \
  orcachat
```

Set `GROQ_API_KEY_1…5` to enable the **Orca G** pool; leave it unset and the picker simply offers **Orca O** only.

Or deploy the standalone build to any Node.js 20+ host by copying the `.next/standalone`, `.next/static`, and `public` directories and running `node server.js`.

### Option D — Deploy to Vercel

```bash
npm i -g vercel
vercel login
vercel --prod
```

Alternative: connect the GitHub repository in the Vercel dashboard (**Settings → Git**), then every push to `main` builds and deploys automatically. Set your [environment variables](#configuration) in the Vercel dashboard — never commit real keys.

## 🧱 Tech Stack

| Layer | Tech |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org) (App Router, Turbopack) |
| UI | React 19, [Tailwind CSS 4](https://tailwindcss.com), lucide-react |
| Rendering | react-markdown, remark-gfm, react-syntax-highlighter |
| Storage | IndexedDB (chats), localStorage (settings/models) — encrypted |
| Server | Node.js route handlers, ioredis (optional cache/rate limiting) |
| Files | pdf-parse, pdfjs-dist, mammoth, xlsx, tesseract.js |
| Language detection | franc (offline, server-only) |
| Quality | TypeScript, ESLint |

## 🚀 Getting Started

### Prerequisites

- Node.js **20+** (24.x recommended)
- npm
- (Optional) A Redis instance for cache + distributed rate limiting — falls back to in-memory automatically when unset

### Install & run

```bash
npm install
cp .env.example .env.local   # fill in your keys
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Configuration

Copy `.env.example` to `.env.local` and fill in the values:

| Variable | Required | Description |
| --- | --- | --- |
| `OPENROUTER_API_KEY_1…5` | Yes* | Keys for the **Orca O** shared pool, tried in order. *Skip all five to disable that pool. |
| `GROQ_API_KEY_1…5` | No | Keys for the **Orca G** shared pool. Groq is not free-tier but its allowance is generous and its uptime is independent of OpenRouter's. |
| `NEXT_PUBLIC_APP_URL` | Yes | Public URL of the deployed app. |
| `REDIS_URL` | No | Redis connection string for cache & rate limiting (in-memory fallback otherwise). |
| `RATE_LIMIT_MAX_REQUESTS` | No | Per-user request cap for the rate limiter window. |
| `RATE_LIMIT_WINDOW` | No | Sliding-window length in milliseconds. |
| `ENABLE_WEB_SEARCH` | No | Toggle the web search feature. |
| `BRAVE_API_KEY` | No | Brave Search API key (2,000 free queries/mo). Upgrades **both** web search and news; everything below rung 1 is keyless. |
| `SEARXNG_BASE_URL` | No | Self-hosted SearXNG (MIT). Structured JSON — nothing here depends on a third party's HTML. |
| `OPENSERP_BASE_URL` | No | Self-hosted OpenSERP (MIT). The only path to verbatim Google/Yandex/Baidu results. |
| `ORIO_BASE_URL` | No | Self-hosted OrioSearch (MIT). SearXNG + reranking + Redis cache. |
| `AGENTSEARCH_BASE_URL` | No | Self-hosted AgentSearch (MIT). SearXNG + prompt-injection scrubbing. |
| `ENABLE_FILE_UPLOAD` | No | Toggle file upload (PDF/DOCX/XLSX/images). |
| `IMAGE_MODEL` | No | Image model for the public generator. Defaults to `black-forest-labs/flux.2-klein-4b`; any OpenRouter image model accepting `output_format` and `aspect_ratio` works. |
| `AUDIT_LOG_KEY` | No | Encrypts the optional audit log (AES-256-GCM, metadata only). Unset = logging disabled. |
| `AUDIT_LOG_DIR` | No | Directory for the audit log. |

> The four self-hosted engines are all optional and all need a **long-running host** — they will not survive serverless cold starts or a short function timeout (Vercel, Lambda). On such a platform they are silently skipped and the keyless rungs take over. SearXNG, OrioSearch and AgentSearch are all SearXNG-based, so running more than one is redundant.

> All key variables carried by the user in the browser are **never** sent to or stored on the server — custom model keys are verified server-side via the provider and kept in the browser only.

### Web search behavior

- Search races 8 engines against one deadline rather than trying them in sequence, so failover costs no extra latency. An engine answering 429/402/403 is parked and skipped for a minute instead of re-paying the round-trip each query.
- The keyless fallbacks auto-detect market/language so accented queries (Vietnamese, Spanish, French…) aren't degraded to en-US.
- **Bing is gone.** Microsoft retired the Bing Search APIs on 11 Aug 2025 — no key can be obtained. The keyless `www.bing.com/search` RSS feed is a separate, still-working endpoint and remains the last-resort rung.
- Sources are deduplicated (max one per website, Wikipedia capped), Wikipedia is always listed last, and each source shows a snippet in the UI.
- When you press **Continue** to extend an answer, no new web search is triggered — the model just keeps writing.
- Long generations stream reliably: instead of a fixed time cutoff, the server aborts only when a stream goes **inactive** (no bytes arrive), so slow-but-active replies finish naturally.

### News behavior

News runs a separate 4-rung chain, tried in order, first non-empty answer wins: **Brave News** (keyed) → **Google News RSS** → **10 publisher feeds** → **GDELT**. Everything below rung 1 is keyless and unlimited, which is what keeps news viable at scale.

- The publisher tier is BBC, NPR, The Guardian, DW, Al Jazeera, CNA, SCMP, France 24, Yahoo News, Techmeme and Lobsters — widened from three so a question about Asia, the Gulf or continental Europe no longer falls through to GDELT (the slowest and most 429-prone rung).
- The date window is decided **once** and passed to every rung, so providers cannot disagree about what day was asked for. A bare "news" question means **today**, not the last 24 hours.
- Dated headlines get a `Published:` line and the model is told to anchor claims to it, so it can say "reported on the 3rd" instead of implying a two-week-old story just happened.
- Feeds are gated by topic before they are even fetched, so a tech feed cannot crowd out the news actually about the question.

> Repeated non-search questions may be answered from cache. The cache key includes the current date and the requester's timezone so answers never go stale for day- or time-sensitive queries.

### Document generation behavior

- Detection runs on the message you are about to send. "write me a resume" routes into Document mode automatically; ordinary questions ("what is a pdf", "how do I write a resume") are deliberately left alone.
- A bare noun phrase counts too — "invitation for my daughter's wedding" and "agenda for tomorrow" produce documents even with no generation verb.
- Each of the 17 templates carries a section outline that goes into the system prompt. This is what separates a usable document from the generic blob most models return to a bare request.
- The rule **never invent facts** is enforced in the prompt: an unknown name, date or employer comes back as a bracketed placeholder.
- The preview is **editable**. Edits are converted back to markdown and the file is rebuilt from that, so the download always matches what you see. PDF and DOCX round-trip to identical markdown.
- DOCX and PDF are both produced client-side from local data.

### Image generation behavior

- The composer sends the prompt, aspect ratio and encoding to `/api/image`, which forwards them to the image provider. Ratios and formats are defined once in `lib/imageOptions.ts` and shared by the picker and the route, so the UI can never offer a combination the model rejects.
- Each visitor gets 2 images per local calendar day plus a coarse per-IP ceiling, both tracked in Redis (in-memory fallback without it). Budgets are claimed before the provider is called and refunded on every failure path, so an outage never costs a visitor an image.
- Generated images are returned as inline data URLs rather than provider CDN links, which are signed and expire — a picture that 404s out of the chat history a day later is worse than a larger message.
- Regenerating an image reuses that image's own aspect ratio and encoding rather than whatever the picker currently shows.

### Scripts

```bash
npm run dev      # development server
npm run build    # production build
npm run start    # serve the production build
npm run lint     # ESLint
npm run typecheck # TypeScript, no emit
```

## 🔌 API Endpoints

| Endpoint | Description |
| --- | --- |
| `POST /api/chat` | Streams LLM responses; multi-provider routing, caching, input validation, rate limiting. |
| `POST /api/verify` | Validates a user API key by probing the real provider (nothing key-shaped is logged). |
| `POST /api/parse-pdf` | Extracts text from uploaded PDFs (throttled). |
| `GET /api/preview-file` | Sanitized in-app preview of uploaded files. |
| `GET /api/healthz` | Health check for uptime monitors. |
| `GET /api/news` | News headlines for the news panel (throttled). |
| `GET /api/sports` | Live scorecard feed. |
| `GET /api/image` | Image generation (per-visitor daily budget, refunded on failure). |

## 🛡️ Security & Privacy Model

- **Encrypted at rest** — chat sessions and model keys are AES-256-GCM encrypted before being written to browser storage.
- **Server keeps nothing** — no message content or user data is persisted server-side.
- **Hardened responses** — Content-Security-Policy, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and a restrictive `Permissions-Policy`.
- **Input guards** — request size limits, message/token caps, and sanitized error messages.
- **Rate limiting** — Redis sliding-window limiter (in-memory fallback) on chat, verification, and PDF endpoints.
- **Optional audit log** — metadata-only, AES-256-GCM encrypted at rest, fail-closed when disabled.
- **CSP-compatible OCR** — Tesseract workers and language data load from a pinned CDN.

## 📁 Project Structure

```
app/
├── api/              # Route handlers (chat, verify, parse-pdf, preview-file, healthz, news, sports)
├── layout.tsx        # Root layout, fonts, PWA metadata
└── page.tsx          # Main chat shell
components/
├── Chat/             # Input, chat window, markdown renderer, model selector, document previews
├── Sidebar/          # History, model manager, guide, user menu
├── Settings/         # Settings + privacy notice modal
└── UI/               # Shared UI primitives
lib/
├── documents/        # Template catalog, intent detection, artifact + download
├── export/           # PDF, DOCX and XLSX writers + HTML→markdown round-trip
├── news*.ts          # News provider chain, date-window logic, intent detection
├── webSearch.ts      # Search engine ladder, ranking, deep-research pipeline
└── baseModels.ts     # Shared Orca O / Orca G pools (imported by route AND picker)
```

## 📄 License

Released under the [MIT License](./LICENSE). OrcaChat is free to use, modify, and distribute — commercial use included.

---

**OrcaChat does not use your data.** No tracking, no analytics, no accounts, no backend storage. Your conversations stay yours.
