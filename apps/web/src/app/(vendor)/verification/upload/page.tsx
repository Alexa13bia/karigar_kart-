'use client';

import { useState, useRef, useCallback } from 'react';
import { createClient } from '@/lib/supabaseClient';
import {
  Upload, Video, CheckCircle2, Clock, AlertCircle,
  ArrowLeft, Loader2, X, Play, FileVideo
} from 'lucide-react';
import Link from 'next/link';
import { formatFileSize, formatConfidence, getConfidenceColor, getConfidenceBadge } from '@/lib/formatters';

type UploadState = 'idle' | 'selected' | 'uploading' | 'verifying' | 'success' | 'needs_review' | 'error';

const ALLOWED_TYPES = ['video/mp4', 'video/quicktime'];
const MAX_SIZE = 100 * 1024 * 1024; // 100 MB

export default function VerificationUploadPage() {
  const supabase = createClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);

  const [state, setState] = useState<UploadState>('idle');
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [reelId, setReelId] = useState<string | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // File validation
  const validateFile = useCallback((f: File): string | null => {
    if (!ALLOWED_TYPES.includes(f.type)) {
      return `Unsupported format: ${f.type}. Please use MP4 or MOV.`;
    }
    if (f.size > MAX_SIZE) {
      return `File too large (${formatFileSize(f.size)}). Maximum: 100 MB.`;
    }
    return null;
  }, []);

  // Handle file selection
  function handleFileSelect(files: FileList | null) {
    if (!files || files.length === 0) return;

    const f = files[0];
    const validationError = validateFile(f);

    if (validationError) {
      setError(validationError);
      setState('error');
      return;
    }

    setFile(f);
    setError(null);
    setState('selected');
  }

  // Drag and drop handlers
  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    handleFileSelect(e.dataTransfer.files);
  }

  // Upload flow
  async function handleUpload() {
    if (!file) return;
    setState('uploading');
    setProgress(0);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Please sign in to upload');

      // 1. Get presigned URL
      const presignRes = await fetch('/api/vendor/reels/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: file.name,
          content_type: file.type,
          file_size: file.size,
          vendor_id: user.id,
        }),
      });

      if (!presignRes.ok) {
        const err = await presignRes.json();
        throw new Error(err.error || err.detail || 'Failed to get upload URL');
      }

      const { upload_url, reel_id } = await presignRes.json();
      setReelId(reel_id);

      // 2. Upload directly to storage via presigned URL
      const xhr = new XMLHttpRequest();

      await new Promise<void>((resolve, reject) => {
        xhr.upload.addEventListener('progress', (e) => {
          if (e.lengthComputable) {
            setProgress(Math.round((e.loaded / e.total) * 100));
          }
        });
        xhr.addEventListener('load', () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Upload failed: ${xhr.statusText}`));
        });
        xhr.addEventListener('error', () => reject(new Error('Upload failed')));

        xhr.open('PUT', upload_url);
        xhr.setRequestHeader('Content-Type', file.type);
        xhr.send(file);
      });

      // 3. Trigger verification
      setState('verifying');

      const verifyRes = await fetch('/api/vendor/reels/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reelId: reel_id }),
      });

      if (!verifyRes.ok) throw new Error('Failed to queue verification');

      // 4. Poll for result (in production, use WebSocket or real-time subscription)
      let attempts = 0;
      const pollInterval = setInterval(async () => {
        attempts++;
        const { data: reel } = await supabase
          .from('verification_reels')
          .select('status, confidence_score')
          .eq('id', reel_id)
          .single();

        if (reel && reel.status !== 'PENDING') {
          clearInterval(pollInterval);
          setConfidence(reel.confidence_score);

          if (reel.status === 'AUTO_APPROVED') {
            setState('success');
          } else {
            setState('needs_review');
          }
        }

        // Timeout after 60 seconds
        if (attempts > 30) {
          clearInterval(pollInterval);
          setState('needs_review');
          setError('Your video is taking a bit longer to process. Our moderation team is completing the review.');
        }
      }, 2000);

    } catch (err: any) {
      setError(err.message);
      setState('error');
    }
  }

  function handleReset() {
    setFile(null);
    setError(null);
    setState('idle');
    setProgress(0);
    setReelId(null);
    setConfidence(null);
  }

  return (
    <main className="min-h-screen bg-[#FDFBF7]">
      {/* Header */}
      <header className="sticky top-0 bg-white/80 backdrop-blur-lg border-b border-[#E8E2D9] z-[1100]">
        <div className="container-app flex items-center gap-4 h-16">
          <Link href="/dashboard" className="p-2 hover:bg-[#F3EFEA] rounded-lg">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h1 className="text-lg font-semibold" style={{ fontFamily: 'var(--font-display)' }}>
            Maker Verification
          </h1>
        </div>
      </header>

      <div className="container-app py-8 max-w-xl">
        {/* Guidance */}
        <div className="card mb-8 bg-[#E1F5FE] border-[#0288D1]/20">
          <h3 className="font-semibold text-[#0288D1]">📹 Process Reel Guidelines</h3>
          <ul className="text-sm text-[#6B635B] space-y-1 mt-2">
            <li>• Record <strong>30-60 seconds</strong> of your crafting process</li>
            <li>• Show your hands/workspace in <strong>vertical 9:16</strong> format</li>
            <li>• Include raw materials, tools, and work-in-progress</li>
            <li>• Avoid brand logos from mass manufacturers</li>
            <li>• Accepted formats: <strong>MP4, MOV</strong> (max 100 MB)</li>
          </ul>
        </div>

        {/* Upload Zone */}
        {(state === 'idle' || state === 'error') && (
          <div
            ref={dropZoneRef}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all ${
              isDragging
                ? 'border-[#C85A32] bg-[#C85A32]/5'
                : 'border-[#E8E2D9] hover:border-[#C85A32] hover:bg-[#C85A32]/5'
            }`}
            style={{ aspectRatio: '9/16', maxHeight: '500px' }}
          >
            <div className="flex flex-col items-center justify-center h-full">
              <div className="w-16 h-16 rounded-2xl bg-[#C85A32]/10 flex items-center justify-center mb-4">
                <Video className="w-8 h-8 text-[#C85A32]" />
              </div>
              <p className="font-semibold text-lg">Upload Process Reel</p>
              <p className="text-sm text-[#6B635B] mt-2">
                Drag & drop or click to select
              </p>
              <p className="text-xs text-[#6B635B] mt-1">
                MP4 / MOV • Max 100 MB • 30-60 seconds
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/quicktime"
              onChange={(e) => handleFileSelect(e.target.files)}
              className="hidden"
              id="reel-file-input"
            />
          </div>
        )}

        {/* Error State */}
        {error && state === 'error' && (
          <div className="mt-4 p-4 rounded-xl bg-[#FDEDED] border border-[#F5C2C7] text-[#D32F2F] text-sm flex items-start gap-3 animate-fade-in">
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div>
              <p>{error}</p>
              <button onClick={handleReset} className="text-[#C85A32] underline mt-2">
                Try Again
              </button>
            </div>
          </div>
        )}

        {/* Selected File Preview */}
        {state === 'selected' && file && (
          <div className="card animate-fade-in">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#C85A32]/10 flex items-center justify-center">
                <FileVideo className="w-6 h-6 text-[#C85A32]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{file.name}</p>
                <p className="text-sm text-[#6B635B]">{formatFileSize(file.size)}</p>
              </div>
              <button onClick={handleReset} className="p-2 hover:bg-[#F3EFEA] rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            <button onClick={handleUpload} className="btn btn-primary w-full mt-2" id="btn-upload-reel">
              <Upload className="w-5 h-5" />
              Upload & Verify
            </button>
          </div>
        )}

        {/* Uploading */}
        {state === 'uploading' && (
          <div className="card animate-fade-in">
            <div className="flex items-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-[#C85A32]" />
              <div className="flex-1">
                <p className="font-medium">Uploading...</p>
                <div className="w-full h-2 bg-[#E8E2D9] rounded-full mt-2 overflow-hidden">
                  <div
                    className="h-full bg-[#C85A32] rounded-full transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="text-sm text-[#6B635B] mt-1">{progress}%</p>
              </div>
            </div>
          </div>
        )}

        {/* Verifying */}
        {state === 'verifying' && (
          <div className="card animate-fade-in text-center py-8">
            <div className="w-16 h-16 rounded-full bg-[#E08E45]/10 flex items-center justify-center mx-auto mb-4">
              <Loader2 className="w-8 h-8 animate-spin text-[#E08E45]" />
            </div>
            <h3 className="font-semibold text-lg">AI Verification in Progress</h3>
            <p className="text-sm text-[#6B635B] mt-2">
              Our AI is analyzing your process reel for authenticity markers...
            </p>
          </div>
        )}

        {/* Success */}
        {state === 'success' && (
          <div className="card animate-slide-up text-center py-8 bg-[#EDF7ED] border-[#2E7D32]/20">
            <div className="w-16 h-16 rounded-full bg-[#2E7D32]/10 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8 text-[#2E7D32]" />
            </div>
            <h3 className="font-semibold text-lg text-[#2E7D32]">Verification Approved!</h3>
            {confidence !== null && (
              <div className="mt-2">
                <span className={`badge ${getConfidenceBadge(confidence)} text-base px-4 py-1`}>
                  {formatConfidence(confidence)} Confidence
                </span>
              </div>
            )}
            <p className="text-sm text-[#6B635B] mt-3">
              You are now a verified maker. You can bid on projects and receive payments.
            </p>
            <Link href="/dashboard" className="btn btn-verified mt-4">
              Go to Dashboard
            </Link>
          </div>
        )}

        {/* Needs Review */}
        {state === 'needs_review' && (
          <div className="card animate-slide-up text-center py-8 bg-[#FFF4E5] border-[#ED6C02]/20">
            <div className="w-16 h-16 rounded-full bg-[#ED6C02]/10 flex items-center justify-center mx-auto mb-4">
              <Clock className="w-8 h-8 text-[#ED6C02]" />
            </div>
            <h3 className="font-semibold text-lg text-[#ED6C02]">Under Review</h3>
            {confidence !== null && (
              <div className="mt-2">
                <span className={`badge ${getConfidenceBadge(confidence)} text-base px-4 py-1`}>
                  {formatConfidence(confidence)} Confidence
                </span>
              </div>
            )}
            <p className="text-sm text-[#6B635B] mt-3">
              {error || 'Your video is taking a bit longer to process. Our moderation team is completing the review.'}
            </p>
            <Link href="/dashboard" className="btn btn-outline mt-4">
              Back to Dashboard
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
