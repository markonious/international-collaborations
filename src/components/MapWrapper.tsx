'use client'
import dynamic from 'next/dynamic'
import type { ArcData } from './CollaborationMap'

const CollaborationMap = dynamic(() => import('./CollaborationMap'), { ssr: false })

interface Props {
  arcs: ArcData[]
  institutionArcs?: ArcData[]
  homeCoords: [number, number]
  homeName: string
  height?: number
}

export default function MapWrapper(props: Props) {
  return <CollaborationMap {...props} />
}
