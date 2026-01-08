import fs from 'fs';
import path from 'path';

/**
 * Custom error class for API errors
 */
export class ApiError extends Error {
  constructor(message, url, statusCode = null, cause = null) {
    super(message);
    this.name = 'ApiError';
    this.url = url;
    this.statusCode = statusCode;
    this.cause = cause;
  }
}

/**
 * Custom error class for network errors
 */
export class NetworkError extends Error {
  constructor(message, url, cause = null) {
    super(message);
    this.name = 'NetworkError';
    this.url = url;
    this.cause = cause;
  }
}

/**
 * Validates a URL string
 * @param {string} url - URL to validate
 * @throws {ApiError} When URL is invalid
 */
function validateUrl(url) {
  if (!url || typeof url !== 'string') {
    throw new ApiError('URL must be a non-empty string', url);
  }

  try {
    new URL(url);
  } catch {
    throw new ApiError(`Invalid URL format: "${url}"`, url);
  }
}

/**
 * Fetches data from an API endpoint
 * @param {string} url - API endpoint URL
 * @param {object} options - Optional fetch options
 * @returns {Promise<any>} Parsed JSON response
 * @throws {ApiError} When request fails or response is not OK
 * @throws {NetworkError} When network is unavailable
 */
export async function fetchData(url, options = {}) {
  validateUrl(url);

  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      throw new NetworkError(
        `Network request failed: Unable to reach ${url}. Check your internet connection.`,
        url,
        error
      );
    }
    throw new NetworkError(
      `Network error while fetching ${url}: ${error.message}`,
      url,
      error
    );
  }

  if (!response.ok) {
    let errorBody = '';
    try {
      errorBody = await response.text();
    } catch {
      // Ignore error reading body
    }

    const statusMessages = {
      400: 'Bad Request - The server could not understand the request',
      401: 'Unauthorized - Authentication is required',
      403: 'Forbidden - You do not have permission to access this resource',
      404: 'Not Found - The requested resource does not exist',
      429: 'Too Many Requests - Rate limit exceeded, please try again later',
      500: 'Internal Server Error - The server encountered an error',
      502: 'Bad Gateway - The server received an invalid response',
      503: 'Service Unavailable - The server is temporarily unavailable',
      504: 'Gateway Timeout - The server did not respond in time'
    };

    const statusMessage = statusMessages[response.status] || `HTTP ${response.status}`;
    throw new ApiError(
      `Request to ${url} failed: ${statusMessage}${errorBody ? `. Response: ${errorBody.substring(0, 200)}` : ''}`,
      url,
      response.status
    );
  }

  const contentType = response.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    const text = await response.text();
    throw new ApiError(
      `Expected JSON response from ${url}, but received ${contentType || 'unknown content type'}`,
      url,
      response.status
    );
  }

  try {
    return await response.json();
  } catch (error) {
    throw new ApiError(
      `Failed to parse JSON response from ${url}: ${error.message}`,
      url,
      response.status,
      error
    );
  }
}

/**
 * Posts data to an API endpoint
 * @param {string} url - API endpoint URL
 * @param {any} payload - Data to send in request body
 * @returns {Promise<any>} Parsed JSON response
 * @throws {ApiError} When request fails or response is not OK
 * @throws {NetworkError} When network is unavailable
 */
export async function postData(url, payload) {
  validateUrl(url);

  if (payload === undefined) {
    throw new ApiError('Payload cannot be undefined', url);
  }

  let jsonBody;
  try {
    jsonBody = JSON.stringify(payload);
  } catch (error) {
    throw new ApiError(
      `Failed to serialize payload to JSON: ${error.message}`,
      url,
      null,
      error
    );
  }

  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: jsonBody
    });
  } catch (error) {
    throw new NetworkError(
      `Network error while posting to ${url}: ${error.message}`,
      url,
      error
    );
  }

  if (!response.ok) {
    let errorBody = '';
    try {
      errorBody = await response.text();
    } catch {
      // Ignore error reading body
    }

    if (response.status === 422 || response.status === 400) {
      throw new ApiError(
        `Validation error from ${url}: ${errorBody || 'Invalid request data'}`,
        url,
        response.status
      );
    }

    throw new ApiError(
      `POST request to ${url} failed with status ${response.status}: ${errorBody.substring(0, 200) || 'No error details'}`,
      url,
      response.status
    );
  }

  try {
    return await response.json();
  } catch (error) {
    throw new ApiError(
      `Failed to parse JSON response from ${url}: ${error.message}`,
      url,
      response.status,
      error
    );
  }
}

/**
 * Fetches data with retry logic and exponential backoff
 * @param {string} url - API endpoint URL
 * @param {object} options - Retry options
 * @param {number} options.maxRetries - Maximum number of retry attempts (default: 3)
 * @param {number} options.baseDelay - Base delay in ms for exponential backoff (default: 1000)
 * @param {number[]} options.retryableStatuses - HTTP status codes that should trigger retry
 * @returns {Promise<any>} Parsed JSON response
 * @throws {ApiError} When all retry attempts fail
 */
