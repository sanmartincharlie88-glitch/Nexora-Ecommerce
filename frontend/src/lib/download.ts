/** Saves a Blob through a temporary object URL (used for CSV exports). */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function isoDate(date: Date) {
  return date.toISOString().slice(0, 10)
}

export function daysAgo(days: number, from = new Date()) {
  const d = new Date(from)
  d.setDate(d.getDate() - days)
  return d
}
