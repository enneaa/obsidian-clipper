/**
 * Cloud targets authenticate with explicit headers (Basic, Bearer, SigV4), so
 * ambient credentials must never be attached.
 *
 * Chrome holds a 401 response forever when a request carries credentials and
 * the server answers with an auth challenge: the fetch promise never settles
 * and the popup shows no error. Sending `credentials: 'omit'` makes the 401
 * resolve normally, and it also keeps cookies away from third-party hosts.
 */
export function cloudFetch(input: string, init: RequestInit = {}): Promise<Response> {
	return fetch(input, { credentials: 'omit', ...init });
}
