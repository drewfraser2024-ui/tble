-- Security: prevent users from forging a "Verified Visit".
-- Only the service role (used server-side by /api/verify-receipt) may change the
-- verification / receipt columns. Any other role's attempt to change them is
-- silently reverted to the existing values, so a browser-side update cannot
-- set verification_status = 'verified'.

create or replace function public.protect_review_verification()
returns trigger
language plpgsql
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    new.verification_status     := old.verification_status;
    new.verification_confidence := old.verification_confidence;
    new.receipt_url             := old.receipt_url;
    new.receipt_storage_path    := old.receipt_storage_path;
    new.receipt_total           := old.receipt_total;
    new.receipt_dated_on        := old.receipt_dated_on;
    new.verified_at             := old.verified_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_review_verification on public.reviews;

create trigger trg_protect_review_verification
  before update on public.reviews
  for each row
  execute function public.protect_review_verification();
