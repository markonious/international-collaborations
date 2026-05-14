import React from 'react'
import Link from 'next/link'
import './styles.css'

export const metadata = {
  title: 'University of Münster — International Collaborations',
  description: 'Explore international research collaborations and publications from the University of Münster.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav className="nav">
          <div className="nav-inner">
            <Link href="/" className="nav-brand">
              🌐 WWU Münster · Research Collaborations
            </Link>
            <div className="nav-links">
              <Link href="/" className="nav-link">Overview</Link>
              <Link href="/publications" className="nav-link">Publications</Link>
              <Link href="/crawl" className="nav-link nav-link-crawl">+ Add Researcher</Link>
            </div>
          </div>
        </nav>
        <main className="main">{children}</main>
        <footer className="site-footer">
          <div className="container">
            <p>University of Münster · International Collaborations Portal · Data from OpenAlex</p>
          </div>
        </footer>
      </body>
    </html>
  )
}
