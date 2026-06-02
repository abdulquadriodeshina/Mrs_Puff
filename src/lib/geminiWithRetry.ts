import { ai } from '@/lib/genkit'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GenerateOptions = Parameters<typeof ai.generate>[0]

// Wraps ai.generate with exponential backoff for 503/429 transient errors.
// Attempts: 1st immediate, then 3s, 6s, 12s before giving up.
export async function generateWithRetry(options: GenerateOptions, maxAttempts = 4): Promise<{ text: string }> {
  let lastError: unknown
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.generate(options)
    } catch (err) {
      lastError = err
      const msg = err instanceof Error ? err.message : String(err)
      const isTransient = msg.includes('503') || msg.includes('Service Unavailable') || msg.includes('429') || msg.includes('Too Many Requests')
      if (!isTransient || attempt === maxAttempts) throw err
      await new Promise((res) => setTimeout(res, 3000 * attempt))
    }
  }
  throw lastError
}
