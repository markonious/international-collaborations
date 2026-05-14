import sys
import os
# Force UTF-8 output on Windows
if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

import requests
import pandas as pd
import time
import json
import argparse
from pathlib import Path
from typing import List, Dict, Set

DATA_FOLDER = Path(__file__).parent.parent / "data"
DATA_FOLDER.mkdir(exist_ok=True)

CACHE_FILE = DATA_FOLDER / "institutions_cache.json"


def get_all_works(author_id: str, email: str = None) -> List[Dict]:
    """Fetch ALL works for an author using cursor pagination."""
    all_works = []
    cursor = "*"
    mailto_param = f"&mailto={email}" if email else ""

    while cursor:
        url = (
            f"https://api.openalex.org/works"
            f"?filter=author.id:{author_id}"
            f"&per-page=200"
            f"&cursor={cursor}"
            f"{mailto_param}"
        )
        try:
            response = requests.get(url, timeout=30)
            response.raise_for_status()
            data = response.json()
            results = data.get("results", [])
            all_works.extend(results)
            cursor = data.get("meta", {}).get("next_cursor")
            print(f"  Fetched {len(all_works)} works so far...", flush=True)
            time.sleep(0.1)
        except requests.exceptions.RequestException as e:
            print(f"  Error fetching data: {e}", flush=True)
            break

    return all_works


def extract_publication_row(work: Dict, pi_name: str) -> tuple[Dict, Set[str]]:
    """Returns (row_dict, set_of_institution_openalex_ids)."""
    authorships = work.get("authorships", [])
    author_names = []
    institutions = set()
    countries = set()
    institution_ids: Set[str] = set()

    for auth in authorships:
        name = auth.get("author", {}).get("display_name", "")
        if name:
            author_names.append(name)
        for inst in auth.get("institutions", []):
            inst_name = inst.get("display_name")
            country_code = inst.get("country_code")
            inst_id = inst.get("id", "")
            if inst_name:
                institutions.add(inst_name)
            if country_code:
                countries.add(country_code)
            if inst_id:
                # OpenAlex ID is like "https://openalex.org/I123456789"
                short_id = inst_id.split("/")[-1]
                if short_id:
                    institution_ids.add(short_id)

    primary_location = work.get("primary_location") or {}
    source_name = (primary_location.get("source") or {}).get("display_name", "")

    cited_by = work.get("cited_by_count", 0)
    references_count = work.get("referenced_works_count", 0)
    fwci = work.get("fwci", "")

    percentile_data = work.get("cited_by_percentile_year", {})
    citation_percentile = percentile_data.get("max", "") if percentile_data else ""

    topics = work.get("topics", [])
    topic = subfield = field = domain = ""
    if topics:
        t = topics[0]
        topic = t.get("display_name", "")
        subfield = t.get("subfield", {}).get("display_name", "")
        field = t.get("field", {}).get("display_name", "")
        domain = t.get("domain", {}).get("display_name", "")

    sdgs = work.get("sustainable_development_goals", [])
    sdg_str = "; ".join([s.get("display_name", "") for s in sdgs]) if sdgs else ""

    oa_status = (work.get("open_access") or {}).get("oa_status", "")

    apc = work.get("apc_list") or {}
    apc_value = apc.get("value")
    apc_currency = apc.get("currency")
    apc_paid = f"{apc_value} {apc_currency}" if apc_value and apc_currency else ""

    grants = work.get("grants", [])
    funders = "; ".join([g.get("funder_display_name", "") for g in grants]) if grants else ""

    row = {
        "PI Name": pi_name,
        "Title": work.get("title", ""),
        "Year": work.get("publication_year"),
        "Type": work.get("type", ""),
        "DOI": work.get("doi", ""),
        "Source": source_name,
        "Authors": "; ".join(author_names),
        "Number of Authors": len(author_names),
        "Institutions": "; ".join(sorted(institutions)),
        "Countries": "; ".join(sorted(countries)),
        "Language": work.get("language", ""),
        "Cited by": cited_by,
        "References count": references_count,
        "FWCI": fwci,
        "Citation percentile": citation_percentile,
        "Topic": topic,
        "Subfield": subfield,
        "Field": field,
        "Domain": domain,
        "Sustainable Development Goals": sdg_str,
        "Open Access status": oa_status,
        "APC paid (est)": apc_paid,
        "Funders": funders,
    }
    return row, institution_ids


