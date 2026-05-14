import { getAllPublications, getAllResearchers } from '@/lib/data'
import { COUNTRY_NAME_MAP } from '@/lib/countries'
import Link from 'next/link'
import React from 'react'

function getFlagEmojiServer(code: string) {
  try {
    return code.toUpperCase().split('').map(c =>
      String.fromCodePoint(0x1f1e6 - 65 + c.charCodeAt(0))
    ).join('')
  } catch { return '' }
}

function getFlagEmoji(code: string) {
  try {
    return code.toUpperCase().split('').map(c =>
      String.fromCodePoint(0x1f1e6 - 65 + c.charCodeAt(0))
    ).join('')
  } catch { return '' }
}

export default async function PublicationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>
}) {
  const sp = await searchParams
  const q = sp.q || ''
  const year = sp.year ? parseInt(sp.year) : undefined
  const country = sp.country || ''
  const institution = sp.institution || ''
  const pi = sp.pi || ''
  const type = sp.type || ''
  const page = parseInt(sp.page || '1')

  const { pubs, total, totalPages } = getAllPublications({ q, year, country, institution, pi, type, page, pageSize: 20 })
  const researchers = getAllResearchers()

  const buildUrl = (overrides: Record<string, string | undefined>) => {
    const merged: Record<string, string> = {}
    if (q) merged.q = q
    if (sp.year) merged.year = sp.year
    if (country) merged.country = country
    if (institution) merged.institution = institution
    if (pi) merged.pi = pi
    if (type) merged.type = type
    merged.page = String(page)
    Object.assign(merged, overrides)
    const params = new URLSearchParams()
    Object.entries(merged).forEach(([k, v]) => { if (v) params.set(k, v) })
    const qs = params.toString()
    return `/publications${qs ? '?' + qs : ''}`
  }

  const hasFilters = q || sp.year || country || institution || pi || type

  return (
    <div>
      <section className="page-hero">
        <div className="container">
          {country ? (
            <>
              <div className="page-hero-back">
                <Link href="/publications" className="back-link">← All Publications</Link>
              </div>
              <h1>
                {getFlagEmojiServer(country)}{' '}
                Collaborations with {COUNTRY_NAME_MAP[country.toUpperCase()] || country}
              </h1>
              <p>Publications between University of Münster and {COUNTRY_NAME_MAP[country.toUpperCase()] || country}</p>
            </>
          ) : institution ? (
            <>
              <div className="page-hero-back">
                <Link href="/publications" className="back-link">← All Publications</Link>
              </div>
              <h1>🏛 {institution}</h1>
              <p>Joint publications between University of Münster and {institution}</p>
            </>
          ) : (
            <>
              <h1>Publications</h1>
              <p>Search across all researchers at University of Münster</p>
            </>
          )}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <form method="GET" action="/publications" className="search-form">
            <div className="search-bar-row">
              <input name="q" type="text" defaultValue={q} placeholder="Search title, authors, journal…" className="search-input" />
              <button type="submit" className="btn btn-primary">Search</button>
              {hasFilters && <a href="/publications" className="btn btn-clear">Clear</a>}
            </div>
            <div className="filters-row">
              <div className="filter-group">
                <label htmlFor="fi-pi">Researcher</label>
                <select name="pi" id="fi-pi" className="filter-select" defaultValue={pi}>
                  <option value="">All Researchers</option>
                  {researchers.map(r => (
                    <option key={r.slug} value={r.piName}>{r.displayName}</option>
                  ))}
                </select>
              </div>
              <div className="filter-group">
                <label htmlFor="fi-year">Year</label>
                <input name="year" id="fi-year" type="number" min="1900" max="2030"
                  defaultValue={sp.year || ''} placeholder="e.g. 2023" className="filter-input" />
              </div>
              <div className="filter-group">
                <label htmlFor="fi-country">Country</label>
                <select name="country" id="fi-country" className="filter-select" defaultValue={country}>
                  <option value="">All Countries</option>
                  {Object.entries(COUNTRY_NAME_MAP)
                    .filter(([code]) => code.length === 2)
                    .sort((a, b) => a[1].localeCompare(b[1]))
                    .map(([code, name]) => (
                      <option key={code} value={code}>{getFlagEmoji(code)} {name}</option>
                    ))}
                </select>
              </div>
              <div className="filter-group">
                <label htmlFor="fi-type">Type</label>
                <select name="type" id="fi-type" className="filter-select" defaultValue={type}>
                  <option value="">All Types</option>
                  <option value="article">Article</option>
                  <option value="review">Review</option>
                  <option value="book-chapter">Book Chapter</option>
                  <option value="preprint">Preprint</option>
                  <option value="dataset">Dataset</option>
                </select>
              </div>
            </div>
          </form>

          <div className="results-meta">
            <span>{total.toLocaleString()} publication{total !== 1 ? 's' : ''} found</span>
            {totalPages > 1 && <span className="text-muted">Page {page} of {totalPages}</span>}
          </div>

          {pubs.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">🔍</div>
              <h3>No results found</h3>
              <p>Try adjusting your search or filters.</p>
              <a href="/publications" className="btn btn-primary">Clear filters</a>
            </div>
          ) : (
            <>
              <div className="pub-list">
                {pubs.map((pub, i) => (
                  <div key={i} className="pub-card">
                    <div className="pub-card-header">
                      <div className="pub-meta-left">
                        {pub.Type && (
                          <span className={`badge ${pub.Type === 'article' ? 'badge-article' : pub.Type === 'review' ? 'badge-review' : 'badge-other'}`}>
                            {pub.Type}
                          </span>
                        )}
                        {pub.Year && <span className="pub-year">{pub.Year}</span>}
                        {(pub['Open Access status'] === 'gold' || pub['Open Access status'] === 'diamond') && (
                          <span className="badge badge-oa">Open Access</span>
                        )}
                      </div>
                      {pub['Cited by'] != null && (
                        <span className="pub-citations">📈 {pub['Cited by'].toLocaleString()}</span>
                      )}
                    </div>
                    <h3 className="pub-title">
                      {pub.DOI
                        ? <a href={pub.DOI} target="_blank" rel="noopener noreferrer">{pub.Title}</a>
                        : pub.Title}
                    </h3>
                    {pub.Authors && (
                      <p className="pub-authors">
                        {pub.Authors.length > 180 ? pub.Authors.slice(0, 180) + '…' : pub.Authors}
                      </p>
                    )}
                    <div className="pub-footer">
                      {pub['PI Name'] && (
                        <Link href={`/researchers/${pub['PI Name'].replace(/\s+/g, '-')}`} className="pub-pi">
                          {pub['PI Name']}
                        </Link>
                      )}
                      {pub.Source && <span className="pub-source">{pub.Source}</span>}
                      {pub.Countries && (
                        <div className="pub-countries">
                          {pub.Countries.split(';').map(c => c.trim()).filter(Boolean).map(code => (
                            <span key={code} className="country-tag" title={COUNTRY_NAME_MAP[code.toUpperCase()] || code}>
                              {getFlagEmoji(code)} {code}
                            </span>
                          ))}
                        </div>
                      )}
                      {pub.Field && <span className="pub-field">{pub.Field}</span>}
                    </div>
                  </div>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="pagination">
                  {page > 1 && <a href={buildUrl({ page: String(page - 1) })} className="page-btn">← Previous</a>}
                  <span className="page-info">Page {page} / {totalPages}</span>
                  {page < totalPages && <a href={buildUrl({ page: String(page + 1) })} className="page-btn">Next →</a>}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  )
}
