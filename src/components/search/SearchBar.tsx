'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function SearchBar({ initialQuery = '' }: { initialQuery?: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initialQuery);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim();
    router.push(term ? `/search?q=${encodeURIComponent(term)}` : '/search');
  }

  return (
    <form onSubmit={submit} className="flex gap-2 mb-5">
      <div className="relative flex-1">
        <svg
          className="w-5 h-5 text-text-dim absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="m21 21-4.3-4.3M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16Z" />
        </svg>
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search restaurants, food trucks, businesses…"
          autoFocus
          enterKeyHint="search"
          className="field !pl-11"
          aria-label="Search businesses"
        />
      </div>
      <button type="submit" className="btn-primary px-5 shrink-0">
        Search
      </button>
    </form>
  );
}
