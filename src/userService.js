/**
 * Custom error class for validation errors
 */
export class ValidationError extends Error {
  constructor(message, field = null, value = null) {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
    this.value = value;
  }
}

/**
 * Custom error class for user not found errors
 */
export class UserNotFoundError extends Error {
  constructor(identifier, identifierType = 'id') {
    super(`User not found with ${identifierType}: ${identifier}`);
    this.name = 'UserNotFoundError';
    this.identifier = identifier;
    this.identifierType = identifierType;
  }
}

/**
 * Custom error class for authentication errors
 */
export class AuthenticationError extends Error {
  constructor(message, reason = null) {
    super(message);
    this.name = 'AuthenticationError';
    this.reason = reason;
  }
}

/**
 * Validates an email address format
 * @param {string} email - Email to validate
 * @returns {boolean} True if valid
 */
function isValidEmail(email) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Generates a random ID
 * @returns {string} Random alphanumeric ID
 */
function generateId() {
  return Math.random().toString(36).substring(2, 15);
}

/**
 * Validates and creates a user object
 * @param {object} data - User data with name, email, age
 * @returns {object} Created user object
 * @throws {ValidationError} When required fields are missing or invalid
 */
export function createUser(data) {
  if (!data || typeof data !== 'object') {
    throw new ValidationError(
      'User data must be a non-null object',
      'data',
      data
    );
  }

  // Validate name
  if (!data.name || typeof data.name !== 'string') {
    throw new ValidationError(
      'Name is required and must be a string',
      'name',
      data.name
    );
  }

  const trimmedName = data.name.trim();
  if (trimmedName.length < 2) {
    throw new ValidationError(
      'Name must be at least 2 characters long',
      'name',
      data.name
    );
  }

  if (trimmedName.length > 100) {
    throw new ValidationError(
      'Name cannot exceed 100 characters',
      'name',
      data.name
    );
  }

  // Validate email
  if (!data.email || typeof data.email !== 'string') {
    throw new ValidationError(
      'Email is required and must be a string',
      'email',
      data.email
    );
  }

  const trimmedEmail = data.email.trim().toLowerCase();
  if (!isValidEmail(trimmedEmail)) {
    throw new ValidationError(
      `Invalid email format: "${data.email}". Expected format: user@example.com`,
      'email',
      data.email
    );
  }

  // Validate age
  if (data.age === undefined || data.age === null) {
    throw new ValidationError(
      'Age is required',
      'age',
      data.age
    );
  }

  const age = parseInt(data.age, 10);
  if (isNaN(age)) {
    throw new ValidationError(
      `Age must be a valid number, received: "${data.age}"`,
      'age',
      data.age
    );
  }

  if (age < 0 || age > 150) {
    throw new ValidationError(
      `Age must be between 0 and 150, received: ${age}`,
      'age',
      data.age
    );
  }

  return {
    id: generateId(),
    name: trimmedName,
    email: trimmedEmail,
    age: age,
    createdAt: new Date()
  };
}

/**
 * Updates user profile
 * @param {Array} users - Array of user objects
 * @param {string} userId - ID of user to update
 * @param {object} updates - Fields to update
 * @returns {object} Updated user object
 * @throws {ValidationError} When inputs are invalid
 * @throws {UserNotFoundError} When user is not found
 */
export function updateUser(users, userId, updates) {
  if (!Array.isArray(users)) {
    throw new ValidationError(
      'Users must be an array',
      'users',
      typeof users
    );
  }

  if (!userId || typeof userId !== 'string') {
    throw new ValidationError(
      'User ID must be a non-empty string',
      'userId',
      userId
    );
  }

  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
    throw new ValidationError(
      'Updates must be a non-null object',
      'updates',
      updates
    );
  }

  const userIndex = users.findIndex(u => u.id === userId);

  if (userIndex === -1) {
    throw new UserNotFoundError(userId, 'id');
  }

  const user = users[userIndex];

  // Validate update fields
  const allowedFields = ['name', 'email', 'age'];
  const restrictedFields = ['id', 'createdAt'];

  for (const field of Object.keys(updates)) {
    if (restrictedFields.includes(field)) {
      throw new ValidationError(
        `Cannot update protected field: "${field}"`,
        field,
        updates[field]
      );
    }
  }

  // Validate specific fields if they're being updated
  if (updates.name !== undefined) {
    if (typeof updates.name !== 'string' || updates.name.trim().length < 2) {
      throw new ValidationError(
        'Name must be a string with at least 2 characters',
        'name',
        updates.name
      );
    }
  }

  if (updates.email !== undefined) {
    if (!isValidEmail(updates.email)) {
      throw new ValidationError(
        `Invalid email format: "${updates.email}"`,
        'email',
        updates.email
      );
    }
    updates.email = updates.email.trim().toLowerCase();
  }

  if (updates.age !== undefined) {
    const age = parseInt(updates.age, 10);
    if (isNaN(age) || age < 0 || age > 150) {
      throw new ValidationError(
        `Age must be a number between 0 and 150, received: "${updates.age}"`,
        'age',
        updates.age
      );
    }
    updates.age = age;
  }

  Object.assign(user, updates);
  return user;
}

