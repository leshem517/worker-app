/**
 * The terms people must accept before using the app.
 *
 * OFF for now: the text is with the lawyer. To turn it on, publish the
 * approved terms and privacy pages in all five languages, then set:
 *   { version: "2027-01-01", terms: "legal/terms", privacy: "legal/privacy" }
 * Changing the version later asks everyone to accept again.
 */
export const LEGAL: { version: string; terms: string; privacy: string } | null = null;
