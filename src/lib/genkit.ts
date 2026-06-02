import { genkit } from 'genkit'
import { googleAI } from '@genkit-ai/googleai'

export const ai = genkit({
  plugins: [
    googleAI({
      apiKey: process.env.GEMINI_KEY,
    }),
  ],
  model: googleAI.model('gemini-3.1-flash-lite'),
})
