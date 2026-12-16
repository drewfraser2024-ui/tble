'use client';

import Link from 'next/link';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { User } from '@supabase/supabase-js';
import StarRating from '@/components/ui/StarRating';
import VoiceToTextButton from '@/components/ui/VoiceToTextButton';
import SharedCompartments from '@/components/review/SharedCompartments';
import { useImageUpload } from '@/hooks/useImageUpload';
import { getCompartmentsForCategory, MIN_REVIEW_LENGTH, MAX_IMAGE_SIZE_MB } from '@/lib/constants';
import type { BusinessCategory } from '@/types/review';

type FormState = {
  name: string;
  category: BusinessCategory;
  description: string;
  address: string;
  city: string;
  state: string;
  zip_code: string;
  phone: string;
  website: string;
};

const initialForm: FormState = {
  name: '',
  category: 'restaurant',
  description: '',
  address: '',
  city: '',
  state: 'MD',
  zip_code: '',
  phone: '',
  website: '',
};

const categories = [
  {
    href: '/restaurant',
    title: 'Restaurant / Chef / Baker',
    subtitle: 'Food quality, service & ambiance',
    tint: 'var(--pink)',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M4 3v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3M6 3v18M14 3c-1.5 1-2 3-2 5s.5 3 2 3 2-1 2-3-.5-4-2-5Zm2 8v10" />
    ),
  },
  {
    href: '/business',
    title: 'Store / Business',
    subtitle: 'Service, experience & quality',
    tint: 'var(--gold)',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M4 9h16l-1-5H5L4 9Zm0 0v10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9M9 20v-5h6v5" />
    ),
  },
  {
    href: '/foodtruck',
    title: 'Food Truck / Mobile',
    subtitle: 'Food, speed & setup',
    tint: 'var(--violet)',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M3 6h11v9H3V6Zm11 3h4l3 3v3h-7V9ZM7 18.5A1.5 1.5 0 1 1 7 15.5a1.5 1.5 0 0 1 0 3Zm11 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z" />
    ),
  },
];

