/*
 * Where to go after signing in.
 *
 * RequireAuth remembers the page someone was sent to /login from (`from`) and who was
 * signed in there (`fromUserId`; null when unknown, e.g. a link opened while signed out).
 * The page is reopened only for that same user: anyone else may belong to another
 * workspace, where it would answer 404. The demo always starts on the home page.
 */
export function loginRedirectPath({ state, userId, isDemo }) {
  const { from, fromUserId } = state ?? {};
  if (!from || isDemo) return '/';
  if (fromUserId && fromUserId !== userId) return '/';
  return `${from.pathname}${from.search ?? ''}`;
}
