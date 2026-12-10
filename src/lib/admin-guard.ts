import { createClient as createServerClient } from '@/lib/supabase/server';

// Returns true only when the current signed-in user's email is in the
// ADMIN_EMAILS allowlist. Server-only.
export async function isAdminRequest(): Promise<boolean> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const allowed = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  return !!user?.email && allowed.includes(user.email.toLowerCase());
}