export async function fetchWithRetry(url, options = {}) {
  const {
    maxRetries = 3,
    baseDelay = 1000,
    retryableStatuses = [408, 429, 500, 502, 503, 504]
  } = options;

  validateUrl(url);

  if (maxRetries < 1 || maxRetries > 10) {
    throw new ApiError(
      `Invalid maxRetries value: ${maxRetries}. Must be between 1 and 10`,
      url
    );
  }

  const errors = [];

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url);

      if (!response.ok) {
        const shouldRetry = retryableStatuses.includes(response.status);

        if (shouldRetry && attempt < maxRetries) {
          const delay = baseDelay * Math.pow(2, attempt - 1);
          errors.push({
            attempt,
            status: response.status,
            message: `HTTP ${response.status}`
          });
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }

        throw new ApiError(
          `Request failed with status ${response.status}`,
          url,
          response.status
        );
      }

      return await response.json();
    } catch (error) {
      const isLastAttempt = attempt === maxRetries;

      if (error instanceof ApiError && isLastAttempt) {
        throw new ApiError(
          `All ${maxRetries} attempts failed for ${url}. Last error: ${error.message}. ` +
          `Previous errors: ${errors.map(e => `Attempt ${e.attempt}: ${e.message}`).join('; ')}`,
          url,
          error.statusCode,
          error
        );
      }

      if (error.name === 'TypeError' || error instanceof NetworkError) {
        errors.push({
          attempt,
          message: `Network error: ${error.message}`
        });

        if (isLastAttempt) {
          throw new NetworkError(
            `All ${maxRetries} attempts failed for ${url} due to network errors. ` +
            `Errors: ${errors.map(e => `Attempt ${e.attempt}: ${e.message}`).join('; ')}`,
            url,
            error
          );
        }

        const delay = baseDelay * Math.pow(2, attempt - 1);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }

      throw error;
    }
  }
}

/**
 * Fetches multiple URLs in parallel with error handling
 * @param {string[]} urls - Array of URLs to fetch
 * @param {object} options - Fetch options
 * @param {boolean} options.failFast - If true, fails immediately on first error (default: false)
 * @returns {Promise<{results: any[], errors: {url: string, error: Error}[]}>} Results and errors
 * @throws {ApiError} When urls is invalid or empty
 */
export async function fetchMultiple(urls, options = {}) {
  const { failFast = false } = options;

  if (!Array.isArray(urls)) {
    throw new ApiError(
      `Expected array of URLs, received ${typeof urls}`,
      null
    );
  }

  if (urls.length === 0) {
    throw new ApiError('URLs array cannot be empty', null);
  }

  for (const url of urls) {
    validateUrl(url);
  }

  if (failFast) {
    try {
      const results = await Promise.all(
        urls.map(url => fetchData(url))
      );
      return { results, errors: [] };
    } catch (error) {
      throw error;
    }
  }

  const settledResults = await Promise.allSettled(
    urls.map(async (url) => {
      try {
        return await fetchData(url);
      } catch (error) {
        throw { url, error };
      }
    })
  );

  const results = [];
  const errors = [];

  settledResults.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      results.push(result.value);
    } else {
      const { url, error } = result.reason;
      errors.push({ url: url || urls[index], error });
    }
  });

  if (results.length === 0 && errors.length > 0) {
    throw new ApiError(
      `All ${urls.length} requests failed. Errors: ${errors.map(e => `${e.url}: ${e.error.message}`).join('; ')}`,
      null
    );
  }

  return { results, errors };
}

/**
 * Downloads a file from URL
 * @param {string} url - URL to download from
 * @param {string} destination - Local file path to save to
 * @returns {Promise<{size: number, path: string}>} Download result
 * @throws {ApiError} When download fails
 * @throws {NetworkError} When network is unavailable
 */
export async function downloadFile(url, destination) {
  validateUrl(url);

  if (!destination || typeof destination !== 'string') {
    throw new ApiError('Destination path must be a non-empty string', url);
  }

  let response;
  try {
    response = await fetch(url);
  } catch (error) {
    throw new NetworkError(
      `Failed to download file from ${url}: ${error.message}`,
      url,
      error
    );
  }

  if (!response.ok) {
    throw new ApiError(
      `Failed to download file from ${url}: HTTP ${response.status}`,
      url,
      response.status
    );
  }

  let buffer;
  try {
    buffer = await response.arrayBuffer();
  } catch (error) {
    throw new ApiError(
      `Failed to read response body from ${url}: ${error.message}`,
      url,
      null,
      error
    );
  }

  if (buffer.byteLength === 0) {
    throw new ApiError(
      `Downloaded file from ${url} is empty`,
      url,
      response.status
    );
  }

  try {
    const destDir = path.dirname(destination);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }

    fs.writeFileSync(destination, Buffer.from(buffer));

    return {
      size: buffer.byteLength,
      path: destination
    };
  } catch (error) {
    if (error.code === 'EACCES') {
      throw new ApiError(
        `Permission denied writing to ${destination}`,
        url,
        null,
        error
      );
    }
    if (error.code === 'ENOSPC') {
      throw new ApiError(
        `No space left on device to save file to ${destination}`,
        url,
        null,
        error
      );
    }
    throw new ApiError(
      `Failed to save downloaded file to ${destination}: ${error.message}`,
      url,
      null,
      error
    );
  }
}
