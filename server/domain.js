export const SLOTS = [
  { key: 'fasting', label: 'Morning (fasting)', short: 'Fasting' },
  { key: 'after_breakfast', label: 'After breakfast', short: 'Breakfast' },
  { key: 'after_lunch', label: 'After lunch', short: 'Lunch' },
  { key: 'after_dinner', label: 'After dinner', short: 'Dinner' },
];

export function todayIn(timeZone = 'Asia/Kolkata', now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (key) => parts.find((p) => p.type === key).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01')
    return false;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === value;
}

export function validateReading(body, today) {
  const errors = {};
  if (!isDate(body.date)) errors.date = 'Please choose a valid date (1900 or later).';
  else if (body.date > today) errors.date = 'Date cannot be in the future.';
  if (!SLOTS.some((s) => s.key === body.slot))
    errors.slot = 'Please choose one of the four time slots.';
  if (body.value === '' || body.value === null || body.value === undefined)
    errors.value = 'Please enter a glucose value.';
  else if (
    typeof body.value !== 'number' ||
    !Number.isInteger(body.value) ||
    body.value < 40 ||
    body.value > 600
  )
    errors.value = 'Value must be a whole number between 40 and 600 mg/dl.';
  return errors;
}

export function reportRange(type, date) {
  const [year, month] = date.split('-').map(Number);
  if (type === 'daily') return { start: date, end: date };
  if (type === 'mtd') return { start: `${date.slice(0, 7)}-01`, end: date };
  if (type !== 'monthly') throw new Error('Unknown report type');
  const last = new Date(Date.UTC(year, month - 1, 0, 12));
  const end = last.toISOString().slice(0, 10);
  return { start: `${end.slice(0, 7)}-01`, end };
}
