/** Google Safe Browsing v4 reputation check. Skipped (fail-open) without an API key. */
export async function checkUrlSafety(url, apiKey) {
  if (!apiKey) return { checked: false, safe: true };
  try {
    const res = await fetch(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client: { clientId: 'ai-content-detector', clientVersion: '0.1.0' },
        threatInfo: {
          threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
          platformTypes: ['ANY_PLATFORM'],
          threatEntryTypes: ['URL'],
          threatEntries: [{ url }],
        },
      }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return { checked: false, safe: true };
    const body = await res.json();
    return { checked: true, safe: !(body.matches && body.matches.length) };
  } catch {
    return { checked: false, safe: true };
  }
}
