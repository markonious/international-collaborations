import fs from 'fs'
import path from 'path'
import { COUNTRY_NAME_MAP, COUNTRY_COORDS, COUNTRY_TO_CONTINENT, CONTINENT_COORDS } from './countries'

const DATA_DIR = path.join(process.cwd(), 'data')

export interface Publication {
  'PI Name': string
  Title: string
  Year: number | null
  Type: string
  DOI: string
  Source: string
  Authors: string
  'Number of Authors': number | null
  Institutions: string
  Countries: string
  Language: string
  'Cited by': number | null
  'References count': number | null
  FWCI: number | null
  'Citation percentile': number | null
  Topic: string
  Subfield: string
  Field: string
  Domain: string
  'Sustainable Development Goals': string
  'Open Access status': string
  'APC paid (est)': string
  Funders: string
}

export interface ArcData {
  originName: string
  originCoords: [number, number]
  destName: string
  destCoords: [number, number]
  publications: number
  continent?: string
}

export interface ResearcherSummary {
  slug: string
  displayName: string
  piName: string
  pubCount: number
  countryCount: number
  totalCitations: number
  topField: string
}

export interface ResearcherDetail extends ResearcherSummary {
  publications: Publication[]
  arcs: ArcData[]
  institutionArcs: ArcData[]
  yearCounts: Record<number, number>
  countryCounts: Record<string, number>
}

// ─── helpers ──────────────────────────────────────────────────────────────────

