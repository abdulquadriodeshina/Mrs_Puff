'use client'

import { useState } from 'react'
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth'
import { useRouter } from 'next/navigation'
import { auth } from '@/lib/firebase'
import { upsertUser } from '@/actions/upsertUser'

export default function LoginPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function handleGoogleSignIn() {
    setLoading(true)
    setError(null)
    try {
      const provider = new GoogleAuthProvider()
      const result = await signInWithPopup(auth, provider)
      const token = await result.user.getIdToken()

      // Store session cookie — expires when Firebase token does (1 hour)
      document.cookie = `session=${token}; path=/; max-age=3600; SameSite=Lax`

      // Upsert user in background — don't block navigation on it
      upsertUser({
        uid: result.user.uid,
        display_name: result.user.displayName ?? '',
        email: result.user.email ?? '',
      }).catch(() => {})

      window.location.href = '/dashboard'
    } catch {
      setError('Sign-in failed — please try again.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-brand-dark flex items-center justify-center">
      <div className="w-full max-w-md px-8 py-12">

        <div className="mb-10">
          <p className="font-display text-xl font-bold text-white">AutoGrade AI</p>
          <p className="font-body text-xs text-brand-muted mt-1">by Cowry</p>
        </div>

        <h1 className="font-display text-3xl font-bold text-white mb-2">Sign in</h1>
        <p className="font-body text-base text-brand-subtle mb-8">
          Use your Cowry Google account to continue.
        </p>

        <button
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full flex items-center justify-center gap-3 bg-accent-lime text-brand-dark font-body font-semibold text-sm py-3 px-5 rounded-sm transition-all duration-150 hover:bg-accent-lime-hover hover:shadow-accent disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {loading ? (
            <>
              <span className="inline-block w-4 h-4 border-2 border-brand-dark border-t-transparent rounded-full animate-spin" />
              Signing in…
            </>
          ) : (
            <>
              <GoogleIcon />
              Sign in with Google
            </>
          )}
        </button>

        {error && (
          <p className="mt-4 font-body text-sm text-accent-red">{error}</p>
        )}

      </div>
    </div>
  )
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z" fill="#4285F4"/>
      <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z" fill="#34A853"/>
      <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z" fill="#FBBC05"/>
      <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z" fill="#EA4335"/>
    </svg>
  )
}
