'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { User } from '@supabase/supabase-js';

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user);
      setLoading(false);
      if (user) {
        fetch('/api/admin/check')
          .then((r) => (r.ok ? r.json() : { isAdmin: false }))
          .then((d) => setIsAdmin(!!d.isAdmin))
          .catch(() => {});
      }
    });
  }, []);

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  }

  async function deleteAccount() {
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch('/api/account/delete', { method: 'POST' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not delete your account. Please try again.');
      }
      // Clear any client-side session, then leave.
      const supabase = createClient();
      await supabase.auth.signOut().catch(() => {});
      router.push('/');
      router.refresh();
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'Something went wrong.');
      setDeleting(false);
    }
  }

  const name = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Guest';
  const initial = name.charAt(0).toUpperCase();
  const isOwner = user?.user_metadata?.role === 'owner';

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 rounded-full border-2 border-turquoise border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="px-5 py-10 max-w-md mx-auto text-center">
        <div className="app-badge w-16 h-16 rounded-2xl mx-auto mb-5">
          <span className="font-serif font-bold italic text-3xl text-[#06201C]">T</span>
        </div>
        <h1 className="text-2xl font-bold text-white mb-2">Join Tble It</h1>
        <p className="text-text-lo mb-8">
          Sign in to write receipt-verified reviews and track your visits.
        </p>
        <Link href="/auth/signin" className="btn-primary w-full py-3.5 mb-3">Log In</Link>
        <Link href="/auth/signup" className="btn-ghost w-full py-3.5">Create Account</Link>
      </div>
    );
  }

  return (
    <div className="px-5 py-6 max-w-md mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <div className={`w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold text-[#04110F] ${isOwner ? 'bg-gold' : 'bg-turquoise'}`}>
          {initial}
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-white truncate">{name}</h1>
          <p className="text-text-lo text-sm truncate">{user.email}</p>
          {isOwner && (
            <span className="inline-block mt-1 text-xs px-2 py-0.5 bg-gold/15 text-gold rounded-full font-semibold">
              Business Owner
            </span>
          )}
        </div>
      </div>

      <div className="glass-card divide-y divide-[var(--hairline)] overflow-hidden">
        {isAdmin && <Row href="/admin" label="All Users (Admin)" />}
        {isAdmin && <Row href="/admin/submissions" label="Place Submissions (Admin)" />}
        {isOwner && <Row href="/dashboard" label="Owner Dashboard" />}
        <Row href="/settings" label="Settings" />
        <Row href="/search" label="Find a place to review" />
        <Row href="/map" label="Explore the map" />
        <Row href="/privacy" label="Privacy Policy" />
      </div>

      <button onClick={signOut} className="btn-ghost w-full py-3.5 mt-6 text-pink">
        Sign Out
      </button>

      <div className="mt-8 pt-6 border-t border-[var(--hairline)]">
        <button
          onClick={() => {
            setDeleteError(null);
            setShowDelete(true);
          }}
          className="w-full py-3 text-sm text-text-lo hover:text-pink transition-colors"
        >
          Delete Account
        </button>
      </div>

      {showDelete && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 px-4 pb-6 sm:pb-0">
          <div className="glass-card w-full max-w-sm p-6 rounded-2xl">
            <h2 className="text-lg font-bold text-white mb-2">Delete your account?</h2>
            <p className="text-sm text-text-lo mb-4">
              This permanently deletes your Tble It account and all of your data — your reviews,
              ratings, comments, and place submissions. This cannot be undone.
            </p>
            {deleteError && (
              <p className="text-sm text-pink mb-4">{deleteError}</p>
            )}
            <div className="flex flex-col gap-2">
              <button
                onClick={deleteAccount}
                disabled={deleting}
                className="w-full py-3.5 rounded-xl bg-pink text-white font-semibold disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {deleting && (
                  <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                )}
                {deleting ? 'Deleting…' : 'Yes, delete my account'}
              </button>
              <button
                onClick={() => setShowDelete(false)}
                disabled={deleting}
                className="btn-ghost w-full py-3.5"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="flex items-center justify-between px-5 py-4 active:bg-white/5 transition-colors">
      <span className="text-white font-medium">{label}</span>
      <svg className="w-5 h-5 text-text-dim" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
      </svg>
    </Link>
  );
}
