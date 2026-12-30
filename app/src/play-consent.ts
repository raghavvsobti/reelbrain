/** Approval is session-only; a different provider route always requires another confirmation. */
export function mayDispatch(play: boolean, approved: string | undefined, route: string): boolean {
  return !play || approved === route;
}
export function routeIdentity(provider: string, configured: readonly string[]): string {
  return JSON.stringify([provider, [...configured].sort()]);
}

/** A queued page must be eligible for delivery; a running approved job may finish. */
export function pageWorkActive(state: string, play: boolean, approved: string | undefined, route: string): boolean {
  return state === "building" || (state === "queued" && mayDispatch(play, approved, route));
}
