import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './journey.css'
import favicon from '../public/favicon.svg?raw'
import App from './App.jsx'

// SVG images render in separate documents, so pass them the resolved theme colors.
const root = document.documentElement
const theme = getComputedStyle(root)
const themeColor = (name) => theme.getPropertyValue(name).trim()
const svgUrl = (svg) => `data:image/svg+xml,${encodeURIComponent(svg)}`
const chevron = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="${themeColor('--text')}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5.25 7 9.25l4-4"/></svg>`
root.style.setProperty('--select-chevron', `url("${svgUrl(chevron)}")`)

const faviconLink = document.querySelector('link[rel="icon"]')
if (faviconLink) {
  const colors = ['--peach-50', '--peach-200', '--brand-600']
  const svgTheme = [`color:${themeColor('--brand-500')}`, ...colors.map((name) => `${name}:${themeColor(name)}`)].join(';')
  faviconLink.href = svgUrl(favicon.replace('<svg ', `<svg style="${svgTheme}" `))
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
