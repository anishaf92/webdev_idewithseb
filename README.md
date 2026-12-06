# Web Dev Sandbox — SEB-Ready HTML/CSS/JS Assessment Environment

A lightweight, login-free, database-free **sandboxed web development IDE** built for **55+ concurrent students** inside **Safe Exam Browser (SEB)**.

## Features
- **Multi-File & Nested Folder Workspace**: Starts with a minimal HTML/CSS/JS boilerplate (`index.html`, `css/style.css`, `js/app.js`). Students can create, rename, and delete nested files and folders with automatic `localStorage` persistence.
- **Per-Student Isolation**: Each student automatically gets a unique `workspaceId` stored in their browser's `localStorage` and served separately on `/preview/:workspaceId/*` inside `<iframe sandbox="allow-scripts allow-forms allow-modals">` (without `allow-same-origin`).
- **Embedded Console & Fetch/Network Inspector**: Captures `console.log`, `info`, `warn`, `error`, `table`, `clear`, uncaught runtime errors, async `unhandledrejection` errors, and `fetch()` / `XMLHttpRequest` status + timing, plus an interactive JS REPL—no browser DevTools required.
- **Asynchronous & External API Support**: Full support for `async`/`await`, `Promise`, ES Modules (`type="module"`), relative file fetches, and external `fetch()` calls, plus an optional SSRF-protected `/api/proxy?url=...` endpoint for APIs without CORS headers.
- **Built-in Safe Exam Browser (`.seb`) Config Generator**: Generate a ready-to-deploy `webdev-sandbox.seb` XML configuration file with kiosk lockdown, URL filtering, and quit controls.

---

## Quick Start

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Development Mode
Run the backend and frontend dev servers in separate terminals:
```bash
npm run dev:server
npm run dev:client
```
Open `http://localhost:5173`.

### 3. Production Mode (Local / LAN)
```bash
npm run build
npm start
```
The server listens on `http://0.0.0.0:3000` by default (override with `PORT` and `HOST` environment variables).

---

## Deploying on Render (`render.com`)

1. Push this repository to GitHub or GitLab.
2. Create a new **Web Service** on Render:
   - **Runtime:** `Node`
   - **Build Command:**
     ```bash
     npm run install:all && npm run build
     ```
   - **Start Command:**
     ```bash
     npm start
     ```
   - **Instances:** Keep **1 instance** (Starter \$7/mo or higher recommended for live exams so Render does not spin down mid-session).
3. *(Optional)* Set `ALLOWED_API_DOMAINS` (e.g., `jsonplaceholder.typicode.com,pokeapi.co`) to restrict `/api/proxy`.

> **Note on Load Balancing:** Student workspaces are stored in memory inside `WorkspaceStore` (up to 500 workspaces, 2 MB each, 4-hour TTL). A single Node.js instance handles 55+ concurrent students easily. If you ever scale beyond 1 instance behind a load balancer, enable sticky sessions (session affinity) so a student's sync and preview requests hit the same instance.

---

## Safe Exam Browser (SEB) Setup for 55 Students

1. Open your deployed URL in a normal browser (without `?kiosk=1`) and click **SEB Config** in the top-right (or visit `#seb`).
2. Set **Server Start URL** to `https://<your-domain>/?kiosk=1` (`?kiosk=1` hides the SEB Config button from students).
3. List any external API domains students are allowed to fetch from (one per line).
4. Keep **Allow quitting SEB** checked and optionally set a **Quit Password**.
   - **How to exit SEB:** Press **`Ctrl + Q`** or click the **Quit** icon in the bottom-right SEB taskbar (and enter the Quit Password if set).
5. Click **Download `webdev-sandbox.seb`** and distribute the file to your 55 student machines.

> **Tip on External APIs without CORS:** If an allowed public API does not return `Access-Control-Allow-Origin` headers, students can fetch it via `/api/proxy?url=https://example.com/api/data`.

---

## Verification & Load Testing

Run unit & integration tests:
```bash
npm test
```

Run the 55-concurrent-student load test:
```bash
npm run loadtest
```
