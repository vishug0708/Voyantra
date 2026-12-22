// Import once before rendering React. Only failed card images on these two routes are handled.
const aliases = [
  ['alleppey', /\b(alleppey|alappuzha|kerala backwaters)\b/],
  ['maldives', /\b(maldives|male)\b/],
  ['switzerland', /\b(switzerland|interlaken|swiss alpine)\b/],
  ['jaipur', /\bjaipur\b/],
  ['kashmir', /\bkashmir\b/]
]

export function cardImage(label, original) {
  const text = String(label ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[_-]/g,' ')
  const hit = aliases.find(([, pattern]) => pattern.test(text))
  return hit ? '/images/voyantra/card-fix/' + hit[0] + '.webp' : original
}

function recover(img) {
  if (!(img instanceof HTMLImageElement) || !/^\/(destinations|tour-packages)\/?$/.test(location.pathname)) return
  const next = cardImage(img.alt, cardImage(img.getAttribute('src')?.split(/[?#]/)[0]))
  if (!next || img.src === new URL(next, location.origin).href) return
  img.removeAttribute('srcset')
  img.src = next
}

if (typeof document !== 'undefined') {
  const onError = event => recover(event.target)
  document.addEventListener('error', onError, true)
  for (const img of document.images) if (img.complete && !img.naturalWidth) recover(img)
  if (import.meta.hot) import.meta.hot.dispose(() => document.removeEventListener('error', onError, true))
}