def fetch_institution_coords(institution_ids: List[str], email: str = None) -> Dict:
    """Fetch geo coordinates for institutions from OpenAlex and merge with existing cache."""
    # Load existing cache
    existing: Dict = {}
    if CACHE_FILE.exists():
        with open(CACHE_FILE, encoding="utf-8") as f:
            existing = json.load(f)

    # Find which IDs are already in cache (by checking against stored IDs)
    cached_ids = {v.get("openAlexId") for v in existing.values() if v.get("openAlexId")}
    to_fetch = [i for i in institution_ids if i not in cached_ids]

    if not to_fetch:
        print(f"  Institution cache up to date ({len(existing)} entries).", flush=True)
        return existing

    print(f"\n  Fetching coordinates for {len(to_fetch)} new institutions...", flush=True)
    mailto = f"mailto={email}" if email else ""

    new_entries = 0
    for i, inst_id in enumerate(to_fetch):
        try:
            url = f"https://api.openalex.org/institutions/{inst_id}"
            if mailto:
                url += f"?{mailto}"
            res = requests.get(url, timeout=15)
            if res.status_code == 200:
                data = res.json()
                geo = data.get("geo", {})
                lat = geo.get("latitude")
                lon = geo.get("longitude")
                name = data.get("display_name", "")
                country_code = geo.get("country_code", "") or data.get("country_code", "")
                if lat and lon and name:
                    existing[name] = {
                        "lat": float(lat),
                        "lon": float(lon),
                        "countryCode": country_code,
                        "openAlexId": inst_id,
                    }
                    new_entries += 1
            if (i + 1) % 20 == 0:
                print(f"  Progress: {i + 1}/{len(to_fetch)} institutions...", flush=True)
            time.sleep(0.05)
        except Exception:
            pass

    # Save updated cache
    with open(CACHE_FILE, "w", encoding="utf-8") as f:
        json.dump(existing, f, ensure_ascii=False, indent=2)

    print(f"  +{new_entries} new institutions cached (total: {len(existing)})", flush=True)
    return existing


def crawl_researcher(name: str, author_id: str, email: str = None):
    print(f"\n{'='*60}", flush=True)
    print(f"Crawling: {name}  (ID: {author_id})", flush=True)
    print(f"{'='*60}", flush=True)

    all_works = get_all_works(author_id, email)
    print(f"\nTotal works found: {len(all_works)}", flush=True)
    print("Extracting publication data...", flush=True)

    all_rows = []
    all_institution_ids: Set[str] = set()

    for work in all_works:
        row, inst_ids = extract_publication_row(work, name.lower())
        all_rows.append(row)
        all_institution_ids.update(inst_ids)

    df = pd.DataFrame(all_rows)

    # Save publications JSON
    file_name = DATA_FOLDER / f"{name.lower().replace(' ', '_')}_publications.json"
    with open(file_name, "w", encoding="utf-8") as f:
        json.dump(df.to_dict(orient="records"), f, ensure_ascii=False, indent=2)
    print(f"\nSaved {len(df)} publications to {file_name.name}", flush=True)

    # Fetch and cache institution coordinates
    print(f"\nFetching institution coordinates ({len(all_institution_ids)} unique institutions)...", flush=True)
    fetch_institution_coords(list(all_institution_ids), email)

    slug = name.lower().replace(' ', '_')
    print(f"DONE:{slug}", flush=True)  # sentinel for frontend


def main():
    parser = argparse.ArgumentParser(description="Crawl OpenAlex publications for a researcher")
    parser.add_argument("--name",  help="Researcher full name (e.g. 'Frank Glorius')")
    parser.add_argument("--id",    help="OpenAlex author ID (e.g. a5017167322)")
    parser.add_argument("--email", help="Your email for OpenAlex polite pool (recommended)", default=None)
    args = parser.parse_args()

    if args.name and args.id:
        crawl_researcher(args.name, args.id, args.email)
    else:
        # Default batch — add your Munster PIs here
        pis = [
            {"name": "Frank Glorius", "id": "a5017167322"},
            # {"name": "Benjamin Risse", "id": "YOUR_ID_HERE"},
        ]
        for pi in pis:
            crawl_researcher(pi["name"], pi["id"], args.email)


if __name__ == "__main__":
    main()
