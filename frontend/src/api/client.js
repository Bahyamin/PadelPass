export const SERVER_UNREACHABLE = 'Could not reach the server, try again later';

// Sends a request to the API and returns [data, null] on success, or
// [null, message] with the message of the API (its { error: { message } }
// format) or SERVER_UNREACHABLE when the server does not answer.
// options: the options of fetch (method, headers, body); none for a GET.
export async function callApi(url, options) {
  try {
    const res = options ? await fetch(url, options) : await fetch(url);
    const data = await res.json();
    return res.ok ? [data, null] : [null, data.error.message];
  } catch {
    return [null, SERVER_UNREACHABLE];
  }
}

// The same for a JSON body: sendJson('/api/x', { a: 1 }) sends a POST.
export function sendJson(url, body, method = 'POST') {
  return callApi(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
