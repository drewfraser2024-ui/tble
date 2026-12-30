import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

// Permanently deletes the signed-in user's account and all of their data.
// Required by App Store Review Guideline 5.1.1(v): any app that supports
// account creation must let users initiate account deletion in-app.
//
// "Delete everything" semantics (per product decision):
//  - Their reviews (+ ratings/images/comments/owner-responses that cascade from
//    a review via ON DELETE CASCADE), their own comments and owner responses,
//    and their place submissions are removed.
//  - Businesses they "own" are un-claimed (owner_user_id cleared) but kept,
//    since a business is shared data, not personal data.
//  - Uploaded receipt/review images in storage are removed.
//  - Finally the auth account itself is deleted.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'You are not signed in.' }, { status: 401 });
  }

  const uid = user.id;
  const admin = createAdminClient();

  try {
    // 1) Collect storage objects to remove (keyed by review/submission id).
    const storagePaths: string[] = [];

    const { data: reviews } = await admin.from('reviews').select('id').eq('user_id', uid);
    const reviewIds = (reviews ?? []).map((r) => r.id as string);

    if (reviewIds.length) {
      const { data: imgs } = await admin
        .from('review_images')
        .select('storage_path')
        .in('review_id', reviewIds);
      for (const i of imgs ?? []) {
        if (i.storage_path) storagePaths.push(i.storage_path as string);
      }
    }

    const { data: subs } = await admin
      .from('business_submissions')
      .select('receipt_storage_path')
      .eq('submitted_by', uid);
    for (const s of subs ?? []) {
      if (s.receipt_storage_path) storagePaths.push(s.receipt_storage_path as string);
    }

    // 2) Remove storage objects (best-effort; don't block deletion on this).
    if (storagePaths.length) {
      await admin.storage.from('review-images').remove(storagePaths);
    }

    // 3) Delete the user's rows. Deleting a review cascades its ratings,
    //    images, comments and owner responses (ON DELETE CASCADE).
    await admin.from('business_submissions').delete().eq('submitted_by', uid);
    await admin.from('owner_responses').delete().eq('user_id', uid);
    await admin.from('comments').delete().eq('user_id', uid);
    await admin.from('reviews').delete().eq('user_id', uid);

    // 4) Un-claim any owned businesses (keep the business itself).
    await admin.from('businesses').update({ owner_user_id: null }).eq('owner_user_id', uid);

    // 5) Delete the auth account itself.
    const { error: delErr } = await admin.auth.admin.deleteUser(uid);
    if (delErr) {
      return NextResponse.json(
        { error: 'We could not delete your account. Please try again or contact support@tbleit.com.' },
        { status: 500 }
      );
    }

    // 6) Clear the current session.
    await supabase.auth.signOut();

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Something went wrong deleting your account. Please contact support@tbleit.com.' },
      { status: 500 }
    );
  }
}
