/**
 * Text Sanitizer — Detect and redact contact information
 * 
 * Detects: phone numbers, email addresses, URLs, UPI IDs,
 * and other off-platform payment/contact handles.
 */

// Phone numbers: Indian (+91), international formats
const PHONE_REGEX = /(?:\+?\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}/g;

// Email addresses
const EMAIL_REGEX = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;

// URLs (http, https, www)
const URL_REGEX = /(?:https?:\/\/|www\.)[^\s<>\"']+/gi;

// UPI IDs (e.g., user@paytm, user@upi, user@ybl)
const UPI_REGEX = /[a-zA-Z0-9._\-]+@[a-zA-Z]{2,}/g;

// Social media handles (@username patterns with platform hints)
const SOCIAL_HANDLE_REGEX = /(?:(?:instagram|insta|ig|whatsapp|wa|telegram|tg|signal|fb|facebook|snap|snapchat|twitter|x)\s*[:@]?\s*)[a-zA-Z0-9._]{2,}/gi;

// Spelled-out numbers to prevent evasion (e.g., "nine eight seven...")
const SPELLED_NUMBERS = /(?:zero|one|two|three|four|five|six|seven|eight|nine|oh)\s+(?:zero|one|two|three|four|five|six|seven|eight|nine|oh)\s+(?:zero|one|two|three|four|five|six|seven|eight|nine|oh)/gi;

// Payment app mentions with numbers
const PAYMENT_APP_REGEX = /(?:gpay|phonepe|paytm|paypal|venmo|cash\s*app)\s*[:@\-]?\s*\S+/gi;

export interface SanitizationResult {
  sanitizedContent: string;
  isFlagged: boolean;
  flagReason: string | null;
  interceptedPatterns: string[];
}

/**
 * Sanitize text content to remove contact information and payment handles.
 */
export function sanitizeText(content: string): SanitizationResult {
  const interceptedPatterns: string[] = [];
  let sanitized = content;
  let isFlagged = false;

  // Check each pattern
  const patterns: { regex: RegExp; label: string }[] = [
    { regex: PHONE_REGEX, label: 'PHONE' },
    { regex: EMAIL_REGEX, label: 'EMAIL' },
    { regex: URL_REGEX, label: 'URL' },
    { regex: UPI_REGEX, label: 'UPI' },
    { regex: SOCIAL_HANDLE_REGEX, label: 'SOCIAL_HANDLE' },
    { regex: SPELLED_NUMBERS, label: 'SPELLED_NUMBER' },
    { regex: PAYMENT_APP_REGEX, label: 'PAYMENT_APP' },
  ];

  for (const { regex, label } of patterns) {
    const matches = sanitized.match(regex);
    if (matches) {
      for (const match of matches) {
        // Skip very short matches (likely false positives for UPI regex matching emails)
        if (label === 'UPI' && match.includes('@') && EMAIL_REGEX.test(match)) {
          continue;
        }
        interceptedPatterns.push(`${label}: ${match}`);
        isFlagged = true;
      }
      // Replace matches with redaction marker
      sanitized = sanitized.replace(regex, '[REDACTED]');
    }
  }

  return {
    sanitizedContent: sanitized,
    isFlagged,
    flagReason: isFlagged ? 'CONTACT_INFO_INTERCEPTED' : null,
    interceptedPatterns,
  };
}

/**
 * Quick check if content contains potential contact info.
 * Used for preview/warning before full sanitization.
 */
export function containsContactInfo(content: string): boolean {
  return PHONE_REGEX.test(content)
    || EMAIL_REGEX.test(content)
    || URL_REGEX.test(content)
    || UPI_REGEX.test(content)
    || SOCIAL_HANDLE_REGEX.test(content)
    || PAYMENT_APP_REGEX.test(content);
}
