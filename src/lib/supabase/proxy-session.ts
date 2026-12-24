import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authCookieOptions, supabasePublicKey, supabaseUrl } from "./config";
import { signInStateFrom } from "./sign-in-state";

// Renews a sign-in that has run out and passes the new cookies on to the page and the browser.
// `requestHeaders` carries the CSP nonce set by the proxy.
//
// For a page it goes to the sign-in service only to renew. It does NOT check that the sign-in is
// genuine and never lets anyone in: every signed-in page does that (requireSignedIn), and the
// database checks again on each request.
//
// For a request that changes data it also asks the service whether the sign-in is still open.
// The database cannot tell: it accepts a sign-in for up to an hour after it was ended (by a
// password change, or "sign out everywhere"). An ended sign-in is treated as no sign-in: its
// cookies are dropped from the request and from the browser, and the request goes on signed
// out, where the database refuses it. If the service fails or does not answer within a few
// seconds, nothing changes here.
const SESSION_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;
const READS = new Set(["GET", "HEAD", "OPTIONS"]);

export async function refreshSession(request: NextRequest, requestHeaders: Headers): Promise<NextResponse> {
  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const supabase = createServerClient(supabaseUrl(), supabasePublicKey(), {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        requestHeaders.set("cookie", request.cookies.toString());
        response = NextResponse.next({ request: { headers: requestHeaders } });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  const { data } = await supabase.auth.getSession();
  if (!data.session || READS.has(request.method)) return response;

  // Only a clear "no" from the service ends the sign-in here; a failure or a slow answer does not.
  if ((await signInStateFrom(supabase.auth.getUser(data.session.access_token))) !== "out") return response;
  const names = request.cookies.getAll().map((c) => c.name).filter((name) => SESSION_COOKIE.test(name));
  for (const name of names) request.cookies.delete(name);
  requestHeaders.set("cookie", request.cookies.toString());
  response = NextResponse.next({ request: { headers: requestHeaders } });
  for (const name of names) response.cookies.set(name, "", { ...authCookieOptions, maxAge: 0 });
  return response;
}