const features = [
  {
    title: 'Receipt-verified',
    body: 'Every review backed by a real receipt, checked by AI.',
    icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="m5 13 4 4L19 7" />,
  },
  {
    title: 'Detailed ratings',
    body: 'Rate every aspect — food, service, atmosphere.',
    icon: <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />,
  },
  {
    title: 'Voice reviews',
    body: 'Speak your review — faster than typing.',
    icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm7-3a7 7 0 0 1-14 0m7 7v3" />,
  },
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export default function HomePage() {
  const router = useRouter();
  const { uploadReceipt } = useImageUpload();
  const receiptInputRef = useRef<HTMLInputElement>(null);

  const [user, setUser] = useState<User | null>(null);
  const [form, setForm] = useState<FormState>(initialForm);
  const [compartments, setCompartments] = useState<Record<string, Record<string, number>>>({});
  const [reviewText, setReviewText] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submittedName, setSubmittedName] = useState('');
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user?.user_metadata?.role === 'owner') {
        router.push('/dashboard');
        return;
      }
      setUser(user);
    });
  }, [router]);

  // Clean up the receipt preview object URL.
  useEffect(() => {
    return () => {
      if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    };
  }, [receiptPreview]);

  const totalCriteria = useMemo(() => {
    const comps = getCompartmentsForCategory(form.category);
    return Object.values(comps).reduce((sum, c) => sum + c.criteria.length, 0);
  }, [form.category]);

  const overallRating = useMemo(() => {
    const all: number[] = [];
    Object.values(compartments).forEach((criteria) => {
      Object.values(criteria).forEach((r) => {
        if (r > 0) all.push(r);
      });
    });
    if (all.length === 0) return 0;
    return Math.round(all.reduce((a, b) => a + b, 0) / all.length);
  }, [compartments]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => { const next = { ...prev }; delete next[name]; return next; });
    }
    // Ratings criteria differ by category — reset them when the category changes.
    if (name === 'category') setCompartments({});
  }

  const handleCompartmentRating = useCallback(
    (compartment: string, criterion: string, rating: number) => {
      setCompartments((prev) => ({
        ...prev,
        [compartment]: { ...prev[compartment], [criterion]: rating },
      }));
      setErrors((prev) => { const next = { ...prev }; delete next.compartments; return next; });
    },
    []
  );

  const handleVoiceTranscript = useCallback((text: string) => {
    setReviewText((prev) => prev + (prev ? ' ' : '') + text);
  }, []);

  function selectReceipt(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      setErrors((prev) => ({ ...prev, receipt: 'Please upload an image of your receipt.' }));
      return;
    }
    if (f.size > MAX_IMAGE_SIZE_MB * 1024 * 1024) {
      setErrors((prev) => ({ ...prev, receipt: `Receipt must be under ${MAX_IMAGE_SIZE_MB}MB.` }));
      return;
    }
    if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    setErrors((prev) => { const next = { ...prev }; delete next.receipt; return next; });
    setReceiptFile(f);
    setReceiptPreview(URL.createObjectURL(f));
  }

  function resetAll() {
    setForm(initialForm);
    setCompartments({});
    setReviewText('');
    if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    setReceiptFile(null);
    setReceiptPreview(null);
    setErrors({});
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!form.name.trim()) newErrors.name = 'Business name is required';
    if (!form.address.trim()) newErrors.address = 'Address is required';
    if (!form.city.trim()) newErrors.city = 'City is required';

    const ratedCount = Object.values(compartments).reduce(
      (sum, criteria) => sum + Object.values(criteria).filter((r) => r > 0).length,
      0
    );
    if (ratedCount < totalCriteria) newErrors.compartments = 'Please rate all criteria';
    if (reviewText.trim().length < MIN_REVIEW_LENGTH) {
      newErrors.reviewText = `Review must be at least ${MIN_REVIEW_LENGTH} characters`;
    }
    if (!receiptFile) newErrors.receipt = 'A photo of your receipt is required';

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate() || !user || !receiptFile) return;
    setIsSubmitting(true);
    try {
      const supabase = createClient();

      // Flatten compartment ratings for storage on the submission.
      const ratingsArray = Object.entries(compartments).flatMap(([compartment, criteria]) =>
        Object.entries(criteria)
          .filter(([, rating]) => rating > 0)
          .map(([criterion, rating]) => ({ compartment, criterion, rating }))
      );

      // 1) Create the submission (holds the review until an admin approves the place).
      //    We generate the id client-side so we don't depend on a read-back RLS policy.
      const submissionId = crypto.randomUUID();
      const { error } = await supabase
        .from('business_submissions')
        .insert({
          id: submissionId,
          name: form.name.trim(),
          category: form.category,
          description: form.description.trim() || null,
          address: form.address.trim(),
          city: form.city.trim(),
          state: form.state.trim() || null,
          zip_code: form.zip_code.trim() || null,
          phone: form.phone.trim() || null,
          website: form.website.trim() || null,
          submitted_by: user.id,
          submitter_name: user.user_metadata?.full_name || user.email || 'Unknown',
          submitter_email: user.email || null,
          review_text: reviewText.trim(),
          review_overall_rating: overallRating,
          review_ratings: ratingsArray,
        });
      if (error) throw error;

      // 2) Upload the receipt image.
      const { storagePath, publicUrl } = await uploadReceipt(receiptFile, submissionId);

      // 3) Let AI check the receipt. The server writes the verification result onto
      //    the submission with the service-role key (the client can't forge it).
      //    If this fails, the submission still goes to the admin queue as 'unverified'.
      try {
        const imageBase64 = await fileToBase64(receiptFile);
        const mediaType = receiptFile.name.split('.').pop()?.toLowerCase() || 'jpg';
        await fetch('/api/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64,
            mediaType,
            businessName: form.name.trim(),
            submissionId,
            receiptStoragePath: storagePath,
            receiptUrl: publicUrl,
          }),
        });
      } catch (verifyErr) {
        console.error('Receipt verification skipped:', verifyErr);
      }

      setSubmittedName(form.name.trim());
      setSubmitted(true);
    } catch (err) {
      console.error('Submit error:', err);
      setErrors({ form: 'Something went wrong. Please try again.' });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      {/* ---------- Hero ---------- */}
      <section className="px-6 pt-10 pb-8 text-center animate-fade-up">
        <div className="app-badge w-[76px] h-[76px] rounded-[22px] mx-auto mb-6">
          <span className="font-serif font-bold italic text-[40px] text-[#06201C] leading-none">T</span>
        </div>
        <h1 className="text-[44px] leading-none font-extrabold tracking-tight text-white">
          Tble It
        </h1>
        <p className="mt-4 text-[22px] font-bold tracking-tight">
          <span className="text-text-mid">Real reviews. </span>
          <span className="text-turquoise">Verified visits.</span>
        </p>
        <div className="mt-6 flex justify-center">
          <span className="verify-pill">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1.2 14.2-3.5-3.5 1.4-1.4 2.1 2.1 4.9-4.9 1.4 1.4-6.3 6.3Z" />
            </svg>
            Every review, receipt-verified
          </span>
        </div>
      </section>

      {/* ---------- Categories ---------- */}
      <section className="px-5 mt-4">
        <h2 className="text-sm font-semibold text-text-lo uppercase tracking-wider px-1 mb-3">
          What are you reviewing?
        </h2>
        <div className="space-y-3">
          {categories.map((c) => (
            <Link key={c.href} href={c.href} className="glass-card glass-card-hover flex items-center gap-4 p-4">
              <span
                className="shrink-0 w-12 h-12 rounded-xl flex items-center justify-center"
                style={{ background: `color-mix(in srgb, ${c.tint} 16%, transparent)` }}
              >
                <svg className="w-6 h-6" fill="none" stroke={c.tint} viewBox="0 0 24 24">{c.icon}</svg>
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-bold text-white">{c.title}</span>
                <span className="block text-sm text-text-lo">{c.subtitle}</span>
              </span>
              <svg className="w-5 h-5 text-text-dim shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </Link>
          ))}
        </div>
      </section>

      {/* ---------- Why Tble It ---------- */}
      <section className="px-5 mt-9">
        <h2 className="text-sm font-semibold text-text-lo uppercase tracking-wider px-1 mb-3">
          Why Tble It
        </h2>
        <div className="space-y-3">
          {features.map((f) => (
            <div key={f.title} className="glass-card flex items-center gap-4 p-4">
              <span className="shrink-0 w-10 h-10 rounded-full bg-turquoise/15 flex items-center justify-center">
                <svg className="w-5 h-5 text-turquoise" fill={f.title === 'Detailed ratings' ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24">{f.icon}</svg>
              </span>
              <div>
                <p className="font-bold text-white">{f.title}</p>
                <p className="text-sm text-text-lo">{f.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- Submit a business + first review ---------- */}
      <section id="submit" className="px-5 mt-9 mb-10 scroll-mt-20">
        {!showForm ? (
          <div className="glass-card p-6 text-center">
            <p className="text-text-mid mb-4">Know a great spot that&apos;s not on Tble It yet?</p>
            <button onClick={() => setShowForm(true)} className="btn-primary px-6 py-3 mx-auto">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Submit a Business
            </button>
          </div>
        ) : !user ? (
          <div className="glass-card p-8 text-center">
            <h2 className="text-xl font-bold text-white mb-2">Sign in to submit</h2>
            <p className="text-text-lo text-sm mb-6">You need an account to submit a business and leave a review.</p>
            <Link href="/auth/signin" className="btn-primary px-6 py-3 inline-flex">Sign In</Link>
          </div>
        ) : submitted ? (
          <div className="glass-card p-8 text-center">
            <div className="w-14 h-14 rounded-full bg-gold/15 flex items-center justify-center mx-auto mb-5">
              <svg className="w-7 h-7 text-gold" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-white mb-2">Waiting for your review to be verified</h2>
            <p className="text-text-lo text-sm mb-2">
              Thanks for submitting <span className="font-semibold text-white">{submittedName}</span> and your review.
            </p>
            <p className="text-text-lo text-sm mb-6">
              Our AI is checking your receipt and the place is in line for approval. <span className="text-white font-medium">Check back later to see your review go live.</span>
            </p>
            <button onClick={() => { resetAll(); setSubmitted(false); }} className="btn-primary px-5 py-3 mx-auto">
              Submit Another
            </button>
          </div>
        ) : (
          <div>
            <div className="mb-4 text-center">
              <h2 className="text-xl font-bold text-white mb-1">Submit a Business</h2>
              <p className="text-text-lo text-sm">Add the place, leave your review, and upload your receipt to verify your visit.</p>
            </div>
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* --- Business details --- */}
              <div className="glass-card p-5 space-y-4">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <div className="w-1 h-5 rounded-full bg-gold" /> Business details
                </h3>
                <div>
                  <label className="block text-sm font-medium text-text-mid mb-1.5">Business Name <span className="text-pink">*</span></label>
                  <input type="text" name="name" value={form.name} onChange={handleChange} placeholder="e.g. Joe's Crab Shack" className="field" />
                  {errors.name && <p className="text-pink text-sm mt-1">{errors.name}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-mid mb-1.5">Category <span className="text-pink">*</span></label>
                  <select name="category" value={form.category} onChange={handleChange} className="field">
                    <option value="restaurant">Restaurant / Chef / Baker</option>
                    <option value="business">Store / Business</option>
                    <option value="foodtruck">Food Truck / Mobile</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-mid mb-1.5">Description</label>
                  <textarea name="description" value={form.description} onChange={handleChange} rows={3} placeholder="Tell us about this place..." className="field resize-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-mid mb-1.5">Address <span className="text-pink">*</span></label>
                  <input type="text" name="address" value={form.address} onChange={handleChange} placeholder="123 Main St" className="field" />
                  {errors.address && <p className="text-pink text-sm mt-1">{errors.address}</p>}
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-text-mid mb-1.5">City <span className="text-pink">*</span></label>
                    <input type="text" name="city" value={form.city} onChange={handleChange} placeholder="Baltimore" className="field" />
                    {errors.city && <p className="text-pink text-sm mt-1">{errors.city}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-mid mb-1.5">State</label>
                    <input type="text" name="state" value={form.state} onChange={handleChange} placeholder="MD" className="field" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-mid mb-1.5">Zip</label>
                    <input type="text" name="zip_code" value={form.zip_code} onChange={handleChange} placeholder="21201" className="field" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-text-mid mb-1.5">Phone</label>
                    <input type="tel" name="phone" value={form.phone} onChange={handleChange} placeholder="(410) 555-1234" className="field" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-mid mb-1.5">Website</label>
                    <input type="url" name="website" value={form.website} onChange={handleChange} placeholder="https://example.com" className="field" />
                  </div>
                </div>
              </div>

              {/* --- Your review: ratings --- */}
              <div className="glass-card p-5">
                <h3 className="text-base font-bold text-white mb-3 flex items-center gap-2">
                  <div className="w-1 h-5 rounded-full bg-turquoise" /> Your review
                  <span className="text-xs font-normal text-pink ml-1">Required</span>
                </h3>
                <SharedCompartments
                  ratings={compartments}
                  onRatingChange={handleCompartmentRating}
                  category={form.category}
                />
                {errors.compartments && <p className="text-pink text-sm text-center mt-3">{errors.compartments}</p>}
                {overallRating > 0 && (
                  <div className="flex items-center gap-3 mt-4 pt-4 border-t border-[var(--hairline)]">
                    <StarRating value={overallRating} size="lg" readOnly />
                    <span className="text-sm text-text-lo">{overallRating}/5 overall (from your ratings)</span>
                  </div>
                )}
              </div>

              {/* --- Your review: written --- */}
              <div className="glass-card p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <div className="w-1 h-5 rounded-full bg-pink" /> Written review
                    <span className="text-xs font-normal text-pink ml-1">Required</span>
                  </h3>
                  <VoiceToTextButton onTranscript={handleVoiceTranscript} />
                </div>
                <textarea
                  value={reviewText}
                  onChange={(e) => {
                    setReviewText(e.target.value);
                    if (errors.reviewText) setErrors((prev) => { const n = { ...prev }; delete n.reviewText; return n; });
                  }}
                  placeholder="Tell us about your experience in detail..."
                  rows={5}
                  className="field resize-y"
                />
                <div className="flex justify-between items-center mt-2">
                  <p className="text-xs text-text-dim">{reviewText.length}/{MIN_REVIEW_LENGTH} min characters</p>
                  {errors.reviewText && <p className="text-pink text-xs">{errors.reviewText}</p>}
                </div>
              </div>

              {/* --- Receipt (required) --- */}
              <div className="glass-card p-5">
                <h3 className="text-base font-bold text-white mb-1 flex items-center gap-2">
                  <div className="w-1 h-5 rounded-full bg-turquoise" /> Receipt
                  <span className="text-xs font-normal text-pink ml-1">Required</span>
                </h3>
                <p className="text-sm text-text-lo mb-3">
                  Upload a photo or screenshot of your receipt so AI can verify your visit.
                </p>
                {receiptPreview ? (
                  <div className="relative rounded-xl overflow-hidden border border-[var(--hairline)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={receiptPreview} alt="Receipt preview" className="w-full max-h-64 object-contain bg-ink-900" />
                    <button
                      type="button"
                      onClick={() => {
                        if (receiptPreview) URL.revokeObjectURL(receiptPreview);
                        setReceiptFile(null);
                        setReceiptPreview(null);
                      }}
                      className="absolute top-2 right-2 w-7 h-7 bg-black/60 rounded-full flex items-center justify-center"
                      aria-label="Remove receipt"
                    >
                      <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                ) : (
                  <div
                    onClick={() => receiptInputRef.current?.click()}
                    className="border-2 border-dashed border-[var(--hairline-strong)] hover:border-turquoise bg-white/[0.03] rounded-xl p-8 text-center cursor-pointer transition-colors"
                  >
                    <svg className="w-9 h-9 text-text-dim mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.66-.9l.82-1.2A2 2 0 0110.07 4h3.86a2 2 0 011.66.9l.82 1.2a2 2 0 001.66.9H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <p className="text-sm text-text-mid">
                      Take a photo or <span className="text-turquoise font-medium">upload your receipt</span>
                    </p>
                    <p className="text-xs text-text-dim mt-1">JPG or PNG, up to {MAX_IMAGE_SIZE_MB}MB</p>
                  </div>
                )}
                <input
                  ref={receiptInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => selectReceipt(e.target.files?.[0])}
                  className="hidden"
                />
                {errors.receipt && <p className="text-pink text-sm mt-2">{errors.receipt}</p>}
              </div>

              {errors.form && <p className="text-pink text-sm text-center">{errors.form}</p>}
              <div className="flex gap-3">
                <button type="submit" disabled={isSubmitting} className="btn-primary flex-1 py-3">
                  {isSubmitting ? 'Submitting…' : 'Submit for Review'}
                </button>
                <button type="button" onClick={() => { setShowForm(false); resetAll(); }} className="btn-ghost px-5 py-3">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}
        <p className="text-center text-xs text-text-dim mt-6">tbleit.app</p>
      </section>
    </div>
  );
}
