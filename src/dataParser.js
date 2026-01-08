/**
 * Custom error class for parsing errors
 */
export class ParseError extends Error {
  constructor(message, parser, input = null, cause = null) {
    super(message);
    this.name = 'ParseError';
    this.parser = parser;
    this.input = input;
    this.cause = cause;
  }
}

/**
 * Parses a JSON string
 * @param {string} jsonString - JSON string to parse
 * @returns {any} Parsed JSON value
 * @throws {ParseError} When input is invalid JSON
 */
export function parseJSON(jsonString) {
  if (jsonString === null || jsonString === undefined) {
    throw new ParseError(
      'Cannot parse null or undefined as JSON',
      'parseJSON',
      jsonString
    );
  }

  if (typeof jsonString !== 'string') {
    throw new ParseError(
      `Expected string input, received ${typeof jsonString}`,
      'parseJSON',
      jsonString
    );
  }

  if (jsonString.trim() === '') {
    throw new ParseError(
      'Cannot parse empty string as JSON',
      'parseJSON',
      jsonString
    );
  }

  try {
    return JSON.parse(jsonString);
  } catch (error) {
    throw new ParseError(
      `Invalid JSON: ${error.message}`,
      'parseJSON',
      jsonString.length > 100 ? jsonString.substring(0, 100) + '...' : jsonString,
      error
    );
  }
}

/**
 * Parses a CSV string into array of objects
 * @param {string} csvString - CSV string to parse
 * @returns {Array<object>} Array of objects with header keys
 * @throws {ParseError} When input is empty or malformed
 */
export function parseCSV(csvString) {
  if (!csvString || typeof csvString !== 'string') {
    throw new ParseError(
      'CSV input must be a non-empty string',
      'parseCSV',
      csvString
    );
  }

  const lines = csvString.split('\n').filter(line => line.trim() !== '');

  if (lines.length === 0) {
    throw new ParseError(
      'CSV input contains no data rows',
      'parseCSV',
      csvString
    );
  }

  if (lines.length === 1) {
    throw new ParseError(
      'CSV input contains only headers, no data rows',
      'parseCSV',
      csvString
    );
  }

  const headers = lines[0].split(',').map(h => h.trim());

  if (headers.length === 0 || headers.every(h => h === '')) {
    throw new ParseError(
      'CSV headers are empty or invalid',
      'parseCSV',
      lines[0]
    );
  }

  const duplicateHeaders = headers.filter((h, i) => headers.indexOf(h) !== i);
  if (duplicateHeaders.length > 0) {
    throw new ParseError(
      `Duplicate CSV headers found: ${[...new Set(duplicateHeaders)].join(', ')}`,
      'parseCSV',
      lines[0]
    );
  }

  const results = [];
  const errors = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    const values = line.split(',');

    if (values.length !== headers.length) {
      errors.push({
        line: i + 1,
        expected: headers.length,
        received: values.length
      });
      continue;
    }

    const obj = {};
    headers.forEach((header, index) => {
      obj[header] = values[index]?.trim() ?? '';
    });
    results.push(obj);
  }

  if (results.length === 0 && errors.length > 0) {
    throw new ParseError(
      `All CSV rows have column count mismatches. Expected ${headers.length} columns. ` +
      `Row errors: ${errors.map(e => `Row ${e.line}: got ${e.received} columns`).join('; ')}`,
      'parseCSV',
      csvString
    );
  }

  return results;
}

/**
 * Parses a date string into Date object
 * @param {string} dateString - Date string to parse
 * @returns {Date} Parsed Date object
 * @throws {ParseError} When date is invalid
 */
export function parseDate(dateString) {
  if (dateString === null || dateString === undefined) {
    throw new ParseError(
      'Date input cannot be null or undefined',
      'parseDate',
      dateString
    );
  }

  if (typeof dateString !== 'string') {
    throw new ParseError(
      `Expected string input, received ${typeof dateString}`,
      'parseDate',
      dateString
    );
  }

  if (dateString.trim() === '') {
    throw new ParseError(
      'Date input cannot be an empty string',
      'parseDate',
      dateString
    );
  }

  const date = new Date(dateString);

  if (isNaN(date.getTime())) {
    throw new ParseError(
      `Invalid date format: "${dateString}". Expected formats like "2024-01-15", "January 15, 2024", or ISO 8601`,
      'parseDate',
      dateString
    );
  }

  return date;
}

