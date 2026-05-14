'use client'
import { useState, useMemo, useCallback, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import DeckGL from '@deck.gl/react'
import { ArcLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers'
import { Map } from 'react-map-gl/maplibre'
import 'maplibre-gl/dist/maplibre-gl.css'
import { CONTINENT_COLORS, COUNTRY_TO_CONTINENT, CONTINENT_COORDS, COUNTRY_TO_CODE } from '@/lib/countries'

const MAP_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'

export interface ArcData {
  originName: string
  originCoords: [number, number]
  destName: string
  destCoords: [number, number]
  publications: number
  continent?: string
}

interface Props {
  arcs: ArcData[]
  institutionArcs?: ArcData[]
  homeCoords: [number, number]
  homeName: string
  height?: number
}

const INITIAL_VIEW = {
  longitude: 20,
  latitude: 35,
  zoom: 1.6,
  pitch: 35,
  bearing: 0,
}

export default function CollaborationMap({ arcs, institutionArcs = [], homeCoords, homeName, height = 500 }: Props) {
  const router = useRouter()
  const [level, setLevel] = useState<'country' | 'continent' | 'institution'>('country')
  const [search, setSearch] = useState('')

  // Clear search when switching levels
  useEffect(() => { setSearch('') }, [level])

  const continentArcs: ArcData[] = useMemo(() => {
    const totals: Record<string, number> = {}
    for (const arc of arcs) {
      const c = COUNTRY_TO_CONTINENT[arc.destName] || 'Other'
      totals[c] = (totals[c] || 0) + arc.publications
    }
    return Object.entries(totals)
      .filter(([c]) => CONTINENT_COORDS[c])
      .map(([c, count]) => ({
        originName: homeName,
        originCoords: homeCoords,
        destName: c,
        destCoords: CONTINENT_COORDS[c],
        publications: count,
      }))
      .sort((a, b) => b.publications - a.publications)
  }, [arcs, homeCoords, homeName])

  const activeArcs = level === 'continent' ? continentArcs : level === 'institution' ? institutionArcs : arcs

  // Keep maxPubs based on full set so arc widths stay consistent while filtering
  const maxPubs = Math.max(...activeArcs.map(a => a.publications), 1)

  const filteredArcs = useMemo(() => {
    if (!search) return activeArcs
    return activeArcs.filter(a => a.destName === search)
  }, [activeArcs, search])

  const getColor = (arc: ArcData): [number, number, number, number] => {
    if (level === 'continent') return CONTINENT_COLORS[arc.destName] || [99, 102, 241, 200]
    const continent = COUNTRY_TO_CONTINENT[arc.destName]
    return CONTINENT_COLORS[continent] || [99, 102, 241, 200]
  }

  const layers = [
    new ArcLayer<ArcData>({
      id: 'arcs',
      data: filteredArcs,
      pickable: true,
      getSourcePosition: d => d.originCoords,
      getTargetPosition: d => d.destCoords,
      getSourceColor: [239, 68, 68, 220],
      getTargetColor: d => getColor(d),
      getWidth: d => Math.sqrt(d.publications / maxPubs) * 8 + 0.8,
      getHeight: 0.45,
      autoHighlight: true,
      highlightColor: [255, 220, 0, 255],
      onClick: (info: any) => { if (info.object?.destName) handleClick(info.object.destName) },
    }),

    new ScatterplotLayer<ArcData>({
      id: 'dest-dots',
      data: filteredArcs,
      pickable: true,
      getPosition: d => d.destCoords,
      getFillColor: d => getColor(d),
      getRadius: d => Math.sqrt(d.publications / maxPubs) * 120000 + 30000,
      radiusMinPixels: 2,
      radiusMaxPixels: 10,
      autoHighlight: true,
      highlightColor: [255, 220, 0, 255],
      onClick: (info: any) => { if (info.object?.destName) handleClick(info.object.destName) },
    }),

    ...(level === 'continent'
      ? [
          new TextLayer<ArcData>({
            id: 'continent-labels',
            data: filteredArcs,
            getPosition: d => d.destCoords,
            getText: d => `${d.destName}\n${d.publications}`,
            getSize: 12,
            getColor: [255, 255, 255, 200],
            getTextAnchor: 'middle',
            getAlignmentBaseline: 'center',
            background: true,
            getBackgroundColor: [15, 23, 42, 200],
            backgroundPadding: [4, 2, 4, 2],
          }),
        ]
      : []),

    new ScatterplotLayer({
      id: 'home',
      data: [{ coords: homeCoords }],
      getPosition: (d: any) => d.coords,
      getFillColor: [239, 68, 68, 255],
      getRadius: 100000,
      radiusMinPixels: 6,
      radiusMaxPixels: 10,
      stroked: true,
      getLineColor: [255, 255, 255, 255],
      lineWidthMinPixels: 2,
    }),
  ]

  const handleClick = useCallback((destName: string) => {
    if (level === 'country') {
      const code = COUNTRY_TO_CODE[destName]
      const url = code
        ? `/publications?country=${code}`
        : `/publications?q=${encodeURIComponent(destName)}`
      router.push(url)
    } else if (level === 'institution') {
      router.push(`/publications?institution=${encodeURIComponent(destName)}`)
    }
  }, [level, router])

  const tooltip = ({ object }: any) => {
    if (!object?.destName) return null
    const isContinent = level === 'continent'
    const clickable = level === 'country' || level === 'institution'
    return {
      html: `
        <div style="font-weight:700;font-size:14px;margin-bottom:4px">${object.destName}</div>
        <div style="font-size:12px;opacity:0.9">
          ${object.publications.toLocaleString()} publication${object.publications !== 1 ? 's' : ''}
        </div>
        ${!isContinent && COUNTRY_TO_CONTINENT[object.destName]
          ? `<div style="font-size:11px;opacity:0.6;margin-top:2px">${COUNTRY_TO_CONTINENT[object.destName]}</div>`
          : ''}
        ${clickable ? `<div style="font-size:11px;opacity:0.5;margin-top:4px">Click to view publications →</div>` : ''}
      `,
      style: {
        backgroundColor: '#0f172a',
        color: 'white',
        padding: '10px 14px',
        borderRadius: '8px',
        border: '1px solid rgba(255,255,255,0.15)',
        boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
        fontSize: '13px',
        lineHeight: '1.5',
      },
    }
  }

  const overlayBase: React.CSSProperties = {
    background: 'rgba(15,23,42,0.85)',
    backdropFilter: 'blur(6px)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 8,
  }

  return (
    <div style={{ position: 'relative', height, borderRadius: 12, overflow: 'hidden' }}>

      {/* Top-left: level toggle + search */}
      <div style={{ position: 'absolute', top: 14, left: 14, zIndex: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>

        {/* Level buttons */}
        <div style={{ ...overlayBase, display: 'flex', gap: 6, padding: '6px 8px' }}>
          {(['country', 'continent', 'institution'] as const).map(l => (
            <button
              key={l}
              onClick={() => setLevel(l)}
              style={{
                padding: '5px 14px',
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 600,
                background: level === l ? '#3b82f6' : 'transparent',
                color: level === l ? 'white' : 'rgba(255,255,255,0.6)',
                transition: 'all 0.15s',
              }}
            >
              {l === 'country' ? '🗺 Country' : l === 'continent' ? '🌍 Continent' : '🏛 Institution'}
            </button>
          ))}
        </div>

        {/* Search dropdown */}
        <div style={{ ...overlayBase, display: 'flex', alignItems: 'center', padding: '4px 8px', gap: 6 }}>
          <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', flexShrink: 0 }}>🔍</span>
          <select
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: search ? 'white' : 'rgba(255,255,255,0.45)',
              fontSize: 12,
              width: 210,
              cursor: 'pointer',
              appearance: 'auto',
            }}
          >
            <option value="" style={{ background: '#0f172a' }}>
              All {level === 'institution' ? 'institutions' : level === 'continent' ? 'continents' : 'countries'}
            </option>
            {activeArcs.map(a => (
              <option key={a.destName} value={a.destName} style={{ background: '#0f172a' }}>
                {a.destName} ({a.publications})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Stats pill */}
      <div style={{ ...overlayBase, position: 'absolute', top: 14, right: 14, zIndex: 10, color: 'white', padding: '6px 14px', fontSize: 12 }}>
        {search
          ? `${filteredArcs.length} / ${activeArcs.length} ${level === 'continent' ? 'continents' : level === 'institution' ? 'institutions' : 'countries'}`
          : `${activeArcs.length} ${level === 'continent' ? 'continents' : level === 'institution' ? 'institutions' : 'countries'}`}
        {' · '}
        {filteredArcs.reduce((s, a) => s + a.publications, 0).toLocaleString()} collaborations
      </div>

      {/* Legend */}
      <div style={{ ...overlayBase, position: 'absolute', bottom: 32, right: 14, zIndex: 10, color: 'white', padding: '10px 14px', fontSize: 11, lineHeight: 1.8 }}>
        <div style={{ fontWeight: 700, marginBottom: 4 }}>Legend</div>
        <div>🔴 {homeName} (Home)</div>
        <div style={{ opacity: 0.75 }}>Arc width = publication count</div>
        {level !== 'continent' && <div style={{ opacity: 0.75 }}>Click to view publications</div>}
      </div>


      <DeckGL
        initialViewState={INITIAL_VIEW}
        controller={true}
        layers={layers}
        getTooltip={tooltip}
        getCursor={({ isHovering }) => isHovering ? 'pointer' : 'grab'}
        style={{ position: 'absolute', inset: 0 }}
      >
        <Map mapStyle={MAP_STYLE} />
      </DeckGL>
    </div>
  )
}
