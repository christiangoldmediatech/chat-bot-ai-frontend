import MarkdownIt from 'markdown-it'

const renderer = new MarkdownIt({ html: false, breaks: true, linkify: true })

const defaultLinkOpen =
  renderer.renderer.rules.link_open ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))

renderer.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  tokens[idx].attrSet('target', '_blank')
  tokens[idx].attrSet('rel', 'noopener noreferrer')
  return defaultLinkOpen(tokens, idx, options, env, self)
}

export function renderMarkdown(source: string): string {
  return renderer.render(source)
}

export function isMarkdownFile(fileType: string, fileName: string): boolean {
  return /^(md|markdown)$/i.test(fileType) || /markdown/i.test(fileType) || /\.(md|markdown)$/i.test(fileName)
}
