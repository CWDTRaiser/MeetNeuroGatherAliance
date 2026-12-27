// Only trust identity supplied by Sites. Preserve the original owner's slot
// on devices where only the verified email was previously available.
export function ownerSlot(headers, configuredEmail) {
  const email = headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
  const owner = configuredEmail?.trim().toLowerCase();
  if (owner && email === owner) return {userId:"private-owner-v1", email};
  const id = headers.get("oai-authenticated-user-id")?.trim();
  if (!id) return null;
  return {userId:"player-v1-" + encodeURIComponent(id), email: email || ""};
}
