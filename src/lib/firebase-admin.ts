import { initializeApp, getApps, cert } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

const app =
  getApps().length === 0
    ? initializeApp({
        credential: cert({
          projectId:   process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
          privateKey:  process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n'),
        }),
      })
    : getApps()[0]

// Replace 'YOUR_DATABASE_ID' with the Firestore database name from Firebase Console
export const adminDb = getFirestore(app, 'ai-studio-untitled-eef205c4-cfdb-4ee2-8a43-ecfd8c64dfc0')
