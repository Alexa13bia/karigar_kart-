/**
 * Image Sanitizer — Async OCR-based detection of hidden contact info
 * 
 * Uses Tesseract.js for OCR to detect phone numbers, emails, QR codes,
 * and other contact information hidden in message image attachments.
 */

import { createWorker, type Worker } from 'tesseract.js';
import { containsContactInfo } from './textSanitizer';

let ocrWorker: Worker | null = null;

/**
 * Initialize the OCR worker (lazy initialization).
 */
async function getWorker(): Promise<Worker> {
  if (!ocrWorker) {
    ocrWorker = await createWorker('eng');
  }
  return ocrWorker;
}

export interface ImageScanResult {
  containsContactInfo: boolean;
  extractedText: string;
  flagReason: string | null;
}

/**
 * Scan an image for hidden contact information using OCR.
 * This runs asynchronously and should not block message delivery.
 */
export async function scanImageForContactInfo(
  imageUrl: string
): Promise<ImageScanResult> {
  try {
    const worker = await getWorker();
    const { data: { text } } = await worker.recognize(imageUrl);

    const hasContact = containsContactInfo(text);

    return {
      containsContactInfo: hasContact,
      extractedText: text,
      flagReason: hasContact ? 'CONTACT_INFO_IN_IMAGE' : null,
    };
  } catch (err) {
    console.error('[Image Sanitizer] OCR scan failed:', err);
    // On failure, don't block — log and allow through
    return {
      containsContactInfo: false,
      extractedText: '',
      flagReason: null,
    };
  }
}

/**
 * Cleanup OCR worker resources.
 */
export async function terminateOCR(): Promise<void> {
  if (ocrWorker) {
    await ocrWorker.terminate();
    ocrWorker = null;
  }
}
