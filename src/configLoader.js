import fs from 'fs';
import path from 'path';

/**
 * Custom error class for configuration errors
 */
export class ConfigError extends Error {
  constructor(message, configPath = null, missingKeys = [], cause = null) {
    super(message);
    this.name = 'ConfigError';
    this.configPath = configPath;
    this.missingKeys = missingKeys;
    this.cause = cause;
  }
}

/**
 * Custom error class for environment variable errors
 */
export class EnvError extends Error {
  constructor(message, missingVars = []) {
    super(message);
    this.name = 'EnvError';
    this.missingVars = missingVars;
  }
}

/**
 * Loads application configuration from a JSON file
 * @param {string} configPath - Path to configuration file
 * @param {object} options - Optional configuration options
 * @param {string[]} options.requiredKeys - Keys that must be present in config
 * @returns {object} Configuration object with port, database, apiKey, logLevel
 * @throws {ConfigError} When config file is missing, invalid, or incomplete
 */
export function loadConfig(configPath, options = {}) {
  const { requiredKeys = [] } = options;

  if (!configPath || typeof configPath !== 'string') {
    throw new ConfigError(
      'Configuration file path must be a non-empty string',
      configPath
    );
  }

  // Check if file exists
  if (!fs.existsSync(configPath)) {
    throw new ConfigError(
      `Configuration file not found: ${configPath}`,
      configPath
    );
  }

  // Read file content
  let content;
  try {
    content = fs.readFileSync(configPath, 'utf-8');
  } catch (error) {
    if (error.code === 'EACCES') {
      throw new ConfigError(
        `Permission denied reading configuration file: ${configPath}`,
        configPath,
        [],
        error
      );
    }
    throw new ConfigError(
      `Failed to read configuration file: ${error.message}`,
      configPath,
      [],
      error
    );
  }

  // Parse JSON
  let config;
  try {
    config = JSON.parse(content);
  } catch (error) {
    throw new ConfigError(
      `Invalid JSON in configuration file ${configPath}: ${error.message}`,
      configPath,
      [],
      error
    );
  }

  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new ConfigError(
      `Configuration must be a JSON object, received: ${Array.isArray(config) ? 'array' : typeof config}`,
      configPath
    );
  }

  // Extract and validate configuration values
  const result = {};
  const missingKeys = [];

  // Port
  if (config.port !== undefined) {
    const port = parseInt(config.port, 10);
    if (isNaN(port) || port < 1 || port > 65535) {
      throw new ConfigError(
        `Invalid port value: "${config.port}". Port must be a number between 1 and 65535`,
        configPath,
        ['port']
      );
    }
    result.port = port;
  } else {
    missingKeys.push('port');
  }

  // Database URL
  if (config.database?.url !== undefined) {
    if (typeof config.database.url !== 'string' || !config.database.url.trim()) {
      throw new ConfigError(
        'Database URL must be a non-empty string',
        configPath,
        ['database.url']
      );
    }
    result.database = config.database.url;
  } else {
    missingKeys.push('database.url');
  }

  // API Key
  if (config.api?.key !== undefined) {
    if (typeof config.api.key !== 'string') {
      throw new ConfigError(
        'API key must be a string',
        configPath,
        ['api.key']
      );
    }
    result.apiKey = config.api.key;
  } else {
    missingKeys.push('api.key');
  }

  // Log Level
  if (config.logging?.level !== undefined) {
    const validLevels = ['debug', 'info', 'warn', 'error', 'fatal'];
    const level = String(config.logging.level).toLowerCase();
    if (!validLevels.includes(level)) {
      throw new ConfigError(
        `Invalid log level: "${config.logging.level}". Valid levels: ${validLevels.join(', ')}`,
        configPath,
        ['logging.level']
      );
    }
    result.logLevel = level;
  } else {
    missingKeys.push('logging.level');
  }

  // Check for required keys
  const allMissingRequired = missingKeys.filter(key =>
    requiredKeys.length === 0 || requiredKeys.includes(key)
  );

  if (requiredKeys.length > 0 && allMissingRequired.length > 0) {
    throw new ConfigError(
      `Missing required configuration keys: ${allMissingRequired.join(', ')}`,
      configPath,
      allMissingRequired
    );
  }

  return result;
}

/**
 * Validates that required environment variables are set
 * @param {string[]} requiredVars - Array of required environment variable names
 * @returns {object} Object with environment variable values
 * @throws {EnvError} When required variables are missing
 */
export function validateEnv(requiredVars) {
  if (!Array.isArray(requiredVars)) {
    throw new EnvError(
      `Required variables must be an array, received: ${typeof requiredVars}`
    );
  }

  if (requiredVars.length === 0) {
    throw new EnvError('Required variables array cannot be empty');
  }

  const config = {};
  const missingVars = [];
  const emptyVars = [];

  for (const varName of requiredVars) {
    if (typeof varName !== 'string' || !varName.trim()) {
      throw new EnvError(
        `Invalid variable name in requiredVars: "${varName}". Variable names must be non-empty strings`
      );
    }

    const value = process.env[varName];

    if (value === undefined) {
      missingVars.push(varName);
    } else if (value.trim() === '') {
      emptyVars.push(varName);
    } else {
      config[varName] = value;
    }
  }

  if (missingVars.length > 0 || emptyVars.length > 0) {
    const messages = [];
    if (missingVars.length > 0) {
      messages.push(`Missing: ${missingVars.join(', ')}`);
    }
    if (emptyVars.length > 0) {
      messages.push(`Empty: ${emptyVars.join(', ')}`);
    }

    throw new EnvError(
      `Environment variable validation failed. ${messages.join('. ')}`,
      [...missingVars, ...emptyVars]
    );
  }

  return config;
}

