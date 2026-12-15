/** Guarda no navegador. Se ele bloquear, o app segue funcionando sem lembrar. */
export function lembrar<T>(chave: string, padrao: T): T {
  try { const v = localStorage.getItem('etq:' + chave); return v ? JSON.parse(v) : padrao } catch { return padrao }
}
export function guardar(chave: string, v: unknown) {
  try { localStorage.setItem('etq:' + chave, JSON.stringify(v)) } catch { /* sem espaço ou bloqueado */ }
}

/** Lê .txt em UTF-8 ou no padrão antigo do Windows, e mostra o STX invisível. */
export async function lerArquivo(f: File) {
  const b = new Uint8Array(await f.arrayBuffer())
  let t: string
  try { t = new TextDecoder('utf-8', { fatal: true }).decode(b) } catch { t = new TextDecoder('windows-1252').decode(b) }
  return t.replace(/\r\n?/g, '\n').replace(/\x02/g, '<STX>').replace(/\x01/g, '<SOH>')
}

export async function salvarImagem(cv: HTMLCanvasElement, nome: string) {
  const blob = await new Promise<Blob | null>(r => cv.toBlob(r, 'image/png'))
  if (!blob) return
  const claude = (window as any).claude // só existe quando abre dentro do Claude
  if (claude?.use) {
    const d = await claude.use('downloads')
    if (d) { await d.save({ filename: nome, data: blob }); return }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = nome; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
