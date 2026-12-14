export const SLOTS = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];
export const SLOT_LABELS = {
  morning_fasting: 'Morning fasting',
  after_breakfast: 'After breakfast',
  after_lunch: 'After lunch',
  after_dinner: 'After dinner',
};

function isDate(value) { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)); }
function today() { return new Date().toISOString().slice(0, 10); }

export function validateUser({ name, email, password }) {
  const errors = {};
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) errors.name = 'Name must be 2-80 characters';
  if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email.trim())) errors.email = 'A valid email is required';
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) errors.password = 'Password must be 8-128 characters';
  return errors;
}

export function validateReading(input) {
  const errors = {};
  if (!isDate(input.readingDate)) errors.readingDate = 'Reading date must use YYYY-MM-DD format';
  else if (input.readingDate > today()) errors.readingDate = 'Future dates are not allowed';
  if (!SLOTS.includes(input.slot)) errors.slot = `Slot must be one of: ${SLOTS.join(', ')}`;
  if (!Number.isInteger(input.glucoseMgDl) || input.glucoseMgDl < 40 || input.glucoseMgDl > 600) errors.glucoseMgDl = 'Glucose must be a whole number from 40 to 600 mg/dL';
  return errors;
}
