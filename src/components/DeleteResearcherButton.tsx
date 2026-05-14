'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface Props {
  slug: string
  name: string
}

export default function DeleteResearcherButton({ slug, name }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleDelete(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (!confirm(`Remove ${name} from the list?\n\nThis will delete their data file and cannot be undone.`)) return
    setLoading(true)
    const res = await fetch(`/api/researchers/${slug}`, { method: 'DELETE' })
    if (res.ok) {
      router.refresh()
    } else {
      alert('Failed to delete researcher.')
      setLoading(false)
    }
  }

  return (
    <button
      onClick={handleDelete}
      disabled={loading}
      className="delete-researcher-btn"
      title={`Remove ${name}`}
      aria-label={`Remove ${name}`}
    >
      {loading ? '…' : '×'}
    </button>
  )
}
