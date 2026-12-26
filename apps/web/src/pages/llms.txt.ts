import type { APIRoute } from 'astro'
import { projects } from '../data/projects'
import en from '../i18n/en.json'

export const GET: APIRoute = ({ site }) => {
  const base = (site?.toString() ?? 'https://juantapias.dev/').replace(/\/$/, '')

  const services = en.Works.services
    .map(s => `- ${s.label}: ${s.description}`)
    .join('\n')

  const projectLines = projects
    .map(p => {
      const t = p.translations.en
      return `- [${t.name}](${base}/en/projects/${p.slug}/): ${t.seo.description}`
    })
    .join('\n')

  const body = `# Tapias

> Tapias is a web design and development studio led by Juan Tapias. Services: web design and development, UI/UX design, branding, app design, design systems and social media management. Based in Colombia, working with brands and businesses in Latin America and worldwide, in Spanish and English.

## Pages
- [Home (EN)](${base}/en/)
- [Inicio (ES)](${base}/es/)
- [Free website consultation by video call (EN)](${base}/en/video-call/): 30 minutes on Google Meet, booked online
- [Asesoría web gratis por videollamada (ES)](${base}/es/videollamada/): 30 minutos por Google Meet, con reserva en línea
- [Privacy policy](${base}/en/privacy/)

## Services
${services}

## Projects
${projectLines}

## Contact
- Book a free video call: ${base}/en/video-call/
- Email: hola@juantapias.dev
- GitHub: https://github.com/juantapias
- Instagram: https://www.instagram.com/tapias.dev/
- TikTok: https://www.tiktok.com/@tapias.dev/
- LinkedIn: https://www.linkedin.com/in/juan-carlos-tapias-flores/
`
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
