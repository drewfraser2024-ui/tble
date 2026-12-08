import { createClient } from '@supabase/supabase-js';

// Server-ONLY Supabase client using the service role key. Never import this
// into client components — the service role key bypasses all RLS.
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    }
  );
}
