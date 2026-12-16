'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Submission = {
  id: string;
  name: string;
  category: string;
  description: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  phone: string | null;
  website: string | null;
  submitter_name: string | null;
  submitter_email: string | null;
  created_at: string;
  review_text: string | null;
  review_overall_rating: number | null;
  review_verification_status: 'unverified' | 'pending' | 'verified' | null;
  review_verification_confidence: number | null;
  receipt_url: string | null;
  receipt_total: number | null;
  receipt_dated_on: string | null;
};

const VERIFY_BADGE: Record<string, { label: string; cls: string }> = {
  verified: { label: '✓ AI verified', cls: 'bg-turquoise/15 text-turquoise' },
  pending: { label: '⏳ Needs manual check', cls: 'bg-gold/15 text-gold' },
  unverified: { label: '✕ Not verified', cls: 'bg-white/10 text-text-dim' },
};

export default function AdminSubmissionsPage() {
  const [subs, setSubs] = useState<Submission[]>([]);
  const [status, setStatus] = useState<'loading' | 'ok' | 'forbidden' | 'error'>('loading');
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string>('');

  function load() {
    fetch('/api/admin/submissions')
      .then(async (r) => {
        if (r.status === 403) return setStatus('forbidden');
        if (!r.ok) return setStatus('error');
        const d = await r.json();
        setSubs(d.submissions || []);
        setStatus('ok');
      })
      .catch(() => setStatus('error'));
  }

  useEffect(load, []);

  async function act(id: string, action: 'approve' | 'reject') {
    setBusy(id);
    setNote('');
    try {
      const r = await fetch('/api/admin/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action }),
      });
      const d = await r.json();
      if (!r.ok) {
        setNote(d.error || 'Something went wrong.');
      } else {
        setSubs((prev) => prev.filter((s) => s.id !== id));
        if (action === 'approve') {
          const loc = d.geocoded ? ' (with map location)' : ' (no map pin — address not auto-located)';
          const rev = d.reviewPublished ? ' Their review is now live.' : '';
          setNote(`Approved "${d.business?.name}" — it's live${loc}.${rev}`);
        } else {
          setNote('Submission rejected.');
        }
      }
    } catch {
      setNote('Network error.');
    } finally {
      setBusy(null);
    }
  }

  if (status === 'loading') {
    return <div className="max-w-3xl mx-auto px-5 py-12 text-center"><p className="text-text-lo text-sm">Loading…</p></div>;
  }
  if (status === 'forbidden') {
    return (
      <div className="max-w-md mx-auto px-5 py-16 text-center">
        <h1 className="text-2xl font-bold text-white mb-2">Admin access only</h1>
        <p className="text-text-lo text-sm mb-6">Sign in with an admin account to review submissions.</p>
        <Link href="/auth/signin" className="text-turquoise font-semibold text-sm hover:underline">Sign in</Link>
      </div>
    );
  }
  if (status === 'error') {
    return <div className="max-w-md mx-auto px-5 py-16 text-center"><h1 className="text-2xl font-bold text-white mb-2">Something went wrong</h1><p className="text-text-lo text-sm">Could not load submissions.</p></div>;
  }

  return (
    <div className="max-w-3xl mx-auto px-5 py-8">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-2xl font-bold text-white">Place Submissions</h1>
        <Link href="/admin" className="text-turquoise text-sm font-semibold hover:underline">All Users →</Link>
      </div>
      <p className="text-text-lo text-sm mb-5">
        Pending places people submitted. Approve to publish them (they appear in search, lists, and — once
        located — the map), or reject to discard.
      </p>

      {note && (
        <div className="glass-card p-3 mb-4 text-sm text-turquoise border border-turquoise/30">{note}</div>
      )}

      {subs.length === 0 ? (
        <div className="glass-card p-10 text-center">
          <p className="text-text-lo">No pending submissions right now. 🎉</p>
        </div>
      ) : (
        <div className="space-y-3">
          {subs.map((s) => (
            <div key={s.id} className="glass-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-turquoise/15 text-turquoise capitalize">
                      {s.category}
                    </span>
                  </div>
                  <h3 className="font-bold text-white">{s.name}</h3>
                  <p className="text-sm text-text-lo mt-0.5">
                    {[s.address, s.city, s.state, s.zip_code].filter(Boolean).join(', ') || 'No address'}
                  </p>
                  {s.description && <p className="text-sm text-text-lo mt-1.5">{s.description}</p>}
                  <div className="text-xs text-text-dim mt-2 space-y-0.5">
                    {s.phone && <p>📞 {s.phone}</p>}
                    {s.website && <p className="truncate">🌐 {s.website}</p>}
                    <p>Submitted by {s.submitter_name || s.submitter_email || 'unknown'}</p>
                  </div>

                  {/* Held review + receipt verification */}
                  {s.review_text && (
                    <div className="mt-3 rounded-xl bg-white/5 border border-[var(--hairline)] p-3">
                      <div className="flex items-center gap-2 flex-wrap mb-1.5">
                        <span className="text-xs font-semibold text-white">Submitter&apos;s review</span>
                        {s.review_overall_rating != null && (
                          <span className="text-xs text-gold">{'★'.repeat(s.review_overall_rating)}<span className="text-text-dim">{'★'.repeat(Math.max(0, 5 - s.review_overall_rating))}</span></span>
                        )}
                        {(() => {
                          const b = VERIFY_BADGE[s.review_verification_status || 'unverified'];
                          return (
                            <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${b.cls}`}>
                              {b.label}
                              {s.review_verification_confidence != null ? ` · ${s.review_verification_confidence}%` : ''}
                            </span>
                          );
                        })()}
                      </div>
                      <p className="text-sm text-text-lo whitespace-pre-wrap">{s.review_text}</p>
                      <div className="flex items-center gap-3 mt-2 text-xs text-text-dim">
                        {s.receipt_total != null && <span>Receipt total: ${Number(s.receipt_total).toFixed(2)}</span>}
                        {s.receipt_dated_on && <span>Dated {s.receipt_dated_on}</span>}
                        {s.receipt_url && (
                          <a href={s.receipt_url} target="_blank" rel="noopener noreferrer" className="text-turquoise font-medium hover:underline">
                            View receipt →
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex gap-2 mt-4">
                <button
                  onClick={() => act(s.id, 'approve')}
                  disabled={busy === s.id}
                  className="btn-primary flex-1 py-2.5 disabled:opacity-60"
                >
                  {busy === s.id ? 'Working…' : 'Approve & Publish'}
                </button>
                <button
                  onClick={() => act(s.id, 'reject')}
                  disabled={busy === s.id}
                  className="btn-ghost flex-1 py-2.5 text-pink disabled:opacity-60"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
