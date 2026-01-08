import fs from 'fs';
import path from 'path';

/**
 * Custom error class for file operation errors
 */
export class FileOperationError extends Error {
  constructor(message, operation, filePath, cause = null) {
    super(message);
    this.name = 'FileOperationError';
    this.operation = operation;
    this.filePath = filePath;
    this.cause = cause;
  }
}

/**
 * Reads a JSON configuration file
 * @param {string} filePath - Path to the JSON file
 * @returns {object} Parsed JSON content
 * @throws {FileOperationError} When file cannot be read or parsed
 */
export function readConfig(filePath) {
  if (!filePath || typeof filePath !== 'string') {
    throw new FileOperationError(
      'File path must be a non-empty string',
      'readConfig',
      filePath
    );
  }

  let content;
  try {
    content = fs.readFileSync(filePath, 'utf-8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new FileOperationError(
        `Configuration file not found: ${filePath}`,
        'readConfig',
        filePath,
        error
      );
    }
    if (error.code === 'EACCES') {
      throw new FileOperationError(
        `Permission denied reading file: ${filePath}`,
        'readConfig',
        filePath,
        error
      );
    }
    throw new FileOperationError(
      `Failed to read configuration file: ${error.message}`,
      'readConfig',
      filePath,
      error
    );
  }

  try {
    return JSON.parse(content);
  } catch (error) {
    throw new FileOperationError(
      `Invalid JSON in configuration file ${filePath}: ${error.message}`,
      'readConfig',
      filePath,
      error
    );
  }
}

/**
 * Writes data to a file
 * @param {string} filePath - Path to write to
 * @param {any} data - Data to write (will be JSON stringified)
 * @throws {FileOperationError} When file cannot be written
 */
export function writeData(filePath, data) {
  if (!filePath || typeof filePath !== 'string') {
    throw new FileOperationError(
      'File path must be a non-empty string',
      'writeData',
      filePath
    );
  }

  if (data === undefined) {
    throw new FileOperationError(
      'Cannot write undefined data to file',
      'writeData',
      filePath
    );
  }

  let jsonContent;
  try {
    jsonContent = JSON.stringify(data, null, 2);
  } catch (error) {
    throw new FileOperationError(
      `Failed to serialize data to JSON: ${error.message}`,
      'writeData',
      filePath,
      error
    );
  }

  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, jsonContent);
  } catch (error) {
    if (error.code === 'EACCES') {
      throw new FileOperationError(
        `Permission denied writing to file: ${filePath}`,
        'writeData',
        filePath,
        error
      );
    }
    if (error.code === 'ENOSPC') {
      throw new FileOperationError(
        `No space left on device when writing to: ${filePath}`,
        'writeData',
        filePath,
        error
      );
    }
    throw new FileOperationError(
      `Failed to write data to file: ${error.message}`,
      'writeData',
      filePath,
      error
    );
  }
}

/**
 * Reads all files from a directory
 * @param {string} dirPath - Path to the directory
 * @returns {Array<{name: string, content: string}>} Array of file objects
 * @throws {FileOperationError} When directory cannot be read
 */
export function readDirectory(dirPath) {
  if (!dirPath || typeof dirPath !== 'string') {
    throw new FileOperationError(
      'Directory path must be a non-empty string',
      'readDirectory',
      dirPath
    );
  }

  let stats;
  try {
    stats = fs.statSync(dirPath);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new FileOperationError(
        `Directory not found: ${dirPath}`,
        'readDirectory',
        dirPath,
        error
      );
    }
    throw new FileOperationError(
      `Failed to access directory: ${error.message}`,
      'readDirectory',
      dirPath,
      error
    );
  }

  if (!stats.isDirectory()) {
    throw new FileOperationError(
      `Path is not a directory: ${dirPath}`,
      'readDirectory',
      dirPath
    );
  }

  let files;
  try {
    files = fs.readdirSync(dirPath);
  } catch (error) {
    if (error.code === 'EACCES') {
      throw new FileOperationError(
        `Permission denied reading directory: ${dirPath}`,
        'readDirectory',
        dirPath,
        error
      );
    }
    throw new FileOperationError(
      `Failed to read directory: ${error.message}`,
      'readDirectory',
      dirPath,
      error
    );
  }

  const results = [];
  const errors = [];

  for (const file of files) {
    const fullPath = path.join(dirPath, file);
    try {
      const fileStats = fs.statSync(fullPath);
      if (fileStats.isFile()) {
        const content = fs.readFileSync(fullPath, 'utf-8');
        results.push({ name: file, content });
      }
    } catch (error) {
      errors.push({ file, error: error.message });
    }
  }

  if (results.length === 0 && errors.length > 0) {
    throw new FileOperationError(
      `Failed to read any files from directory. Errors: ${errors.map(e => `${e.file}: ${e.error}`).join('; ')}`,
      'readDirectory',
      dirPath
    );
  }

  return results;
}

