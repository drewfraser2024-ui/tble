'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

type AdminUser = {
  id: string;
  email: string | null;
  name: string | null;
  role: string;
  business_name: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  confirmed: boolean;
};

type ApiResponse = {
  stats: { total: number; owners: number; users: number };
  users: AdminUser[];
};

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function AdminUsersPage() {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [status, setStatus] = useState<'loading' | 'ok' | 'forbidden' | 'error'>('loading');
  const [query, setQuery] = useState('');

  useEffect(() => {
    fetch('/api/admin/users')
      .then(async (r) => {
        if (r.status === 403) {
          setStatus('forbidden');
          return;
        }
        if (!r.ok) {
          setStatus('error');
          return;
        }
        setData(await r.json());
        setStatus('ok');
      })
      .catch(() => setStatus('error'));
  }, []);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    if (!q) return data.users;
    return data.users.filter(
      (u) =>
        (u.email || '').toLowerCase().includes(q) ||
        (u.name || '').toLowerCase().includes(q) ||
        (u.business_name || '').toLowerCase().includes(q)
    );
  }, [data, query]);

  if (status === 'loading') {
    return (
      <div className="max-w-5xl mx-auto px-5 py-12 text-center">
        <p className="text-text-lo text-sm">Loading users…</p>
      </div>
    );
  }

  if (status === 'forbidden') {
    return (
      <div className="max-w-md mx-auto px-5 py-16 text-center">
        <h1 className="text-2xl font-bold text-white mb-2">Admin access only</h1>
        <p className="text-text-lo text-sm mb-6">
          You need to be signed in with an admin account to view this page.
        </p>
        <Link href="/auth/signin" className="text-turquoise font-semibold text-sm hover:underline">
          Sign in
        </Link>
      </div>
    );
  }

  if (status === 'error' || !data) {
    return (
      <div className="max-w-md mx-auto px-5 py-16 text-center">
        <h1 className="text-2xl font-bold text-white mb-2">Something went wrong</h1>
        <p className="text-text-lo text-sm">Could not load users. Please try again.</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-5 py-10">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Users</h1>
          <p className="text-text-lo text-sm mt-1">Everyone who has signed up for Tble It</p>
        </div>
        <Link href="/admin/submissions" className="text-turquoise text-sm font-semibold hover:underline shrink-0">
          Place Submissions →
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="glass-card p-4">
          <p className="text-2xl font-bold text-white">{data.stats.total}</p>
          <p className="text-text-lo text-xs mt-0.5">Total</p>
        </div>
        <div className="glass-card p-4">
          <p className="text-2xl font-bold text-turquoise">{data.stats.users}</p>
          <p className="text-text-lo text-xs mt-0.5">Reviewers</p>
        </div>
        <div className="glass-card p-4">
          <p className="text-2xl font-bold text-gold">{data.stats.owners}</p>
          <p className="text-text-lo text-xs mt-0.5">Business owners</p>
        </div>
      </div>

      {/* Search */}
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name, email, or business…"
        className="field mb-5"
      />

      {/* List */}
      <div className="glass-card divide-y divide-[var(--hairline)] overflow-hidden">
        {filtered.length === 0 ? (
          <p className="text-text-lo text-sm text-center py-8">No users match your search.</p>
        ) : (
          filtered.map((u) => (
            <div key={u.id} className="flex items-center gap-3 px-4 py-3">
              <div className="w-9 h-9 rounded-full bg-turquoise/10 border border-[var(--hairline)] flex items-center justify-center shrink-0">
                <span className="text-turquoise font-semibold text-sm">
                  {(u.name || u.email || '?').charAt(0).toUpperCase()}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-white text-sm font-medium truncate">
                    {u.name || u.email || 'Unknown'}
                  </p>
                  {u.role === 'owner' && (
                    <span className="text-gold text-[10px] font-semibold uppercase tracking-wide border border-gold/30 rounded px-1.5 py-0.5 shrink-0">
                      Owner
                    </span>
                  )}
                  {!u.confirmed && (
                    <span className="text-text-dim text-[10px] uppercase tracking-wide shrink-0">
                      unverified
                    </span>
                  )}
                </div>
                <p className="text-text-lo text-xs truncate">{u.email}</p>
                {u.business_name && (
                  <p className="text-text-dim text-xs truncate">{u.business_name}</p>
                )}
              </div>
              <div className="text-right shrink-0">
                <p className="text-text-lo text-xs">Joined {fmtDate(u.created_at)}</p>
                <p className="text-text-dim text-xs">Last seen {fmtDate(u.last_sign_in_at)}</p>
              </div>
            </div>
          ))
        )}
      </div>

      {query && (
        <p className="text-text-dim text-xs mt-3 text-center">
          Showing {filtered.length} of {data.stats.total}
        </p>
      )}
    </div>
  );
}
