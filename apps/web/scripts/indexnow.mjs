/**
 * Avisa a Bing, Yandex y otros buscadores compatibles con IndexNow (Google no participa)
 * de las URLs publicadas. Ejecutar DESPUÉS de desplegar: npm run indexnow
 * La clave es pública por diseño: demuestra que controlas el dominio.
 */
const HOST = 'juantapias.dev'
const KEY = '1d5c5bce6792cef2c042897ea3ecbf9f'

const text = async url => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url} → ${res.status}`)
  return res.text()
}

const keyLocation = `https://${HOST}/${KEY}.txt`
if ((await text(keyLocation)).trim() !== KEY) throw new Error('La clave publicada no coincide: ¿ya desplegaste?')

const xml = await text(`https://${HOST}/sitemap-0.xml`)
const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1])

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation, urlList }),
})
console.log(`IndexNow: ${res.status} (${urlList.length} URLs)`)
if (!res.ok) process.exit(1)
