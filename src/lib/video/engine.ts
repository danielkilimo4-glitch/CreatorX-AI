/** Runs FFmpeg.wasm in a worker. The engine (about 33 MB) is loaded only when first needed. */
declare const __FFMPEG_BASE__: string[]

const WORKER = `
let core, lines = []
self.onmessage = async ({ data: m }) => {
  try {
    let result
    if (m.type === 'load') {
      // The engine script is bundled into this worker and its wasm fetch is answered from memory,
      // because a page opened from a file can't load blob URLs from inside a worker.
      const realFetch = self.fetch
      self.fetch = async () => new Response(m.wasm, { headers: { 'content-type': 'application/wasm' } })
      try { core = await createFFmpegCore({ mainScriptUrlOrBlob: 'core#' + btoa(JSON.stringify({ wasmURL: 'https://engine.invalid/core.wasm', workerURL: '' })) }) }
      finally { self.fetch = realFetch }
      core.setLogger(({ message }) => { lines.push(message); self.postMessage({ log: message }) })
    } else if (m.type === 'write') core.FS.writeFile(m.name, m.data)
    else if (m.type === 'read') result = core.FS.readFile(m.name)
    else if (m.type === 'remove') core.FS.unlink(m.name)
    else if (m.type === 'exec') {
      lines = []
      core.setTimeout(-1)
      core.exec(...m.args)
      result = { code: core.ret, log: lines.join('\\n') }
      core.reset()
    }
    self.postMessage({ id: m.id, result }, result instanceof Uint8Array ? [result.buffer] : [])
  } catch (e) { self.postMessage({ id: m.id, error: String(e && e.message || e) }) }
}`

export class Engine {
  private worker!: Worker
  private next = 0
  private waiting = new Map<number, { ok: (v: any) => void; fail: (e: Error) => void }>()
  onLog: (line: string) => void = () => {}

  private start(coreScript: string) {
    const url = URL.createObjectURL(new Blob([coreScript, '\n;', WORKER], { type: 'text/javascript' }))
    this.worker = new Worker(url)
    this.worker.onmessage = ({ data }) => {
      URL.revokeObjectURL(url)
      if (data.log !== undefined) return this.onLog(data.log)
      const w = this.waiting.get(data.id); this.waiting.delete(data.id)
      if (data.error) w?.fail(new Error(/memory|OOM/i.test(data.error) ? 'Not enough memory. Try shorter clips or 480p.' : `Video engine error: ${data.error}`))
      else w?.ok(data.result)
    }
    this.worker.onerror = () => this.abort(new Error('The video engine crashed, often from low memory. Try shorter clips or 480p.'))
  }
  private call<T>(msg: object, transfer: Transferable[] = []): Promise<T> {
    if (this.dead) return Promise.reject(new Error('Cancelled.'))
    const id = ++this.next
    return new Promise<T>((ok, fail) => { this.waiting.set(id, { ok, fail }); this.worker.postMessage({ ...msg, id }, transfer) })
  }
  async load(progress: (text: string) => void) {
    const get = async (name: string) => {
      for (const base of __FFMPEG_BASE__) {
        try {
          const res = await fetch(new URL(name, new URL(base, location.href)))
          if (res.ok) return await res.arrayBuffer()
        } catch { /* try the next source */ }
      }
      throw new Error('Couldn’t download the video engine. Check your internet connection and try again.')
    }
    progress('Downloading the video engine (about 33 MB, first use)…')
    const js = new TextDecoder().decode(await get('ffmpeg-core.js'))
    const wasm = await get('ffmpeg-core.wasm')
    if (this.dead) throw new Error('Cancelled.')
    progress('Starting the video engine…')
    this.start(js)
    await this.call({ type: 'load', wasm }, [wasm])
  }
  async write(name: string, blob: Blob) {
    const data = new Uint8Array(await blob.arrayBuffer())
    await this.call({ type: 'write', name, data }, [data.buffer])
  }
  read(name: string) { return this.call<Uint8Array<ArrayBuffer>>({ type: 'read', name }) }
  remove(name: string) { return this.call({ type: 'remove', name }).catch(() => {}) }
  exec(args: string[]) { return this.call<{ code: number; log: string }>({ type: 'exec', args }) }
  /** Run a command that must produce a non-empty file. */
  async make(args: string[], output: string) {
    const { code, log } = await this.exec(args)
    if (code !== 0) throw new Error('Processing failed: ' + (log.trim().split('\n').filter(l => !/^Aborted/.test(l)).pop() || `code ${code}`))
    return output
  }
  abort(reason = new Error('Cancelled.')) {
    this.worker?.terminate()
    this.waiting.forEach(w => w.fail(reason)); this.waiting.clear()
    this.dead = true
  }
  dead = false
}
