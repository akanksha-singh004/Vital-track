
'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../hooks/use-auth';
import { Loader } from 'lucide-react';

export default function VerifyEmailPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isSignInLink, signInWithLink } = useAuth();
  const [error, setError] = useState('');

  useEffect(() => {
    const url = window.location.href;
    const email = window.localStorage.getItem('emailForSignIn');

    if (isSignInLink(url)) {
      if (!email) {
        setError('Could not verify email. The sign-in email was not found in this browser. Please try signing in again from the same device.');
        return;
      }

      signInWithLink(email, url)
        .then(() => {
          window.localStorage.removeItem('emailForSignIn');
          router.push('/');
        })
        .catch((err) => {
          console.error(err);
          setError('Failed to sign in. The link may have expired or already been used. Please try again.');
        });
    } else {
        setError('This is not a valid sign-in link.');
    }
  }, [isSignInLink, signInWithLink, router, searchParams]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4 text-center">
      {error ? (
        <div className="max-w-md">
          <h1 className="text-2xl font-bold text-destructive">Sign-in Failed</h1>
          <p className="mt-4 text-muted-foreground">{error}</p>
          <button onClick={() => router.push('/login')} className="mt-6">
            Return to Login
          </button>
        </div>
      ) : (
        <div>
          <Loader className="h-12 w-12 animate-spin text-primary" />
          <h1 className="mt-4 text-xl font-semibold">Verifying your email...</h1>
          <p className="text-muted-foreground">Please wait while we sign you in.</p>
        </div>
      )}
    </div>
  );
}
