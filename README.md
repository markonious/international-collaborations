# University of Münster — International Research Collaborations Portal

A web portal that visualises how researchers (Principal Investigators, "PIs") at the University of Münster collaborate with institutions around the world.

Publication data is pulled from [OpenAlex](https://openalex.org) by a Python crawler. A Next.js app then shows it as an interactive 3D arc map, per-researcher profiles, a searchable publication list and an Excel export.

---

## Table of contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [Getting started (local development)](#getting-started-local-development)
- [Adding researchers](#adding-researchers)
- [Pages](#pages)
- [API routes](#api-routes)
- [Data format](#data-format)
- [Database (PostgreSQL + Drizzle)](#database-postgresql--drizzle)
- [Docker](#docker)
- [Deploying to a VM](#deploying-to-a-vm)
- [Scripts reference](#scripts-reference)
- [Known limitations](#known-limitations)

---

## Features

- **Global collaboration map**: a deck.gl arc map on a MapLibre dark basemap. Arcs run from Münster/Germany to every partner. There are three zoom levels:
  - 🌍 **Continent**: total co-publications per continent
  - 🗺 **Country**: co-publications per partner country
  - 🏛 **Institution**: co-publications per partner institution, placed at its real coordinates
  
  Hovering shows details. Clicking a continent or country drills down, and clicking an institution opens its publications. A dropdown lets you jump straight to one entity.
- **University-wide statistics**: total publications, researchers, collaborating countries, continents reached and citations.
- **Field filter**: limits the map and stats to one OpenAlex research field, such as Chemistry.
- **Researcher profiles**: each PI's own map, country breakdown, publications-per-year chart and publication list.
- **Publication browser**: full-text search over titles, authors and journals, with filters for researcher, year, country, institution and field, plus pagination.
- **Excel export**: downloads the current filtered publication list as an `.xlsx` file. Columns are investigator, research area, year, cooperating institutions, one column per country, and regions.
- **Add researchers from the UI**: enter a name and OpenAlex author ID. The crawler runs on the server and streams its progress live to the browser.
- **Remove researchers**: deletes a PI's data file from the home page.

## Tech stack

| Layer | Technology |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) (App Router, server components) with React 19 |
| Language | TypeScript |
| Map | [deck.gl 9](https://deck.gl) (`ArcLayer`, `ScatterplotLayer`, `TextLayer`), [MapLibre GL](https://maplibre.org) through `react-map-gl`, CARTO "dark-matter" basemap |
| Excel export | [ExcelJS](https://github.com/exceljs/exceljs) |
| Crawler | Python 3 with `requests` and `pandas`, using the [OpenAlex API](https://docs.openalex.org) |
| Database (in preparation) | PostgreSQL with [Drizzle ORM](https://orm.drizzle.team) / drizzle-kit |
| Deployment | Docker (multi-stage image: Node 22 + Python), Docker Compose |

## How it works

```
┌────────────────────┐     ┌──────────────────────────┐     ┌──────────────────────────┐
│  /crawl page (UI)  │ ──▶ │  POST /api/crawl         │ ──▶ │ scripts/openalex_crawler │
│  name + OpenAlex ID│     │  spawns Python, streams  │     │  .py  → OpenAlex API     │
└────────────────────┘     │  stdout back to browser  │     └────────────┬─────────────┘
                           └──────────────────────────┘                  │ writes
                                                                         ▼
                                         data/<first>_<last>_publications.json
                                         data/institutions_cache.json  (lat/lon per institution)
                                                                         │ read at request time
                                                                         ▼
                           ┌─────────────────────────────────────────────────────────┐
                           │ src/lib/data.ts — aggregates publications, computes      │
                           │ country / continent / institution arcs and statistics    │
                           └───────────────────────────┬─────────────────────────────┘
                                                       ▼
                        Pages (/ , /researchers/[name], /publications) + /api/export
```

1. **Crawling**: `scripts/openalex_crawler.py` downloads every work for an OpenAlex author ID, using cursor pagination with 200 works per page. It extracts one row per publication: title, year, DOI, authors, institutions, countries, citations, FWCI, topic, field, SDGs, open-access status, funders and more. It saves the rows to `data/<name>_publications.json`.
2. **Geocoding institutions**: for every co-author institution not already cached, the crawler fetches its latitude, longitude and country from the OpenAlex institutions endpoint. Results are added to `data/institutions_cache.json`.
3. **Aggregation**: `src/lib/data.ts` reads the JSON files on each request. A publication counts as an *international collaboration* when it involves at least two countries. Each non-German country on such a publication gets one arc from Germany. Institution arcs work the same way, starting from "University of Münster", for publications with at least two institutions. Continent arcs are the country arcs summed by continent. Country centroids, ISO-code-to-name mappings and continent assignments are in `src/lib/countries.ts`.
4. **Rendering**: server components compute the data. The map (`CollaborationMap.tsx`) is a client component that loads only in the browser (`MapWrapper.tsx` uses `next/dynamic` with `ssr: false`), because deck.gl and MapLibre need WebGL.

> **The JSON files in `data/` are currently the app's data store.** No database is needed to run the app (see [Database](#database-postgresql--drizzle)).

## Project structure

```
international-collaborations/
├── data/                                  # The app's data (read at runtime)
│   ├── <first>_<last>_publications.json   # One file per crawled PI
│   └── institutions_cache.json            # Institution name → { lat, lon, countryCode, openAlexId }
│
├── scripts/
│   └── openalex_crawler.py                # OpenAlex crawler (CLI + used by /api/crawl)
│
├── src/
│   ├── app/
│   │   ├── (frontend)/                    # Route group for all user-facing pages
│   │   │   ├── layout.tsx                 # Shared nav bar, footer, metadata
│   │   │   ├── styles.css                 # Global styles
│   │   │   ├── page.tsx                   # "/"  — hero, stats, global map, PI list
│   │   │   ├── crawl/page.tsx             # "/crawl" — add-researcher form with live log
│   │   │   ├── publications/page.tsx      # "/publications" — search, filters, export
│   │   │   └── researchers/[name]/page.tsx# "/researchers/:slug" — PI profile
│   │   └── api/
│   │       ├── crawl/route.ts             # POST: runs the crawler, streams output
│   │       ├── export/route.ts            # GET: filtered publications as .xlsx
│   │       └── researchers/[slug]/route.ts# DELETE: removes a PI's data file
│   │
│   ├── components/
│   │   ├── CollaborationMap.tsx           # deck.gl arc map (levels, drill-down, tooltips, search)
│   │   ├── MapWrapper.tsx                 # Client-only dynamic import of the map
│   │   ├── FieldFilter.tsx                # "Filter by Field" dropdown (updates ?field=)
│   │   └── DeleteResearcherButton.tsx     # Confirm + DELETE call, then refresh
│   │
│   ├── lib/
│   │   ├── data.ts                        # Reads JSON data; arcs, stats, search & filtering
│   │   └── countries.ts                   # Country coords, ISO → name, continents, colours
│   │
│   └── db/
│       ├── schema.ts                      # Drizzle schema (PostgreSQL)
│       └── index.ts                       # Drizzle client (needs DATABASE_URL)
│
├── drizzle/                               # Generated SQL migrations + snapshots
├── drizzle.config.ts                      # drizzle-kit configuration
├── deploy/
│   ├── setup-vm.sh                        # One-time Docker install on an Ubuntu VM
│   └── deploy.sh                          # Ship working tree to the VM and rebuild
├── Dockerfile                             # Multi-stage build: Next.js app + Python for crawler
├── docker-compose.yml                     # Runs the app on port 80, mounts ./data
├── .env.example                           # Environment variable template
├── next.config.ts / tsconfig.json / eslint.config.mjs / .prettierrc.json
└── package.json
```

## Getting started (local development)

### Prerequisites

- **Node.js** 18.20.2 or later, or 20.9 or later (22 recommended)
- **Python 3** with `requests` and `pandas` (needed only to crawl new researchers)

```bash
pip install requests pandas
```

On Windows the app calls `python`. On other systems it calls `python3`. The matching command must be on your `PATH`.

### Install and run

```bash
npm install          # .npmrc sets legacy-peer-deps=true
cp .env.example .env # only needed if you plan to use the database
npm run dev
```

Open <http://localhost:3000>. The repository already contains crawled data for several PIs in `data/`, so the map and lists work immediately.

### Production build

```bash
npm run build
npm start
```

## Adding researchers

### From the web UI

1. Find the researcher on [openalex.org/authors](https://openalex.org/authors) and copy their author ID, for example `A5017167322`.
2. Go to **+ Add Researcher** (`/crawl`).
3. Enter the full name, the OpenAlex ID and, optionally, your email address. The email puts requests in OpenAlex's faster ["polite pool"](https://docs.openalex.org/how-to-use-the-api/rate-limits-and-authentication).
4. Click **🔍 Crawl Publications**. The crawler log streams live. When it finishes, a link opens the new researcher's profile.

### From the command line

```bash
python scripts/openalex_crawler.py --name "Frank Glorius" --id a5017167322 --email you@example.com
```

Without `--name` and `--id`, the script crawls the default batch list in `main()`.

The output file name is the lower-cased name with spaces replaced by underscores, for example `frank_glorius_publications.json`. URL slugs are built from file names by converting umlauts to ASCII (`ö → oe`, `ä → ae`, `ü → ue`, `ß → ss`), so `björn_braunschweig_publications.json` becomes `/researchers/bjoern-braunschweig`.

### Removing a researcher

Click the × button on the researcher's card on the home page. This deletes the JSON file. The institution cache is kept.

## Pages

| Route | Description |
|---|---|
| `/` | Hero, university-wide statistics, global collaboration map with field filter (`?field=`), and the list of PIs |
| `/researchers/[slug]` | One PI: statistics (publications, citations, countries, active years), personal map, country breakdown, publications per year, publication list |
| `/publications` | Search and filter all publications. Query parameters: `q`, `pi`, `year`, `country` (ISO code), `institution`, `field`, `page`. Includes an **Export to Excel** button |
| `/crawl` | Form for adding a new researcher, with a live crawler log |

## API routes

| Method & path | Body / params | Response |
|---|---|---|
| `POST /api/crawl` | JSON `{ "name": string, "openAlexId": string, "email"?: string }` | Plain text, streamed in chunks: the crawler's stdout and stderr. The last line is `DONE:<slug>` on success |
| `GET /api/export` | Same filter query parameters as `/publications` (`q`, `year`, `country`, `institution`, `pi`, `field`) | `collaborations-export.xlsx` |
| `DELETE /api/researchers/[slug]` | — | `{ "ok": true }`, or `404 { "error": "Not found" }` |

> ⚠️ None of these routes are authenticated. Anyone who can reach the server can start crawls and delete data. Put the app behind authentication or a private network before exposing it publicly.

## Data format

Each `data/*_publications.json` file is an array of records with these fields:

| Field | Description |
|---|---|
| `PI Name` | Name of the researcher the file belongs to |
| `Title`, `Year`, `Type`, `DOI`, `Source` | Basic bibliographic data (`Source` is the journal or venue) |
| `Authors`, `Number of Authors` | All authors, separated by `; ` |
| `Institutions` | All author institutions, separated by `; ` |
| `Countries` | ISO-2 country codes of all institutions, separated by `; ` |
| `Language` | Language code |
| `Cited by`, `References count` | Citation counts |
| `FWCI`, `Citation percentile` | Field-weighted citation impact and citation percentile (from OpenAlex) |
| `Topic`, `Subfield`, `Field`, `Domain` | The primary OpenAlex topic and its place in the topic hierarchy |
| `Sustainable Development Goals` | UN SDGs that OpenAlex assigns to the work |
| `Open Access status` | `gold`, `green`, `hybrid`, `bronze`, `closed`, … |
| `APC paid (est)` | Estimated article processing charge |
| `Funders` | Grant funders, separated by `; ` |

Pandas may write `NaN` into the files. The loader replaces it with `null` before parsing.

`data/institutions_cache.json` maps an institution's display name to `{ "lat", "lon", "countryCode", "openAlexId" }`. Institutions missing from the cache are left off the institution-level map.

## Database (PostgreSQL + Drizzle)

A relational schema is ready in `src/db/schema.ts`, for moving away from JSON files:

- `faculties` (WWU *Fachbereiche* 1–15) → `institutes` → `pis`: the university's organisational tree
- `publications`: one row per work, with a unique DOI, linked to a PI
- `institutions`: external co-author organisations with coordinates
- `publication_institutions` and `publication_countries`: many-to-many junction tables

The first migration is in `drizzle/0000_blue_killmonger.sql`.

**Status:** the schema and the client (`src/db/index.ts`) exist, but the app does not use the database yet. All pages and APIs still read `data/*.json`. To prepare a database:

```bash
# .env
DATABASE_URL=postgres://postgres:postgres@localhost:5432/international_collaborations

npm run db:migrate   # apply migrations
npm run db:studio    # browse the database in Drizzle Studio
npm run db:generate  # create a new migration after editing schema.ts
```

## Docker

The `Dockerfile` has two stages:

1. **builder** (`node:22-bookworm-slim`): runs `npm ci` and `npm run build`.
2. **runner**: the same base image plus `python3`, `python3-requests` and `python3-pandas`, so `/api/crawl` works inside the container. It copies `.next`, `node_modules`, `scripts/` and `data/`, then serves on port 3000.

`docker-compose.yml` publishes the app on **port 80** and mounts `./data` into the container. Crawled data therefore survives rebuilds.

```bash
docker compose up -d --build
# → http://localhost/
```

## Deploying to a VM

The scripts in `deploy/` target a plain Ubuntu VM:

```bash
# once, on the VM:
bash deploy/setup-vm.sh          # installs docker.io + docker compose v2; log out/in afterwards

# from your machine, every time you want to ship:
bash deploy/deploy.sh ubuntu@<VM_IP> [path/to/ssh-key]
```

`deploy.sh` packs the working tree as a tarball, including uncommitted changes but excluding `node_modules`, `.next`, `.git` and `.env`. It sends the tarball over SSH to `~/app` on the VM and runs `docker compose up -d --build`. The app is then available at `http://<VM_IP>/`.

## Scripts reference

| Command | What it does |
|---|---|
| `npm run dev` | Start the Next.js dev server on port 3000 |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm run db:generate` | Generate a Drizzle migration from `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run db:studio` | Open Drizzle Studio |
| `python scripts/openalex_crawler.py --name … --id … [--email …]` | Crawl one researcher |

## Known limitations

- **No authentication** on crawl and delete endpoints (see [API routes](#api-routes)).
- **File-based storage**: every request reads and parses all JSON files. This works for dozens of PIs but will slow down as the data grows. Migrating to the prepared PostgreSQL schema would fix this.
- **The home country is fixed** to Germany, and the home institution to "University of Münster", in `src/lib/data.ts` and `src/app/api/export/route.ts`.
- **Country centroids** come from a hand-maintained table in `src/lib/countries.ts`. Countries missing from it are not drawn on the map.
- **Each publication is attributed to the PI whose file it is in.** If two crawled PIs co-authored a paper, it appears in both files and is counted twice in the university-wide totals.

---

Data © [OpenAlex](https://openalex.org) (CC0). Licensed under MIT.
