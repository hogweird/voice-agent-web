// Incremental sentence splitter for streamed text: push() chunks in, get complete sentences out.
// Abbreviations ("e.g. ", "Mr. ") will split wrong. whatever, it's going into a TTS anyway.
export function createSentenceSplitter(minLen = 12) {
  let buf = ''

  return {
    push(chunk: string): string[] {
      buf += chunk
      const out: string[] = []
      const re = /[.!?…]+["')\]]*\s+|\n+/g
      let last = 0
      let m: RegExpExecArray | null
      while ((m = re.exec(buf))) {
        const end = m.index + m[0].length
        const s = buf.slice(last, end).trim()
        // glue tiny fragments ("Hi.", "Sure.") to the next sentence, one-word utterances sound choppy
        if (s.length < minLen) continue
        out.push(s)
        last = end
      }
      buf = buf.slice(last)
      return out
    },
    flush(): string[] {
      const s = buf.trim()
      buf = ''
      return s ? [s] : []
    },
  }
}

export type SentenceSplitter = ReturnType<typeof createSentenceSplitter>
