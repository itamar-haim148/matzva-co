/** Partial-lead rules shared by the client hook and the server routes. */
export const PARTIAL_ID = /^[a-z0-9-]{8,64}$/i;

export const normalizePhone = (v: string) => v.replace(/[\s().-]/g, "");

export const validContact = (name: string, phone: string) =>
  name.trim().length >= 2 && name.trim().length <= 80 && /^(0\d{8,9}|\+?972\d{8,9})$/.test(normalizePhone(phone));

/** Collapses whitespace and control / bidi characters, for names, phones and subjects. */
export const oneLine = (v: string) => v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\s]+/g, " ").trim();