/**
 * Checks if an object has circular references
 * @param {object} obj - Object to check
 * @param {WeakSet} seen - Set of already seen objects
 * @returns {boolean} True if circular reference detected
 */
function hasCircularReference(obj, seen = new WeakSet()) {
  if (obj && typeof obj === 'object') {
    if (seen.has(obj)) {
      return true;
    }
    seen.add(obj);
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        if (hasCircularReference(obj[key], seen)) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Deep merges objects safely
 * @param {object} target - Target object
 * @param {object} source - Source object
 * @param {number} depth - Current recursion depth
 * @param {number} maxDepth - Maximum allowed depth
 */
function deepMerge(target, source, depth = 0, maxDepth = 10) {
  if (depth > maxDepth) {
    throw new ConfigError(
      `Maximum merge depth (${maxDepth}) exceeded. Possible circular reference or deeply nested config`
    );
  }

  for (const key in source) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      const sourceValue = source[key];
      const targetValue = target[key];

      if (sourceValue && typeof sourceValue === 'object' && !Array.isArray(sourceValue)) {
        target[key] = targetValue && typeof targetValue === 'object' && !Array.isArray(targetValue)
          ? targetValue
          : {};
        deepMerge(target[key], sourceValue, depth + 1, maxDepth);
      } else {
        target[key] = sourceValue;
      }
    }
  }
}

/**
 * Merges multiple configuration objects
 * @param {...object} configs - Configuration objects to merge
 * @returns {object} Merged configuration object
 * @throws {ConfigError} When configs are invalid or have circular references
 */
export function mergeConfigs(...configs) {
  if (configs.length === 0) {
    throw new ConfigError('At least one configuration object is required');
  }

  const result = {};

  for (let i = 0; i < configs.length; i++) {
    const config = configs[i];

    if (config === null || config === undefined) {
      throw new ConfigError(
        `Configuration at index ${i} is null or undefined`
      );
    }

    if (typeof config !== 'object' || Array.isArray(config)) {
      throw new ConfigError(
        `Configuration at index ${i} must be a plain object, received: ${Array.isArray(config) ? 'array' : typeof config}`
      );
    }

    if (hasCircularReference(config)) {
      throw new ConfigError(
        `Configuration at index ${i} contains circular references`
      );
    }

    try {
      deepMerge(result, config);
    } catch (error) {
      if (error instanceof ConfigError) {
        throw error;
      }
      throw new ConfigError(
        `Failed to merge configuration at index ${i}: ${error.message}`,
        null,
        [],
        error
      );
    }
  }

  return result;
}

/**
 * Gets a configuration value with type coercion
 * @param {object} config - Configuration object
 * @param {string} key - Key to retrieve
 * @param {string} type - Expected type ('string', 'number', 'boolean', 'array')
 * @returns {any} Coerced value
 * @throws {ConfigError} When coercion fails or inputs are invalid
 */
export function getConfigValue(config, key, type = 'string') {
  if (!config || typeof config !== 'object') {
    throw new ConfigError(
      'Config must be a non-null object'
    );
  }

  if (!key || typeof key !== 'string') {
    throw new ConfigError(
      'Key must be a non-empty string'
    );
  }

  const validTypes = ['string', 'number', 'boolean', 'array'];
  if (!validTypes.includes(type)) {
    throw new ConfigError(
      `Invalid type: "${type}". Valid types: ${validTypes.join(', ')}`
    );
  }

  if (!(key in config)) {
    throw new ConfigError(
      `Configuration key "${key}" not found`,
      null,
      [key]
    );
  }

  const value = config[key];

  if (value === null || value === undefined) {
    throw new ConfigError(
      `Configuration value for "${key}" is ${value}`
    );
  }

  switch (type) {
    case 'number': {
      const num = Number(value);
      if (isNaN(num)) {
        throw new ConfigError(
          `Cannot convert config value "${key}" to number. Value: "${value}"`
        );
      }
      if (!isFinite(num)) {
        throw new ConfigError(
          `Config value "${key}" is not a finite number. Value: ${num}`
        );
      }
      return num;
    }

    case 'boolean': {
      if (typeof value === 'boolean') {
        return value;
      }
      const strValue = String(value).toLowerCase().trim();
      if (strValue === 'true' || strValue === '1' || strValue === 'yes') {
        return true;
      }
      if (strValue === 'false' || strValue === '0' || strValue === 'no') {
        return false;
      }
      throw new ConfigError(
        `Cannot convert config value "${key}" to boolean. Value: "${value}". Expected: true/false, 1/0, yes/no`
      );
    }

    case 'array': {
      if (Array.isArray(value)) {
        return value;
      }
      if (typeof value !== 'string') {
        throw new ConfigError(
          `Cannot convert config value "${key}" to array. Expected comma-separated string, received: ${typeof value}`
        );
      }
      if (value.trim() === '') {
        return [];
      }
      return value.split(',').map(item => item.trim());
    }

    case 'string':
    default:
      return String(value);
  }
}