/**
 * Deletes a user by ID
 * @param {Array} users - Array of user objects
 * @param {string} userId - ID of user to delete
 * @returns {object} Deleted user object
 * @throws {ValidationError} When inputs are invalid
 * @throws {UserNotFoundError} When user is not found
 */
export function deleteUser(users, userId) {
  if (!Array.isArray(users)) {
    throw new ValidationError(
      'Users must be an array',
      'users',
      typeof users
    );
  }

  if (!userId || typeof userId !== 'string') {
    throw new ValidationError(
      'User ID must be a non-empty string',
      'userId',
      userId
    );
  }

  const userIndex = users.findIndex(u => u.id === userId);

  if (userIndex === -1) {
    throw new UserNotFoundError(userId, 'id');
  }

  const [deletedUser] = users.splice(userIndex, 1);
  return deletedUser;
}

/**
 * Finds user by email
 * @param {Array} users - Array of user objects
 * @param {string} email - Email to search for
 * @returns {object|null} Found user or null
 * @throws {ValidationError} When inputs are invalid
 */
export function findUserByEmail(users, email) {
  if (!Array.isArray(users)) {
    throw new ValidationError(
      'Users must be an array',
      'users',
      typeof users
    );
  }

  if (!email || typeof email !== 'string') {
    throw new ValidationError(
      'Email must be a non-empty string',
      'email',
      email
    );
  }

  if (!isValidEmail(email)) {
    throw new ValidationError(
      `Invalid email format: "${email}"`,
      'email',
      email
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = users.find(u => u.email === normalizedEmail);

  return user || null;
}

/**
 * Authenticates a user
 * @param {Array} users - Array of user objects
 * @param {string} email - User email
 * @param {string} password - User password
 * @returns {{success: boolean, user?: object}} Authentication result
 * @throws {ValidationError} When inputs are invalid
 * @throws {AuthenticationError} When authentication fails
 */
export function authenticateUser(users, email, password) {
  if (!Array.isArray(users)) {
    throw new ValidationError(
      'Users must be an array',
      'users',
      typeof users
    );
  }

  if (!email || typeof email !== 'string') {
    throw new AuthenticationError(
      'Email is required for authentication',
      'missing_email'
    );
  }

  if (!password || typeof password !== 'string') {
    throw new AuthenticationError(
      'Password is required for authentication',
      'missing_password'
    );
  }

  if (!isValidEmail(email)) {
    throw new AuthenticationError(
      'Invalid email format',
      'invalid_email'
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = users.find(u => u.email === normalizedEmail);

  if (!user) {
    throw new AuthenticationError(
      'Invalid email or password',
      'user_not_found'
    );
  }

  if (!user.password) {
    throw new AuthenticationError(
      'User account is not properly configured',
      'no_password_set'
    );
  }

  if (user.password !== password) {
    throw new AuthenticationError(
      'Invalid email or password',
      'invalid_password'
    );
  }

  // Return user without password
  const { password: _, ...userWithoutPassword } = user;
  return { success: true, user: userWithoutPassword };
}

/**
 * Changes user password
 * @param {Array} users - Array of user objects
 * @param {string} userId - ID of user
 * @param {string} oldPassword - Current password
 * @param {string} newPassword - New password
 * @returns {boolean} True if password was changed
 * @throws {ValidationError} When inputs are invalid
 * @throws {UserNotFoundError} When user is not found
 * @throws {AuthenticationError} When old password is incorrect
 */
export function changePassword(users, userId, oldPassword, newPassword) {
  if (!Array.isArray(users)) {
    throw new ValidationError(
      'Users must be an array',
      'users',
      typeof users
    );
  }

  if (!userId || typeof userId !== 'string') {
    throw new ValidationError(
      'User ID must be a non-empty string',
      'userId',
      userId
    );
  }

  if (!oldPassword || typeof oldPassword !== 'string') {
    throw new ValidationError(
      'Current password is required',
      'oldPassword',
      null
    );
  }

  if (!newPassword || typeof newPassword !== 'string') {
    throw new ValidationError(
      'New password is required',
      'newPassword',
      null
    );
  }

  // Password strength validation
  if (newPassword.length < 8) {
    throw new ValidationError(
      'New password must be at least 8 characters long',
      'newPassword',
      null
    );
  }

  if (newPassword === oldPassword) {
    throw new ValidationError(
      'New password must be different from current password',
      'newPassword',
      null
    );
  }

  const user = users.find(u => u.id === userId);

  if (!user) {
    throw new UserNotFoundError(userId, 'id');
  }

  if (user.password !== oldPassword) {
    throw new AuthenticationError(
      'Current password is incorrect',
      'invalid_old_password'
    );
  }

  user.password = newPassword;
  return true;
}
