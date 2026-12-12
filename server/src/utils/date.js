import { ValidationError } from './errors.js';

function getTimezoneParts(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') {
      parts[part.type] = Number(part.value);
    }
  }
  const hour = parts.hour === 24 ? 0 : parts.hour;
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour,
    minute: parts.minute,
    second: parts.second,
  };
}

/**
 * Resolves a YYYY-MM-DD date string to 23:59:59.999 in the configured IANA lab timezone (converted to UTC),
 * or parses an ISO-8601 UTC timestamp string.
 */
export function parseDueDate(dueDateInput, labTimezone = 'UTC') {
  if (typeof dueDateInput !== 'string') {
    throw new ValidationError('dueDate must be a date string');
  }

  const trimmed = dueDateInput.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);

  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);

    // Validate calendar date (rejects e.g. 2026-02-31)
    const check = new Date(Date.UTC(year, month - 1, day));
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      throw new ValidationError('Invalid calendar dueDate');
    }

    const targetLocalAsUtc = Date.UTC(year, month - 1, day, 23, 59, 59, 999);
    let candidate = targetLocalAsUtc;

    for (let i = 0; i < 2; i += 1) {
      const tzParts = getTimezoneParts(new Date(candidate), labTimezone);
      const renderedAsUtc = Date.UTC(
        tzParts.year,
        tzParts.month - 1,
        tzParts.day,
        tzParts.hour,
        tzParts.minute,
        tzParts.second,
        999
      );
      candidate += targetLocalAsUtc - renderedAsUtc;
    }

    return new Date(candidate);
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError('dueDate must be a valid YYYY-MM-DD or ISO-8601 timestamp');
  }
  return parsed;
}
