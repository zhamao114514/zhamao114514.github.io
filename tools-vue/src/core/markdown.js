import DOMPurify from 'dompurify'
import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import cpp from 'highlight.js/lib/languages/cpp'
import csharp from 'highlight.js/lib/languages/csharp'
import css from 'highlight.js/lib/languages/css'
import diff from 'highlight.js/lib/languages/diff'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import markdownLanguage from 'highlight.js/lib/languages/markdown'
import plaintext from 'highlight.js/lib/languages/plaintext'
import python from 'highlight.js/lib/languages/python'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'
import MarkdownIt from 'markdown-it'
import taskLists from 'markdown-it-task-lists'
import { IMAGE_REF_PREFIX } from './article.js'

for (const [name, language] of [
  ['bash', bash],
  ['cpp', cpp],
  ['csharp', csharp],
  ['css', css],
  ['diff', diff],
  ['java', java],
  ['javascript', javascript],
  ['json', json],
  ['markdown', markdownLanguage],
  ['plaintext', plaintext],
  ['python', python],
  ['sql', sql],
  ['typescript', typescript],
  ['xml', xml],
  ['yaml', yaml],
]) {
  hljs.registerLanguage(name, language)
}

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: false,
  breaks: false,
  highlight(code, language) {
    const safeLanguage = typeof language === 'string' ? language.trim() : ''
    if (safeLanguage && hljs.getLanguage(safeLanguage)) {
      try {
        const highlighted = hljs.highlight(code, {
          language: safeLanguage,
          ignoreIllegals: true,
        }).value
        return `<pre><code class="hljs language-${md.utils.escapeHtml(safeLanguage)}">${highlighted}</code></pre>`
      } catch {
        // Fall through to the escaped plain-text representation.
      }
    }
    return `<pre><code class="hljs">${md.utils.escapeHtml(code)}</code></pre>`
  },
})

md.use(taskLists, { enabled: true, label: false })

const SOURCE_MAPPED_TOKENS = new Set([
  'paragraph_open',
  'heading_open',
  'blockquote_open',
  'bullet_list_open',
  'ordered_list_open',
  'list_item_open',
  'table_open',
  'fence',
  'code_block',
  'hr',
])

function sourceAttributes(token) {
  if (!Array.isArray(token.map)) return ''
  return ` source-start="${token.map[0]}" source-end="${token.map[1]}"`
}

// The article title already occupies <h1>. Normalize Markdown/HTML h1 into h2
// so exported article bodies keep one clear heading hierarchy.
md.renderer.rules.heading_open = (tokens, index) => {
  const token = tokens[index]
  const tag = token.tag === 'h1' ? 'h2' : token.tag
  return `<${tag}${sourceAttributes(token)}>`
}
md.renderer.rules.heading_close = (tokens, index) => {
  const tag = tokens[index].tag === 'h1' ? 'h2' : tokens[index].tag
  return `</${tag}>\n`
}
md.renderer.rules.table_open = (tokens, index) => (
  `<div class="table-wrap"${sourceAttributes(tokens[index])}><table>\n`
)
md.renderer.rules.table_close = () => '</table></div>\n'
md.renderer.rules.fence = (tokens, index, options) => {
  const token = tokens[index]
  const language = token.info ? token.info.trim().split(/\s+/g)[0] : ''
  const highlighted = options.highlight(token.content, language)
  return highlighted.replace('<pre', `<pre${sourceAttributes(token)}`)
}
md.renderer.rules.code_block = (tokens, index) => {
  const token = tokens[index]
  return `<pre${sourceAttributes(token)}><code class="hljs">${md.utils.escapeHtml(token.content)}</code></pre>\n`
}

const ALLOWED_TAGS = [
  'a', 'abbr', 'b', 'blockquote', 'br', 'caption', 'cite', 'code', 'col', 'colgroup',
  'dd', 'del', 'details', 'dfn', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'input', 'ins', 'kbd', 'li',
  'mark', 'ol', 'p', 'pre', 'q', 's', 'samp', 'section', 'small', 'span', 'strong',
  'sub', 'summary', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'time',
  'tr', 'u', 'ul', 'var',
]

