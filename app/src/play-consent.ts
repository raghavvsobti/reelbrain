/** Approval is session-only; a different provider route always requires another confirmation. */
export function mayDispatch(play: boolean, approved: string | undefined, route: string): boolean {
  return !play || approved === route;
}
export function routeIdentity(provider: string, configured: readonly string[]): string {
  return JSON.stringify([provider, [...configured].sort()]);
}
