import { NextResponse } from 'next/server';
import { isAdminRequest } from '@/lib/admin-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { geocodeAddress } from '@/lib/geocode';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// List pending place submissions.
export async function GET() {
  if (!(await isAdminRequest())) {
    return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('business_submissions')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ submissions: data ?? [] });
}

// Approve (publish to businesses + remove from queue) or reject (remove) one.
export async function POST(request: Request) {
  if (!(await isAdminRequest())) {
    return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
  }

  let body: { id?: string; action?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const { id, action } = body;
  if (!id || (action !== 'approve' && action !== 'reject')) {
    return NextResponse.json({ error: 'Missing id or valid action' }, { status: 400 });
  }

  const admin = createAdminClient();

  // Load the submission.
  const { data: sub, error: loadErr } = await admin
    .from('business_submissions')
    .select('*')
    .eq('id', id)
    .single();

  if (loadErr || !sub) {
    return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
  }

  if (action === 'reject') {
    const { error } = await admin.from('business_submissions').delete().eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, action: 'rejected' });
  }

  // approve: geocode address, insert into businesses, then remove from queue.
  const coords = await geocodeAddress({
    name: sub.name,
    address: sub.address,
    city: sub.city,
    state: sub.state,
    zip: sub.zip_code,
  });

  const { data: created, error: insErr } = await admin
    .from('businesses')
    .insert({
      name: sub.name,
      category: sub.category,
      description: sub.description ?? null,
      address: sub.address,
      city: sub.city,
      state: sub.state ?? null,
      zip_code: sub.zip_code ?? null,
      phone: sub.phone ?? null,
      website: sub.website ?? null,
      latitude: coords?.lat ?? null,
      longitude: coords?.lng ?? null,
      avg_overall_rating: 0,
      review_count: 0,
    })
    .select('id, name')
    .single();

  if (insErr) {
    return NextResponse.json({ error: insErr.message }, { status: 500 });
  }

  // Remove from the queue now that it's live.
  await admin.from('business_submissions').delete().eq('id', id);

  return NextResponse.json({
    ok: true,
    action: 'approved',
    business: created,
    geocoded: !!coords,
  });
}