const ALLOWED_ATTR = [
  'align', 'alt', 'checked', 'class', 'colspan', 'disabled', 'height', 'href', 'id',
  'lang', 'loading', 'local-src', 'open', 'rel', 'rowspan', 'source-end', 'source-start',
  'start', 'title', 'type', 'width',
]

const SANITIZE_OPTIONS = {
  ALLOWED_TAGS,
  ALLOWED_ATTR,
  ALLOW_DATA_ATTR: false,
}

const CJK_CHAR = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g

function collectText(root) {
  const parts = []
  const walker = root.ownerDocument.createTreeWalker(root, 4) // NodeFilter.SHOW_TEXT
  let node
  while ((node = walker.nextNode())) {
    const value = node.nodeValue?.trim()
    if (value) parts.push(value)
  }
  return parts.join(' ')
}

export function getTextStats(text) {
  const cjkCount = (text.match(CJK_CHAR) || []).length
  const latinText = text.replace(CJK_CHAR, ' ')
  const latinCount = (latinText.match(/[A-Za-z0-9_]+(?:['’-][A-Za-z0-9_]+)*/g) || []).length
  const words = cjkCount + latinCount
  return {
    words,
    minutes: words === 0 ? 0 : Math.max(1, Math.ceil(words / 300)),
  }
}

export function imageRefFromSource(src) {
  if (typeof src !== 'string' || !src.startsWith(IMAGE_REF_PREFIX)) return null
  const name = src.slice(IMAGE_REF_PREFIX.length)
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) || name.includes('..')) return null
  return name
}

/**
 * Move image src values into an inert attribute before DOMPurify parses them.
 * Otherwise the browser starts fetching Markdown's raw image paths (and even
 * remote images while exporting) before we can rewrite or remove them.
 */
function protectImageSources(html) {
  return html.replace(/<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi, (tag) => {
    // Never trust a user-supplied copy of our internal attributes.
    let protectedTag = tag.replace(
      /\s(?:local-src|final-src)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi,
      '',
    )
    let encodedSrc = null
    protectedTag = protectedTag.replace(
      /\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i,
      (_match, doubleQuoted, singleQuoted, unquoted) => {
        const raw = doubleQuoted ?? singleQuoted ?? unquoted ?? ''
        encodedSrc = raw
          .replace(/&(?!(?:[a-zA-Z][a-zA-Z0-9]+|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;')
          .replace(/"/g, '&quot;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
        return ''
      },
    )
    if (encodedSrc === null) return protectedTag
    return protectedTag.replace(/\s*\/?>\s*$/, (closing) => ` local-src="${encodedSrc}"${closing}`)
  })
}

function isSafeImageSource(src) {
  if (!src || /[\u0000-\u001f\u007f]/.test(src)) return false
  const scheme = src.trim().match(/^([a-z][a-z0-9+.-]*):/i)
  if (scheme) return scheme[1].toLowerCase() === 'http' || scheme[1].toLowerCase() === 'https'
  return true
}

/**
 * Render Markdown into a safe HTML fragment.
 *
 * - preview: managed images resolve through assetUrls (object URLs).
 * - embed: managed images resolve through assetDataUrls (Base64 data URIs).
 * - omit: every image is removed, leaving only the surrounding text.
 * - export: managed images resolve to ./<assetDirectory>/<name> beside the HTML.
 * - source: keep the original images/<name> references.
 */
export function renderMarkdown(source, options = {}) {
  const {
    mode = 'preview',
    assetUrls = new Map(),
    assetDataUrls = new Map(),
    assetDirectory = 'markdown-document.assets',
  } = options
  const normalized = typeof source === 'string' ? source.replace(/\r\n?/g, '\n') : ''
  const env = {}
  const tokens = md.parse(normalized, env)
  for (const token of tokens) {
    if (token.map && SOURCE_MAPPED_TOKENS.has(token.type)) {
      token.attrSet('source-start', String(token.map[0]))
      token.attrSet('source-end', String(token.map[1]))
    }
  }
  const rawHtml = protectImageSources(md.renderer.render(tokens, md.options, env))
  const cleanHtml = DOMPurify.sanitize(rawHtml, SANITIZE_OPTIONS)
  const container = document.createElement('div')
  container.innerHTML = cleanHtml

  // Raw HTML headings are sanitized too; normalize them after sanitization.
  for (const heading of Array.from(container.querySelectorAll('h1'))) {
    const replacement = document.createElement('h2')
    for (const attribute of Array.from(heading.attributes)) {
      replacement.setAttribute(attribute.name, attribute.value)
    }
    replacement.append(...heading.childNodes)
    heading.replaceWith(replacement)
  }

  const missingImages = []
  const usedAssets = new Set()

  for (const image of Array.from(container.querySelectorAll('img'))) {
    if (mode === 'omit') {
      image.remove()
      continue
    }
    const src = image.getAttribute('local-src') || ''
    image.removeAttribute('local-src')
    if (!src) {
      image.remove()
      continue
    }
    const name = imageRefFromSource(src)
    if (!name) {
      if (!isSafeImageSource(src)) {
        image.remove()
        continue
      }
      // Remote images and plain relative URLs keep their authored source.
      image.setAttribute('final-src', src)
      if (/^(?:https?:)?\/\//i.test(src)) {
        image.setAttribute('loading', 'lazy')
        image.setAttribute('referrerpolicy', 'no-referrer')
      }
      continue
    }

    if (mode === 'preview') {
      const objectUrl = assetUrls.get?.(name)
      if (objectUrl) {
        image.setAttribute('final-src', objectUrl)
        usedAssets.add(name)
      } else {
        const placeholder = document.createElement('span')
        placeholder.className = 'missing-image'
        placeholder.textContent = `图片未载入：${name}`
        image.replaceWith(placeholder)
        missingImages.push(name)
      }
    } else if (mode === 'export') {
      if (!assetUrls.has?.(name)) missingImages.push(name)
      usedAssets.add(name)
      image.setAttribute('final-src', `./${assetDirectory}/${encodeURIComponent(name)}`)
      image.setAttribute('loading', 'lazy')
    } else if (mode === 'embed') {
      const dataUrl = assetDataUrls.get?.(name)
      if (dataUrl) {
        image.setAttribute('final-src', dataUrl)
        usedAssets.add(name)
      } else {
        missingImages.push(name)
        image.remove()
      }
    } else {
      image.setAttribute('final-src', src)
    }
  }

  if (mode === 'omit') {
    for (const element of Array.from(container.querySelectorAll('p, figure, a'))) {
      if (!element.textContent.trim() && !element.querySelector('img, input, br, hr, table, pre, blockquote')) {
        element.remove()
      }
    }
  }

  for (const input of Array.from(container.querySelectorAll('input'))) {
    if (input.getAttribute('type') !== 'checkbox') input.remove()
  }

  for (const anchor of Array.from(container.querySelectorAll('a'))) {
    const href = anchor.getAttribute('href') || ''
    if (/^https?:\/\//i.test(href)) {
      anchor.setAttribute('target', '_blank')
      anchor.setAttribute('rel', 'noopener noreferrer')
    }
  }

  // Source-line anchors are only for the live preview; exports stay clean.
  if (mode !== 'preview') {
    for (const element of Array.from(container.querySelectorAll('[source-start], [source-end]'))) {
      element.removeAttribute('source-start')
      element.removeAttribute('source-end')
    }
  }

  const plainText = collectText(container)
  // Materialize src only in the final HTML string. Setting image.src on the
  // detached DOM above would itself start a network request in Chrome.
  const html = container.innerHTML.replace(/<img\b[^>]*>/gi, (tag) => (
    tag.replace(/\sfinal-src="([^"]*)"/i, (_match, url) => ` src="${url}"`)
  ))
  return {
    html,
    plainText,
    stats: getTextStats(plainText),
    missingImages: [...new Set(missingImages)],
    usedAssets: [...usedAssets],
  }
}