/**
 * Parses a number from string
 * @param {string|number} value - Value to parse as number
 * @returns {number} Parsed number
 * @throws {ParseError} When value cannot be parsed as a valid number
 */
export function parseNumber(value) {
  if (value === null || value === undefined) {
    throw new ParseError(
      'Number input cannot be null or undefined',
      'parseNumber',
      value
    );
  }

  if (typeof value === 'number') {
    if (isNaN(value)) {
      throw new ParseError(
        'Input is NaN (Not a Number)',
        'parseNumber',
        value
      );
    }
    return value;
  }

  if (typeof value !== 'string') {
    throw new ParseError(
      `Expected string or number input, received ${typeof value}`,
      'parseNumber',
      value
    );
  }

  const trimmed = value.trim();

  if (trimmed === '') {
    throw new ParseError(
      'Cannot parse empty string as number',
      'parseNumber',
      value
    );
  }

  const result = Number(trimmed);

  if (isNaN(result)) {
    throw new ParseError(
      `Cannot parse "${trimmed}" as a number`,
      'parseNumber',
      value
    );
  }

  if (!isFinite(result)) {
    throw new ParseError(
      `Parsed value is not a finite number: ${result}`,
      'parseNumber',
      value
    );
  }

  return result;
}

/**
 * Extracts nested property from object using dot notation
 * @param {object} obj - Object to extract from
 * @param {string} path - Dot-notation path (e.g., "user.profile.name")
 * @returns {any} Value at the specified path
 * @throws {ParseError} When path is invalid or property doesn't exist
 */
export function getNestedProperty(obj, path) {
  if (obj === null || obj === undefined) {
    throw new ParseError(
      'Cannot get property from null or undefined object',
      'getNestedProperty',
      null
    );
  }

  if (typeof obj !== 'object') {
    throw new ParseError(
      `Expected object, received ${typeof obj}`,
      'getNestedProperty',
      obj
    );
  }

  if (!path || typeof path !== 'string') {
    throw new ParseError(
      'Path must be a non-empty string',
      'getNestedProperty',
      path
    );
  }

  const keys = path.split('.');
  let current = obj;
  const traversedPath = [];

  for (const key of keys) {
    if (key === '') {
      throw new ParseError(
        `Invalid path "${path}": contains empty key segment`,
        'getNestedProperty',
        path
      );
    }

    traversedPath.push(key);

    if (current === null || current === undefined) {
      throw new ParseError(
        `Cannot read property "${key}" of ${current} at path "${traversedPath.slice(0, -1).join('.')}"`,
        'getNestedProperty',
        path
      );
    }

    if (typeof current !== 'object') {
      throw new ParseError(
        `Cannot access property "${key}" on non-object value at path "${traversedPath.slice(0, -1).join('.')}"`,
        'getNestedProperty',
        path
      );
    }

    if (!(key in current)) {
      throw new ParseError(
        `Property "${key}" does not exist at path "${traversedPath.join('.')}"`,
        'getNestedProperty',
        path
      );
    }

    current = current[key];
  }

  return current;
}

/**
 * Parses URL query parameters
 * @param {string} url - URL containing query parameters
 * @returns {object} Object with parameter key-value pairs
 * @throws {ParseError} When URL is invalid or has no query parameters
 */
export function parseQueryParams(url) {
  if (!url || typeof url !== 'string') {
    throw new ParseError(
      'URL must be a non-empty string',
      'parseQueryParams',
      url
    );
  }

  const parts = url.split('?');

  if (parts.length < 2 || !parts[1]) {
    throw new ParseError(
      `URL does not contain query parameters: "${url}"`,
      'parseQueryParams',
      url
    );
  }

  const queryString = parts[1].split('#')[0];

  if (!queryString) {
    throw new ParseError(
      'Query string is empty',
      'parseQueryParams',
      url
    );
  }

  const params = {};
  const pairs = queryString.split('&');

  for (const pair of pairs) {
    if (!pair) continue;

    const [rawKey, ...valueParts] = pair.split('=');
    const rawValue = valueParts.join('=');

    if (!rawKey) {
      throw new ParseError(
        `Invalid query parameter format: "${pair}"`,
        'parseQueryParams',
        url
      );
    }

    try {
      const key = decodeURIComponent(rawKey);
      const value = rawValue !== undefined ? decodeURIComponent(rawValue) : '';
      params[key] = value;
    } catch (error) {
      throw new ParseError(
        `Failed to decode query parameter "${pair}": ${error.message}`,
        'parseQueryParams',
        url,
        error
      );
    }
  }

  return params;
}
