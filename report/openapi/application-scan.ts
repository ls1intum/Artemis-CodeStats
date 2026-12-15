/** Read the literal application branch only. Unknown Gradle expressions must stay unknown. */
export function applicationScan(text: string) {
  // Keep path globs such as /api/quiz/*/start intact. Preserve line numbers.
  const clean = text.replace(
    /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    (token) => (token.startsWith('/') ? token.replace(/[^\n]/g, ' ') : token),
  )
  const property = '"-Dspringdoc.packages-to-scan='
  if (clean.split(property).length !== 2) return
  const literal =
    /"-Dspringdoc\.packages-to-scan=([\w.,]*)"(?:\s*\+\s*\(\s*openApiGroup\s*\?\s*"[\w.,]+"\s*:\s*"([\w.,]+)"\s*\))?\s*(?=,|\])/.exec(
      clean,
    )
  if (!literal) return
  if (literal[1] && literal[2]) return
  const packages = (literal[2] ?? literal[1]).split(',')
  if (!packages.every((p) => /^[a-zA-Z_]\w*(?:\.[a-zA-Z_]\w*)+$/.test(p)))
    return
  const exclusions =
    /"-Dspringdoc\.paths-to-exclude=([a-zA-Z0-9_*/,.-]+)"\s*(?=,|\])/.exec(
      clean,
    )
  if (
    clean.includes('"-Dspringdoc.paths-to-exclude=') &&
    (!exclusions || clean.split('"-Dspringdoc.paths-to-exclude=').length !== 2)
  )
    return
  return {
    packages,
    exclusions: exclusions?.[1].split(',') ?? [],
    line: clean.slice(0, literal.index).split('\n').length,
  }
}
