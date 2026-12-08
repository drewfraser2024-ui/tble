import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export async function GET() {
  // 1) Verify the caller is a signed-in admin.
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const allowed = adminEmails();
  if (!user?.email || !allowed.includes(user.email.toLowerCase())) {
    return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
  }

  // 2) List every auth user (paginated) via the admin API.
  const admin = createAdminClient();
  const collected: User[] = [];

  let page = 1;
  const perPage = 1000;
  for (let i = 0; i < 100; i++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    collected.push(...data.users);
    if (data.users.length < perPage) break;
    page++;
  }

  const users = collected
    .map((u) => ({
      id: u.id,
      email: u.email ?? null,
      name: (u.user_metadata?.full_name as string) || null,
      role: (u.user_metadata?.role as string) || 'user',
      business_name: (u.user_metadata?.business_name as string) || null,
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at ?? null,
      confirmed: !!u.email_confirmed_at,
    }))
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

  const stats = {
    total: users.length,
    owners: users.filter((u) => u.role === 'owner').length,
    users: users.filter((u) => u.role !== 'owner').length,
  };

  return NextResponse.json({ stats, users });
}
