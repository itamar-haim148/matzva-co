/** Partial-lead rules shared by the client hook and the server routes. */
export const PARTIAL_ID = /^[a-z0-9-]{8,64}$/i;

export const normalizePhone = (v: string) => v.replace(/[\s().-]/g, "");

export const validContact = (name: string, phone: string) =>
  name.trim().length >= 2 && name.trim().length <= 80 && /^(0\d{8,9}|\+?972\d{8,9})$/.test(normalizePhone(phone));
