'use client'
import { useState, useRef } from 'react'
import Link from 'next/link'
import React from 'react'

export default function CrawlPage() {
  const [name, setName] = useState('')
  const [openAlexId, setOpenAlexId] = useState('')
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'running' | 'done' | 'error'>('idle')
  const [log, setLog] = useState<string[]>([])
  const [doneSlug, setDoneSlug] = useState('')
  const logRef = useRef<HTMLDivElement>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || !openAlexId.trim()) return

    setStatus('running')
    setLog([`Starting crawl for "${name}" (${openAlexId})…`, ''])
    setDoneSlug('')

    try {
      const res = await fetch('/api/crawl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), openAlexId: openAlexId.trim(), email: email.trim() }),
      })

      if (!res.body) throw new Error('No response stream')

      const reader = res.body.getReader()
      const decoder = new TextDecoder()

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const text = decoder.decode(value)
        const lines = text.split('\n').filter(l => l.trim())

        for (const line of lines) {
          if (line.startsWith('DONE:')) {
            const slug = line.replace('DONE:', '').trim().replace(/ /g, '-')
            setDoneSlug(slug)
          } else {
            setLog(prev => [...prev, line])
          }
        }

        // Auto-scroll log
        if (logRef.current) {
          logRef.current.scrollTop = logRef.current.scrollHeight
        }
      }

      setStatus('done')
    } catch (err: any) {
      setLog(prev => [...prev, `❌ Error: ${err.message}`])
      setStatus('error')
    }
  }

  return (
    <div>
      <section className="page-hero">
        <div className="container">
          <h1>Add a Researcher</h1>
          <p>Crawl all publications for a researcher from OpenAlex and add them to the portal</p>
        </div>
      </section>

      <section className="section">
        <div className="container" style={{ maxWidth: 640 }}>

          {/* How to find OpenAlex ID */}
          <div className="info-box">
            <strong>How to find the OpenAlex Author ID:</strong>
            <ol style={{ margin: '8px 0 0', paddingLeft: 20, lineHeight: 2 }}>
              <li>Go to <a href="https://openalex.org/authors" target="_blank" rel="noopener noreferrer">openalex.org/authors</a></li>
              <li>Search the researcher's name</li>
              <li>Click on their profile</li>
              <li>Copy the ID from the URL — it looks like <code>A5017167322</code></li>
            </ol>
          </div>

          <form onSubmit={handleSubmit} className="crawl-form">
            <div className="form-group">
              <label htmlFor="pi-name">Researcher Full Name *</label>
              <input
                id="pi-name"
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. Frank Glorius"
                className="form-input"
                required
                disabled={status === 'running'}
              />
            </div>

            <div className="form-group">
              <label htmlFor="pi-id">
                OpenAlex Author ID *
              </label>
              <input
                id="pi-id"
                type="text"
                value={openAlexId}
                onChange={e => setOpenAlexId(e.target.value)}
                placeholder="e.g. A5017167322"
                className="form-input"
                required
                disabled={status === 'running'}
              />
            </div>

            <div className="form-group">
              <label htmlFor="pi-email">
                Your Email <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional — improves API rate limits)</span>
              </label>
              <input
                id="pi-email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="your@email.com"
                className="form-input"
                disabled={status === 'running'}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={status === 'running' || !name.trim() || !openAlexId.trim()}
              style={{ width: '100%', padding: '12px' }}
            >
              {status === 'running' ? '⏳ Crawling… this may take a minute' : '🔍 Crawl Publications'}
            </button>
          </form>

          {/* Progress log */}
          {log.length > 0 && (
            <div className="crawl-log-wrap">
              <div className="crawl-log" ref={logRef}>
                {log.map((line, i) => (
                  <div key={i} className={
                    line.startsWith('✓') ? 'log-line log-success' :
                    line.startsWith('❌') || line.startsWith('Error') ? 'log-line log-error' :
                    'log-line'
                  }>
                    {line || ' '}
                  </div>
                ))}
                {status === 'running' && (
                  <div className="log-line log-running">● Running…</div>
                )}
              </div>

              {status === 'done' && doneSlug && (
                <div className="crawl-done">
                  <span>✅ Crawl complete!</span>
                  <Link href={`/researchers/${doneSlug}`} className="btn btn-primary">
                    View {name}'s Profile →
                  </Link>
                </div>
              )}

              {status === 'error' && (
                <div className="crawl-error">
                  ❌ Something went wrong. Check that Python is installed and the OpenAlex ID is correct.
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
