export type TokenKind = 'plain' | 'keyword' | 'string' | 'comment' | 'number' | 'name'
export type Token = { kind: TokenKind; text: string }

const KEYWORDS = new Set(
  `False None True and as assert async await break class continue def del elif else
  except finally for from global if import in is lambda match nonlocal not or pass
  raise return try while with yield self cls`.split(/\s+/),
)

const PATTERN = new RegExp(
  [
    /(?<comment>#[^\n]*)/,
    /(?<string>[rbfuRBFU]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?))/,
    /(?<number>\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?\b)/,
    /(?<decorator>@[A-Za-z_][\w.]*)/,
    /(?<word>[A-Za-z_]\w*)/,
  ]
    .map((part) => part.source)
    .join('|'),
  'g',
)

/** Colours Python source for reading. Returns one token list per line. */
export function highlightPython(source: string): Token[][] {
  const lines: Token[][] = [[]]
  const push = (kind: TokenKind, text: string) => {
    text.split('\n').forEach((part, index) => {
      if (index > 0) lines.push([])
      if (!part) return
      const line = lines[lines.length - 1]!
      const last = line[line.length - 1]
      if (last?.kind === kind) last.text += part
      else line.push({ kind, text: part })
    })
  }

  let end = 0
  let previousWord = ''
  for (const match of source.matchAll(PATTERN)) {
    if (match.index > end) push('plain', source.slice(end, match.index))
    end = match.index + match[0].length
    const groups = match.groups ?? {}
    if (groups.comment) push('comment', match[0])
    else if (groups.string) push('string', match[0])
    else if (groups.number) push('number', match[0])
    else if (groups.decorator) push('name', match[0])
    else if (previousWord === 'def' || previousWord === 'class') push('name', match[0])
    else push(KEYWORDS.has(match[0]) ? 'keyword' : 'plain', match[0])
    previousWord = groups.word ?? ''
  }
  if (end < source.length) push('plain', source.slice(end))
  return lines
}
