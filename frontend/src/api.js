// Every call to the server goes through here.
const TOKEN = 'viva-token';

export const token = {
  get: () => localStorage.getItem(TOKEN),
  set: value => localStorage.setItem(TOKEN, value),
  clear: () => localStorage.removeItem(TOKEN),
};

// Django sends either {detail: "..."} or {field: ["..."]}. Turn both into one sentence.
function messageFrom(data, status) {
  if (typeof data?.detail === 'string') return data.detail;
  const first = data && Object.values(data).flat()[0];
  if (typeof first === 'string') return first;
  return `The library server did not answer properly (error ${status}). Try again.`;
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token.get()) headers.Authorization = `Bearer ${token.get()}`;

  let reply;
  try {
    reply = await fetch(`/api/${path}`, { method, headers, body: body && JSON.stringify(body) });
  } catch {
    throw new Error('Cannot reach the library server. Check that it is running.');
  }
  const data = reply.status === 204 ? null : await reply.json().catch(() => null);
  if (!reply.ok) {
    const problem = new Error(messageFrom(data, reply.status));
    problem.status = reply.status;
    throw problem;
  }
  return data;
}
