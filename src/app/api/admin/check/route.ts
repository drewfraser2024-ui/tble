import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';

// Lightweight check so the app can show/hide the admin link. Never exposes
// the allowlist itself — only whether the current user is on it.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const allowed = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const isAdmin = !!user?.email && allowed.includes(user.email.toLowerCase());
  return NextResponse.json({ isAdmin });
}
