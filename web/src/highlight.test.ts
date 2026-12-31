import { describe, expect, it } from 'vitest'
import { highlightPython } from './highlight'

const text = (source: string) =>
  highlightPython(source)
    .map((line) => line.map((token) => token.text).join(''))
    .join('\n')

describe('highlightPython', () => {
  it('never changes the source text', () => {
    const source = `@app.get("/x")\nasync def go(a: int = 1_000) -> str:\n    """Doc\n\n    # not a comment\n    """\n    return f'{a}' # done\n\nx = "open\ny = 2`
    expect(text(source)).toBe(source)
  })

  it('keeps a docstring as one kind across lines', () => {
    const lines = highlightPython('"""one\n# two\n"""\nx = 1')
    expect(lines).toHaveLength(4)
    expect(lines[1]).toEqual([{ kind: 'string', text: '# two' }])
  })

  it('marks keywords, defined names and comments', () => {
    const [line] = highlightPython('def load(): # hi')
    expect(line?.map((token) => token.kind)).toEqual([
      'keyword',
      'plain',
      'name',
      'plain',
      'comment',
    ])
  })
})
