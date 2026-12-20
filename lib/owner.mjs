// Sites first enforces the private, single-owner audience. Only use the
// authenticated email from dispatch, never a form field or a client cookie.
// Some owner requests have no site user ID. Use one site-local save slot for
// the confirmed owner on every device; reject every other identity.
export function ownerSlot(headers, configuredEmail) {
  const email = headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
  const owner = configuredEmail?.trim().toLowerCase();
  if (!email || !owner || email !== owner) return null;
  return { userId:"private-owner-v1", email };
}
