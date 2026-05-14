import { getUniversityStats } from '@/lib/data'
import Link from 'next/link'
import MapWrapper from '@/components/MapWrapper'
import DeleteResearcherButton from '@/components/DeleteResearcherButton'
import React from 'react'

const GERMANY_COORDS: [number, number] = [10.4515, 51.1657]

export default async function HomePage() {
  const stats = getUniversityStats()

  return (
    <div>
      {/* Hero */}
      <section className="hero">
        <div className="container">
          <div className="hero-badge">University of Münster</div>
          <h1 className="hero-title">International Research Collaborations</h1>
          <p className="hero-subtitle">
            Explore how Münster researchers collaborate with institutions across the globe
          </p>
        </div>
      </section>

      {/* Stats */}
      {stats && (
        <section className="stats-section">
          <div className="container">
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-value">{stats.totalPublications.toLocaleString()}</div>
                <div className="stat-label">Publications</div>
              </div>
              <div className="stat-card">
                <div className="stat-value">{stats.totalResearchers}</div>
                <div className="stat-label">Researchers</div>
              </div>
              <div className="stat-card">
                <div className="stat-value">{stats.totalCountries}</div>
                <div className="stat-label">Collaborating Countries</div>
              </div>
              <div className="stat-card">
                <div className="stat-value">{stats.totalContinents}</div>
                <div className="stat-label">Continents Reached</div>
              </div>
              <div className="stat-card">
                <div className="stat-value">
                  {stats.totalCitations >= 1000
                    ? `${(stats.totalCitations / 1000).toFixed(0)}k`
                    : stats.totalCitations}
                </div>
                <div className="stat-label">Total Citations</div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* University-level Map */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <h2>Global Collaboration Map</h2>
            <p>
              Toggle between country, continent, and institution level.
              Hover for details · click a country or institution to view publications.
            </p>
          </div>

          {!stats || stats.arcs.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">🗺</div>
              <h3>No data yet</h3>
              <p>Crawl your first researcher to populate the map.</p>
              <Link href="/crawl" className="btn btn-primary">Add Researcher</Link>
            </div>
          ) : (
            <MapWrapper
              arcs={stats.arcs}
              institutionArcs={stats.institutionArcs}
              homeCoords={GERMANY_COORDS}
              homeName="Münster"
              height={520}
            />
          )}
        </div>
      </section>

      {/* Researchers */}
      {stats && stats.researchers.length > 0 && (
        <section className="section section-alt">
          <div className="container">
            <div className="section-header">
              <h2>Principal Investigators</h2>
              <p>Click a researcher to explore their individual collaboration map and publications</p>
            </div>
            <div className="researchers-grid">
              {stats.researchers.map(r => (
                <div key={r.slug} className="researcher-card-wrap">
                  <Link href={`/researchers/${r.slug}`} className="researcher-card">
                    <div className="researcher-avatar">
                      {r.displayName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                    </div>
                    <div className="researcher-info">
                      <h3 className="researcher-name">{r.displayName}</h3>
                      {r.topField && <p className="researcher-dept">{r.topField}</p>}
                      <div className="researcher-mini-stats">
                        <span>{r.pubCount.toLocaleString()} pubs</span>
                        <span>·</span>
                        <span>{r.countryCount} countries</span>
                        <span>·</span>
                        <span>{(r.totalCitations / 1000).toFixed(0)}k citations</span>
                      </div>
                    </div>
                    <span className="researcher-arrow">→</span>
                  </Link>
                  <DeleteResearcherButton slug={r.slug} name={r.displayName} />
                </div>
              ))}
              <Link href="/crawl" className="researcher-card researcher-card-add">
                <div className="researcher-avatar researcher-avatar-add">+</div>
                <div className="researcher-info">
                  <h3 className="researcher-name">Add Researcher</h3>
                  <p className="researcher-dept">Crawl from OpenAlex</p>
                </div>
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
