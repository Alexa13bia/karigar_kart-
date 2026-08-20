'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabaseClient';
import { useGeoLocation } from '@/hooks/useGeoLocation';
import {
  MapPin, Calendar, IndianRupee, ImagePlus, ArrowLeft,
  Loader2, CheckCircle2, AlertCircle
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

/**
 * New Custom Project — Buyer creates a custom commission request.
 */
export default function NewProjectPage() {
  const router = useRouter();
  const supabase = createClient();
  const { latitude, longitude, loading: geoLoading, error: geoError, refresh: refreshGeo } = useGeoLocation();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [budgetMin, setBudgetMin] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  const [deadline, setDeadline] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      // Validate
      if (!title.trim()) throw new Error('Title is required');
      if (!description.trim()) throw new Error('Description is required');
      if (budgetMin && budgetMax && parseFloat(budgetMin) > parseFloat(budgetMax)) {
        throw new Error('Minimum budget cannot exceed maximum');
      }

      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Please sign in to create a project');

      // Build delivery location point
      let deliveryLocation = null;
      if (latitude && longitude) {
        deliveryLocation = `POINT(${longitude} ${latitude})`;
      }

      // Create project
      const { data, error: insertError } = await supabase
        .from('custom_projects')
        .insert({
          buyer_id: user.id,
          title: title.trim(),
          description: description.trim(),
          budget_min: budgetMin ? parseFloat(budgetMin) : null,
          budget_max: budgetMax ? parseFloat(budgetMax) : null,
          deadline: deadline || null,
          delivery_location: deliveryLocation,
          status: 'OPEN',
        })
        .select()
        .single();

      if (insertError) throw new Error(insertError.message);

      setSuccess(true);
      setTimeout(() => router.push('/'), 2000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function handleImageAdd(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files) {
      setImages(prev => [...prev, ...Array.from(e.target.files!)].slice(0, 5));
    }
  }

  if (success) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#FDFBF7]">
        <div className="text-center animate-slide-up">
          <div className="w-16 h-16 rounded-full bg-[#EDF7ED] flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8 text-[#2E7D32]" />
          </div>
          <h2 className="text-2xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
            Project Created!
          </h2>
          <p className="text-[#6B635B] mt-2">
            Nearby verified makers can now see your commission request.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#FDFBF7]">
      {/* Header */}
      <header className="sticky top-0 bg-white/80 backdrop-blur-lg border-b border-[#E8E2D9] z-[1100]">
        <div className="container-app flex items-center gap-4 h-16">
          <Link href="/" className="p-2 hover:bg-[#F3EFEA] rounded-lg transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h1 className="text-lg font-semibold" style={{ fontFamily: 'var(--font-display)' }}>
            New Custom Commission
          </h1>
        </div>
      </header>

      <div className="container-app py-8 max-w-2xl">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Error */}
          {error && (
            <div className="p-4 rounded-xl bg-[#FDEDED] border border-[#F5C2C7] text-[#D32F2F] text-sm flex items-start gap-3 animate-fade-in">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              {error}
            </div>
          )}

          {/* Title */}
          <div>
            <label htmlFor="title" className="block text-sm font-medium mb-1.5">
              Project Title <span className="text-[#D32F2F]">*</span>
            </label>
            <input
              id="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Hand-carved teak wood dining table"
              className="input"
              required
              maxLength={255}
            />
          </div>

          {/* Description */}
          <div>
            <label htmlFor="description" className="block text-sm font-medium mb-1.5">
              Description <span className="text-[#D32F2F]">*</span>
            </label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what you want crafted, including dimensions, materials, style preferences..."
              className="input min-h-[120px] py-3"
              required
              rows={5}
              style={{ height: 'auto' }}
            />
          </div>

          {/* Image Attachments */}
          <div>
            <label className="block text-sm font-medium mb-1.5">
              Reference Images <span className="text-[#6B635B] font-normal">(optional)</span>
            </label>
            <div className="flex flex-wrap gap-3">
              {images.map((img, i) => (
                <div key={i} className="w-20 h-20 rounded-xl bg-[#F3EFEA] border border-[#E8E2D9] flex items-center justify-center overflow-hidden relative group">
                  <img
                    src={URL.createObjectURL(img)}
                    alt={`Reference ${i + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setImages(prev => prev.filter((_, idx) => idx !== i))}
                    className="absolute inset-0 bg-black/50 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-xs"
                  >
                    Remove
                  </button>
                </div>
              ))}
              {images.length < 5 && (
                <label className="w-20 h-20 rounded-xl border-2 border-dashed border-[#E8E2D9] flex flex-col items-center justify-center cursor-pointer hover:border-[#C85A32] hover:bg-[#C85A32]/5 transition-colors">
                  <ImagePlus className="w-5 h-5 text-[#6B635B]" />
                  <span className="text-xs text-[#6B635B] mt-1">Add</span>
                  <input type="file" accept="image/*" onChange={handleImageAdd} className="hidden" multiple />
                </label>
              )}
            </div>
          </div>

          {/* Budget Range */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="budgetMin" className="block text-sm font-medium mb-1.5">
                <IndianRupee className="w-3.5 h-3.5 inline" /> Min Budget
              </label>
              <input
                id="budgetMin"
                type="number"
                value={budgetMin}
                onChange={(e) => setBudgetMin(e.target.value)}
                placeholder="5,000"
                className="input"
                min="0"
                step="100"
              />
            </div>
            <div>
              <label htmlFor="budgetMax" className="block text-sm font-medium mb-1.5">
                <IndianRupee className="w-3.5 h-3.5 inline" /> Max Budget
              </label>
              <input
                id="budgetMax"
                type="number"
                value={budgetMax}
                onChange={(e) => setBudgetMax(e.target.value)}
                placeholder="15,000"
                className="input"
                min="0"
                step="100"
              />
            </div>
          </div>

          {/* Deadline */}
          <div>
            <label htmlFor="deadline" className="block text-sm font-medium mb-1.5">
              <Calendar className="w-3.5 h-3.5 inline" /> Deadline
            </label>
            <input
              id="deadline"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="input"
              min={new Date().toISOString().split('T')[0]}
            />
          </div>

          {/* Location */}
          <div>
            <label className="block text-sm font-medium mb-1.5">
              <MapPin className="w-3.5 h-3.5 inline" /> Delivery Location
            </label>
            {geoLoading ? (
              <div className="flex items-center gap-2 text-sm text-[#6B635B]">
                <Loader2 className="w-4 h-4 animate-spin" />
                Detecting your location...
              </div>
            ) : latitude && longitude ? (
              <div className="flex items-center gap-2 text-sm text-[#2E7D32]">
                <CheckCircle2 className="w-4 h-4" />
                Location detected ({latitude.toFixed(4)}, {longitude.toFixed(4)})
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <span className="text-sm text-[#ED6C02]">
                  {geoError || 'Location not available'}
                </span>
                <button type="button" onClick={refreshGeo} className="text-sm text-[#C85A32] underline">
                  Retry
                </button>
              </div>
            )}
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={submitting || !title.trim() || !description.trim()}
            className="btn btn-primary w-full py-3 text-base"
            id="btn-create-project"
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Creating Project...
              </>
            ) : (
              'Post Custom Commission'
            )}
          </button>
        </form>
      </div>
    </main>
  );
}
