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

  // Promote the submitter's held review (if any) into a live review on the new
  // business. The AI verification status/receipt fields were written server-side
  // at submission time, so they are trusted here. A DB trigger recalculates the
  // business's avg rating + review count automatically on insert.
  let reviewPublished = false;
  const hasReview =
    created &&
    sub.submitted_by &&
    typeof sub.review_text === 'string' &&
    sub.review_text.trim().length >= 20 &&
    sub.review_overall_rating >= 1 &&
    sub.review_overall_rating <= 5;

  if (hasReview) {
    const reviewId = crypto.randomUUID();
    const { error: revErr } = await admin.from('reviews').insert({
      id: reviewId,
      business_id: created.id,
      user_id: sub.submitted_by,
      user_display_name: sub.submitter_name || 'Anonymous',
      overall_rating: sub.review_overall_rating,
      review_text: sub.review_text.trim(),
      verification_status: sub.review_verification_status || 'unverified',
      verification_confidence: sub.review_verification_confidence ?? null,
      receipt_total: sub.receipt_total ?? null,
      receipt_dated_on: sub.receipt_dated_on ?? null,
      receipt_storage_path: sub.receipt_storage_path ?? null,
      receipt_url: sub.receipt_url ?? null,
      verified_at:
        sub.review_verification_status === 'verified' ? new Date().toISOString() : null,
    });

    if (revErr) {
      // Don't fail the whole approval — the business is already live. Log it so
      // the review can be recovered manually if needed.
      console.error('Promoting held review failed:', revErr.message);
    } else {
      reviewPublished = true;
      const ratings = Array.isArray(sub.review_ratings) ? sub.review_ratings : [];
      const ratingRows = ratings
        .filter(
          (r: { compartment?: string; criterion?: string; rating?: number }) =>
            r && r.compartment && r.criterion && typeof r.rating === 'number' && r.rating > 0
        )
        .map((r: { compartment: string; criterion: string; rating: number }) => ({
          review_id: reviewId,
          compartment: r.compartment,
          criterion: r.criterion,
          rating: r.rating,
        }));
      if (ratingRows.length > 0) {
        const { error: ratingsErr } = await admin.from('review_ratings').insert(ratingRows);
        if (ratingsErr) console.error('Promoting held review ratings failed:', ratingsErr.message);
      }
    }
  }

  // Remove from the queue now that it's live.
  await admin.from('business_submissions').delete().eq('id', id);

  return NextResponse.json({
    ok: true,
    action: 'approved',
    business: created,
    geocoded: !!coords,
    reviewPublished,
  });
}
