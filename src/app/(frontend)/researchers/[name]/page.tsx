import { getResearcherDetail, getAllResearchers } from '@/lib/data'
import { COUNTRY_NAME_MAP } from '@/lib/countries'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import MapWrapper from '@/components/MapWrapper'
import React from 'react'

const GERMANY_COORDS: [number, number] = [10.4515, 51.1657]

function getFlagEmoji(code: string) {
  try {
    return code.toUpperCase().split('').map(c =>
      String.fromCodePoint(0x1f1e6 - 65 + c.charCodeAt(0))
    ).join('')
  } catch { return '' }
}

function typeBadgeClass(type: string) {
  switch (type?.toLowerCase()) {
    case 'article': return 'badge badge-article'
    case 'review': return 'badge badge-review'
    case 'book-chapter': return 'badge badge-book'
    default: return 'badge badge-other'
  }
}

export async function generateStaticParams() {
  return getAllResearchers().map(r => ({ name: r.slug }))
}

export default async function ResearcherPage({
  params,
}: {
  params: Promise<{ name: string }>
}) {
  const { name } = await params
  const researcher = getResearcherDetail(name)
  if (!researcher) notFound()

  const { publications, arcs, institutionArcs, yearCounts, countryCounts } = researcher

  const sortedYears = Object.keys(yearCounts).map(Number).sort((a, b) => b - a)
  const maxYear = Math.max(...Object.values(yearCounts), 1)

  const sortedCountries = Object.entries(countryCounts).sort((a, b) => b[1] - a[1])
  const maxCountry = sortedCountries[0]?.[1] || 1

  return (
    <div>
      {/* Header */}
      <section className="researcher-hero">
        <div className="container">
          <Link href="/" className="back-link">← All Researchers</Link>
          <div className="researcher-hero-content">
            <div className="researcher-hero-avatar">
              {researcher.displayName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
            </div>
            <div>
              <h1 className="researcher-hero-name">{researcher.displayName}</h1>
              {researcher.topField && (
                <p className="researcher-hero-dept">{researcher.topField}</p>
              )}
              <p className="researcher-hero-inst">University of Münster</p>
            </div>
          </div>
          <div className="researcher-stats">
            <div className="rstat">
              <div className="rstat-value">{researcher.pubCount.toLocaleString()}</div>
              <div className="rstat-label">Publications</div>
            </div>
            <div className="rstat">
              <div className="rstat-value">{researcher.totalCitations.toLocaleString()}</div>
              <div className="rstat-label">Citations</div>
            </div>
            <div className="rstat">
              <div className="rstat-value">{researcher.countryCount}</div>
              <div className="rstat-label">Countries</div>
            </div>
            <div className="rstat">
              <div className="rstat-value">{arcs.length}</div>
              <div className="rstat-label">Collaborating</div>
            </div>
            {sortedYears.length > 0 && (
              <div className="rstat">
                <div className="rstat-value">
                  {Math.min(...sortedYears)}–{Math.max(...sortedYears)}
                </div>
                <div className="rstat-label">Active</div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Map */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <h2>International Collaboration Map</h2>
            <p>
              Hover over arcs and dots to see publication counts per country or continent
            </p>
          </div>
          {arcs.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">🗺</div>
              <h3>No collaboration data</h3>
              <p>No multi-country publications found for this researcher.</p>
            </div>
          ) : (
            <MapWrapper
              arcs={arcs}
              institutionArcs={institutionArcs}
              homeCoords={GERMANY_COORDS}
              homeName="Münster"
              height={480}
            />
          )}
        </div>
      </section>

      {/* Country + Year breakdown */}
      <section className="section section-alt">
        <div className="container">
          <div className="two-col">
            <div className="card">
              <h2 className="card-title">Country Breakdown</h2>
              <p className="card-subtitle">
                {sortedCountries.length} countries across {researcher.pubCount} publications
              </p>
              <div className="country-list">
                {sortedCountries.slice(0, 30).map(([code, count]) => {
                  const name = COUNTRY_NAME_MAP[code.toUpperCase()] || code
                  return (
                    <div key={code} className="country-row">
                      <span className="country-flag">{getFlagEmoji(code)}</span>
                      <span className="country-name">{name}</span>
                      <div className="country-bar-wrap">
                        <div className="country-bar" style={{ width: `${(count / maxCountry) * 100}%` }} />
                      </div>
                      <span className="country-count">{count}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="card">
              <h2 className="card-title">Publications by Year</h2>
              <p className="card-subtitle">Annual research output</p>
              <div className="year-list">
                {sortedYears.map(year => (
                  <div key={year} className="year-row">
                    <span className="year-label">{year}</span>
                    <div className="year-bar-wrap">
                      <div className="year-bar" style={{ width: `${(yearCounts[year] / maxYear) * 100}%` }} />
                    </div>
                    <span className="year-count">{yearCounts[year]}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Publications list */}
      <section className="section">
        <div className="container">
          <h2 className="section-title">
            Publications <span className="section-count">({researcher.pubCount.toLocaleString()})</span>
          </h2>
          <div className="pub-list">
            {publications.map((pub, i) => (
              <div key={i} className="pub-card">
                <div className="pub-card-header">
                  <div className="pub-meta-left">
                    {pub.Type && <span className={typeBadgeClass(pub.Type)}>{pub.Type}</span>}
                    {pub.Year && <span className="pub-year">{pub.Year}</span>}
                    {(pub['Open Access status'] === 'gold' || pub['Open Access status'] === 'diamond') && (
                      <span className="badge badge-oa">Open Access</span>
                    )}
                  </div>
                  {pub['Cited by'] != null && (
                    <span className="pub-citations">📈 {pub['Cited by'].toLocaleString()} citations</span>
                  )}
                </div>
                <h3 className="pub-title">
                  {pub.DOI
                    ? <a href={pub.DOI} target="_blank" rel="noopener noreferrer">{pub.Title}</a>
                    : pub.Title}
                </h3>
                {pub.Authors && (
                  <p className="pub-authors">
                    {pub.Authors.length > 200 ? pub.Authors.slice(0, 200) + '…' : pub.Authors}
                  </p>
                )}
                <div className="pub-footer">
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
        </div>
      </section>
    </div>
  )
}