function slugToDisplay(slug: string): string {
  return slug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

function parseJson(filePath: string): Publication[] {
  const raw = fs.readFileSync(filePath, 'utf-8').replace(/\bNaN\b/g, 'null')
  return JSON.parse(raw)
}

function resolveCountryName(code: string): string {
  return COUNTRY_NAME_MAP[code.trim().toUpperCase()] || code.trim()
}

// Same logic as the Python crawler: arc from homeCountry to each
// non-home country if the publication involves ≥2 countries
export function computeArcs(publications: Publication[], homeCountry = 'Germany'): ArcData[] {
  const homeCoords = COUNTRY_COORDS[homeCountry]
  if (!homeCoords) return []

  const counts: Record<string, number> = {}

  for (const pub of publications) {
    if (!pub.Countries) continue
    const codes = pub.Countries.split(';').map(c => c.trim()).filter(Boolean)
    const names = [...new Set(codes.map(resolveCountryName))]
    if (names.length < 2) continue
    for (const name of names) {
      if (name !== homeCountry) {
        counts[name] = (counts[name] || 0) + 1
      }
    }
  }

  return Object.entries(counts)
    .filter(([country]) => COUNTRY_COORDS[country])
    .map(([country, count]) => ({
      originName: homeCountry,
      originCoords: homeCoords,
      destName: country,
      destCoords: COUNTRY_COORDS[country],
      publications: count,
      continent: COUNTRY_TO_CONTINENT[country],
    }))
    .sort((a, b) => b.publications - a.publications)
}

export function computeContinentArcs(arcs: ArcData[], homeCountry = 'Germany'): ArcData[] {
  const homeCoords = COUNTRY_COORDS[homeCountry]
  if (!homeCoords) return []

  const totals: Record<string, number> = {}
  for (const arc of arcs) {
    const continent = COUNTRY_TO_CONTINENT[arc.destName] || 'Other'
    totals[continent] = (totals[continent] || 0) + arc.publications
  }

  return Object.entries(totals)
    .filter(([c]) => CONTINENT_COORDS[c])
    .map(([continent, count]) => ({
      originName: homeCountry,
      originCoords: homeCoords,
      destName: continent,
      destCoords: CONTINENT_COORDS[continent],
      publications: count,
    }))
    .sort((a, b) => b.publications - a.publications)
}

// ─── institution cache ────────────────────────────────────────────────────────

interface InstEntry { lat: number; lon: number; countryCode: string }

function getInstitutionCache(): Record<string, InstEntry> {
  const p = path.join(DATA_DIR, 'institutions_cache.json')
  if (!fs.existsSync(p)) return {}
  try { return JSON.parse(fs.readFileSync(p, 'utf-8')) } catch { return {} }
}

export function computeInstitutionArcs(
  publications: Publication[],
  homeInstitution = 'University of Münster',
): ArcData[] {
  const cache = getInstitutionCache()
  const homeEntry = cache[homeInstitution]
  const homeCoords: [number, number] = homeEntry
    ? [homeEntry.lon, homeEntry.lat]
    : [7.6261, 51.9607]   // fallback: known Münster coords

  const counts: Record<string, number> = {}

  for (const pub of publications) {
    if (!pub.Institutions) continue
    const insts = pub.Institutions.split(';').map(i => i.trim()).filter(Boolean)
    // Only count if multi-institution (same logic as country arcs)
    if (insts.length < 2) continue
    for (const inst of insts) {
      if (inst !== homeInstitution && cache[inst]) {
        counts[inst] = (counts[inst] || 0) + 1
      }
    }
  }

  return Object.entries(counts)
    .filter(([inst]) => cache[inst])
    .map(([inst, count]) => ({
      originName: homeInstitution,
      originCoords: homeCoords,
      destName: inst,
      destCoords: [cache[inst].lon, cache[inst].lat] as [number, number],
      publications: count,
      continent: COUNTRY_TO_CONTINENT[COUNTRY_NAME_MAP[cache[inst].countryCode?.toUpperCase()] || ''],
    }))
    .sort((a, b) => b.publications - a.publications)
}

// ─── public API ───────────────────────────────────────────────────────────────

export function getAllResearchers(): ResearcherSummary[] {
  if (!fs.existsSync(DATA_DIR)) return []

  return fs
    .readdirSync(DATA_DIR)
    .filter(f => f.endsWith('_publications.json'))
    .sort()
    .map(file => {
      const slug = file.replace('_publications.json', '').replace(/_/g, '-')
      const pubs = parseJson(path.join(DATA_DIR, file))
      const piName = pubs[0]?.['PI Name'] || ''

      const countries = new Set<string>()
      let totalCitations = 0
      const fieldCounts: Record<string, number> = {}

      for (const pub of pubs) {
        totalCitations += pub['Cited by'] || 0
        if (pub.Countries) {
          pub.Countries.split(';').forEach(c => {
            const code = c.trim()
            if (code) countries.add(code)
          })
        }
        if (pub.Field) fieldCounts[pub.Field] = (fieldCounts[pub.Field] || 0) + 1
      }

      return {
        slug,
        displayName: slugToDisplay(slug),
        piName,
        pubCount: pubs.length,
        countryCount: countries.size,
        totalCitations,
        topField: Object.entries(fieldCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '',
      }
    })
}

export function getResearcherDetail(slug: string): ResearcherDetail | null {
  if (!fs.existsSync(DATA_DIR)) return null

  const fileName = slug.replace(/-/g, '_') + '_publications.json'
  const filePath = path.join(DATA_DIR, fileName)
  if (!fs.existsSync(filePath)) return null

  const pubs = parseJson(filePath)
  const piName = pubs[0]?.['PI Name'] || ''

  const countries = new Set<string>()
  let totalCitations = 0
  const fieldCounts: Record<string, number> = {}
  const yearCounts: Record<number, number> = {}
  const countryCounts: Record<string, number> = {}

  for (const pub of pubs) {
    totalCitations += pub['Cited by'] || 0
    if (pub.Field) fieldCounts[pub.Field] = (fieldCounts[pub.Field] || 0) + 1
    if (pub.Year) yearCounts[pub.Year] = (yearCounts[pub.Year] || 0) + 1
    if (pub.Countries) {
      pub.Countries.split(';').forEach(c => {
        const code = c.trim()
        if (code) {
          countries.add(code)
          const name = resolveCountryName(code)
          countryCounts[name] = (countryCounts[name] || 0) + 1
        }
      })
    }
  }

  return {
    slug,
    displayName: slugToDisplay(slug),
    piName,
    pubCount: pubs.length,
    countryCount: countries.size,
    totalCitations,
    topField: Object.entries(fieldCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '',
    publications: pubs,
    arcs: computeArcs(pubs),
    institutionArcs: computeInstitutionArcs(pubs),
    yearCounts,
    countryCounts,
  }
}

export function getUniversityStats() {
  const researchers = getAllResearchers()
  if (researchers.length === 0) return null

  if (!fs.existsSync(DATA_DIR)) return null

  const allPubs: Publication[] = []
  fs.readdirSync(DATA_DIR)
    .filter(f => f.endsWith('_publications.json'))
    .forEach(file => {
      allPubs.push(...parseJson(path.join(DATA_DIR, file)))
    })

  const allCountries = new Set<string>()
  let totalCitations = 0

  for (const pub of allPubs) {
    totalCitations += pub['Cited by'] || 0
    if (pub.Countries) {
      pub.Countries.split(';').forEach(c => {
        const code = c.trim()
        if (code) allCountries.add(code)
      })
    }
  }

  const arcs = computeArcs(allPubs)
  const continentArcs = computeContinentArcs(arcs)
  const institutionArcs = computeInstitutionArcs(allPubs)

  const continents = new Set(arcs.map(a => COUNTRY_TO_CONTINENT[a.destName]).filter(Boolean))

  return {
    totalPublications: allPubs.length,
    totalResearchers: researchers.length,
    totalCountries: allCountries.size,
    totalContinents: continents.size,
    totalCitations,
    arcs,
    continentArcs,
    institutionArcs,
    researchers,
  }
}

export function getAllPublications(opts?: {
  q?: string
  year?: number
  country?: string
  institution?: string
  pi?: string
  type?: string
  page?: number
  pageSize?: number
}): { pubs: Publication[]; total: number; totalPages: number } {
  if (!fs.existsSync(DATA_DIR)) return { pubs: [], total: 0, totalPages: 0 }

  const allPubs: Publication[] = []
  fs.readdirSync(DATA_DIR)
    .filter(f => f.endsWith('_publications.json'))
    .forEach(file => {
      allPubs.push(...parseJson(path.join(DATA_DIR, file)))
    })

  let filtered = allPubs

  if (opts?.q) {
    const q = opts.q.toLowerCase()
    filtered = filtered.filter(p =>
      p.Title?.toLowerCase().includes(q) ||
      p.Authors?.toLowerCase().includes(q) ||
      p.Source?.toLowerCase().includes(q),
    )
  }
  if (opts?.year) filtered = filtered.filter(p => p.Year === opts.year)
  if (opts?.country) {
    const c = opts.country.toUpperCase()
    filtered = filtered.filter(p =>
      p.Countries?.split(';').some(x => x.trim().toUpperCase() === c),
    )
  }
  if (opts?.institution) {
    const inst = opts.institution.toLowerCase()
    filtered = filtered.filter(p =>
      p.Institutions?.split(';').some(i => i.trim().toLowerCase() === inst),
    )
  }
  if (opts?.pi) {
    const pi = opts.pi.toLowerCase()
    filtered = filtered.filter(p => p['PI Name']?.toLowerCase().includes(pi))
  }
  if (opts?.type) filtered = filtered.filter(p => p.Type === opts.type)

  // Sort by year desc
  filtered.sort((a, b) => (b.Year || 0) - (a.Year || 0))

  const pageSize = opts?.pageSize || 20
  const page = opts?.page || 1
  const total = filtered.length
  const totalPages = Math.ceil(total / pageSize)
  const pubs = filtered.slice((page - 1) * pageSize, page * pageSize)

  return { pubs, total, totalPages }
}
