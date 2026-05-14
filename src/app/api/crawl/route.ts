import { NextRequest } from 'next/server'
import { spawn } from 'child_process'
import path from 'path'

export async function POST(req: NextRequest) {
  const { name, openAlexId, email } = await req.json()

  if (!name || !openAlexId) {
    return new Response('Missing name or openAlexId', { status: 400 })
  }

  const scriptPath = path.join(process.cwd(), 'scripts', 'openalex_crawler.py')
  const args = ['--name', name, '--id', openAlexId]
  if (email) args.push('--email', email)

  // Try python3 first, fall back to python
  const pythonCmd = process.platform === 'win32' ? 'python' : 'python3'

  const encoder = new TextEncoder()
  const stream = new TransformStream<Uint8Array, Uint8Array>()
  const writer = stream.writable.getWriter()

  const child = spawn(pythonCmd, [scriptPath, ...args], {
    cwd: process.cwd(),
    env: { ...process.env },
  })

  const write = async (text: string) => {
    try { await writer.write(encoder.encode(text)) } catch { /* stream closed */ }
  }

  child.stdout.on('data', async (data: Buffer) => {
    await write(data.toString())
  })

  child.stderr.on('data', async (data: Buffer) => {
    await write(`[stderr] ${data.toString()}`)
  })

  child.on('close', async (code: number) => {
    if (code !== 0) await write(`\n❌ Process exited with code ${code}`)
    try { await writer.close() } catch { /* already closed */ }
  })

  child.on('error', async (err: Error) => {
    await write(`\n❌ Failed to start crawler: ${err.message}\n`)
    await write('Make sure Python is installed and accessible.\n')
    try { await writer.close() } catch { /* already closed */ }
  })

  return new Response(stream.readable, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Transfer-Encoding': 'chunked',
      'Cache-Control': 'no-cache',
      'X-Accel-Buffering': 'no',
    },
  })
}
