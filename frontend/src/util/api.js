export async function request(path, options = {}) {
  const headers = {
    ...options.headers
  };
  const token = sessionStorage.getItem('token');

  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    ...options,
    headers: headers
  });
  const responseBody = await response.text();
  let data;

  try {
    data = responseBody ? JSON.parse(responseBody) : {};
  } catch {
    throw new Error('The server returned an invalid response');
  }

  if (!response.ok) {
    const error = new Error(data.message || 'The request could not be completed');
    error.status = response.status;
    error.data = data.data;
    throw error;
  }

  return data;
}

export function getErrorMessage(error) {
  if (error.status === 422 && Array.isArray(error.data) && error.data.length > 0) {
    return error.data[0].msg;
  }

  return error.message;
}