/**
 * Copies a file to a new location
 * @param {string} source - Source file path
 * @param {string} destination - Destination file path
 * @throws {FileOperationError} When file cannot be copied
 */
export function copyFile(source, destination) {
  if (!source || typeof source !== 'string') {
    throw new FileOperationError(
      'Source path must be a non-empty string',
      'copyFile',
      source
    );
  }

  if (!destination || typeof destination !== 'string') {
    throw new FileOperationError(
      'Destination path must be a non-empty string',
      'copyFile',
      destination
    );
  }

  if (!fs.existsSync(source)) {
    throw new FileOperationError(
      `Source file not found: ${source}`,
      'copyFile',
      source
    );
  }

  try {
    const stats = fs.statSync(source);
    if (!stats.isFile()) {
      throw new FileOperationError(
        `Source is not a file: ${source}`,
        'copyFile',
        source
      );
    }
  } catch (error) {
    if (error instanceof FileOperationError) throw error;
    throw new FileOperationError(
      `Failed to access source file: ${error.message}`,
      'copyFile',
      source,
      error
    );
  }

  try {
    const destDir = path.dirname(destination);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }

    const content = fs.readFileSync(source);
    fs.writeFileSync(destination, content);
  } catch (error) {
    if (error.code === 'EACCES') {
      throw new FileOperationError(
        `Permission denied when copying to: ${destination}`,
        'copyFile',
        destination,
        error
      );
    }
    throw new FileOperationError(
      `Failed to copy file from ${source} to ${destination}: ${error.message}`,
      'copyFile',
      source,
      error
    );
  }
}

/**
 * Deletes a file
 * @param {string} filePath - Path to file to delete
 * @throws {FileOperationError} When file cannot be deleted
 */
export function deleteFile(filePath) {
  if (!filePath || typeof filePath !== 'string') {
    throw new FileOperationError(
      'File path must be a non-empty string',
      'deleteFile',
      filePath
    );
  }

  if (!fs.existsSync(filePath)) {
    throw new FileOperationError(
      `File not found: ${filePath}`,
      'deleteFile',
      filePath
    );
  }

  try {
    const stats = fs.statSync(filePath);
    if (!stats.isFile()) {
      throw new FileOperationError(
        `Path is not a file (use rmdir for directories): ${filePath}`,
        'deleteFile',
        filePath
      );
    }
  } catch (error) {
    if (error instanceof FileOperationError) throw error;
    throw new FileOperationError(
      `Failed to access file: ${error.message}`,
      'deleteFile',
      filePath,
      error
    );
  }

  try {
    fs.unlinkSync(filePath);
  } catch (error) {
    if (error.code === 'EACCES') {
      throw new FileOperationError(
        `Permission denied deleting file: ${filePath}`,
        'deleteFile',
        filePath,
        error
      );
    }
    if (error.code === 'EBUSY') {
      throw new FileOperationError(
        `File is busy or locked: ${filePath}`,
        'deleteFile',
        filePath,
        error
      );
    }
    throw new FileOperationError(
      `Failed to delete file: ${error.message}`,
      'deleteFile',
      filePath,
      error
    );
  }
}
