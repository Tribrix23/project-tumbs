// Finish server logout before discarding the local profile. A full document
// replacement also discards the App Router's cached login/dashboard state.
export async function signOutStudent(options: {
  request: typeof fetch;
  clearProfile: () => void;
  replace: (path: string) => void;
}) {
  // Call fetch as a standalone function, not a method of this options object.
  // Browser implementations reject an unrelated receiver (Illegal invocation).
  const request = options.request;
  const response = await request("/api/student/logout", {
    method: "POST", cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok || (await response.json()).success !== true) throw new Error("Logout failed");
  try { options.clearProfile(); } catch { /* Cookie is cleared even if browser storage is unavailable. */ }
  options.replace("/");
}
