export const ALLOWED_STUDENT_EMAIL_DOMAIN = 'srishakthi.ac.in';
export const STUDENT_DOMAIN_ERROR =
  'Please use your official college email address ending with @srishakthi.ac.in.';

export function normalizeAndValidateStudentEmail(email) {
  const cleaned = String(email || '').trim().toLowerCase();
  const parts = cleaned.split('@');
  if (parts.length !== 2 || !parts[0] || parts[1] !== ALLOWED_STUDENT_EMAIL_DOMAIN) {
    return { valid: false, normalized: cleaned, error: STUDENT_DOMAIN_ERROR };
  }
  return { valid: true, normalized: cleaned, error: '' };
}
