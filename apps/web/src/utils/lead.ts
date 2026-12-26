/** Utilidades compartidas por los formularios de captación (/web/ y /videollamada/). */

/** Endpoint del admin que guarda el lead en el CRM (ver apps/admin/src/app/api/public/leads) */
export const LEADS_ENDPOINT: string =
  import.meta.env.PUBLIC_LEADS_ENDPOINT ?? 'https://admin.juantapias.dev/api/public/leads'

/** Horarios libres según Google Calendar (apps/admin/src/app/api/public/slots) */
export const SLOTS_ENDPOINT = LEADS_ENDPOINT.replace(/\/leads$/, '/slots')

export const track = (event: string, params: Record<string, unknown> = {}) => {
  const w = window as any
  if (typeof w.gtag === 'function') w.gtag('event', event, params)
  if (event === 'generate_lead' && typeof w.fbq === 'function') w.fbq('track', 'Lead', params)
}

/** Código corto legible (sin 0/O ni 1/I) que enlaza el chat de WhatsApp con el lead del CRM */
export const makeRef = () => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  return Array.from(bytes, b => alphabet[b % alphabet.length]).join('')
}

/**
 * Guarda el lead en el CRM sin bloquear WhatsApp. `text/plain` evita el preflight
 * CORS y `keepalive` asegura el envío aunque la página navegue a WhatsApp.
 * Si falla, el usuario no lo nota: el mensaje de WhatsApp lleva todos los datos.
 */
export const saveLead = (endpoint: string, payload: Record<string, unknown>) => {
  try {
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify(payload),
      keepalive: true,
      mode: 'cors',
      credentials: 'omit',
    }).catch(() => {})
  } catch {}
}

/** Guarda el origen del anuncio (UTMs, gclid, fbclid) al aterrizar, para adjuntarlo al lead */
export const captureSource = () => {
  try {
    const params = new URLSearchParams(window.location.search)
    const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid']
    const found = Object.fromEntries(keys.filter(k => params.get(k)).map(k => [k, params.get(k)!]))
    if (Object.keys(found).length) sessionStorage.setItem('lp-source', JSON.stringify(found))
  } catch {}
}

/** Origen guardado por `captureSource` */
export const readSource = (): Record<string, string> => {
  try {
    const raw = sessionStorage.getItem('lp-source')
    return raw ? (JSON.parse(raw) as Record<string, string>) : {}
  } catch {
    return {}
  }
}

/** Abre WhatsApp en otra pestaña; si el navegador la bloquea, navega en la misma */
export const openWhatsApp = (url: string) => {
  // Sin 'noopener' en los features: con él window.open devuelve siempre null
  // y no podríamos detectar si el navegador bloqueó la ventana.
  const win = window.open(url, '_blank')
  if (win) win.opener = null
  else window.location.href = url
}
