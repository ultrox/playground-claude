/**
 * Error Handling Demo
 *
 * This module demonstrates proper error handling patterns in JavaScript/Node.js.
 * Each module includes custom error classes and comprehensive error handling for:
 * - Input validation
 * - File system operations
 * - Network requests
 * - Data parsing
 * - Configuration management
 */

// File operations with proper error handling
export {
  FileOperationError,
  readConfig,
  writeData,
  readDirectory,
  copyFile,
  deleteFile
} from './fileUtils.js';

// Data parsing with proper error handling
export {
  ParseError,
  parseJSON,
  parseCSV,
  parseDate,
  parseNumber,
  getNestedProperty,
  parseQueryParams
} from './dataParser.js';

// API client with proper error handling
export {
  ApiError,
  NetworkError,
  fetchData,
  postData,
  fetchWithRetry,
  fetchMultiple,
  downloadFile
} from './apiClient.js';

// User service with proper error handling
export {
  ValidationError,
  UserNotFoundError,
  AuthenticationError,
  createUser,
  updateUser,
  deleteUser,
  findUserByEmail,
  authenticateUser,
  changePassword
} from './userService.js';

// Configuration loader with proper error handling
export {
  ConfigError,
  EnvError,
  loadConfig,
  validateEnv,
  mergeConfigs,
  getConfigValue
} from './configLoader.js';
