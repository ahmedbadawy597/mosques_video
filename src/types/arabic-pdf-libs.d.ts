declare module 'arabic-persian-reshaper' {
  const reshaper: {
    ArabicShaper: {
      convertArabic: (text: string) => string
      convertArabicBack: (text: string) => string
    }
    PersianShaper: {
      convertArabic: (text: string) => string
      convertArabicBack: (text: string) => string
    }
  }
  export default reshaper
}

declare module 'bidi-js' {
  interface EmbeddingLevels {
    levels: Uint8Array
    paragraphs: Array<{ start: number; end: number; level: number }>
  }

  interface Bidi {
    getEmbeddingLevels: (
      string: string,
      characterTypes?: unknown,
    ) => EmbeddingLevels
    getReorderedString: (
      string: string,
      embedLevels: EmbeddingLevels,
      start?: number | null,
      end?: number | null,
    ) => string
  }

  export default function bidiFactory(): Bidi
}
