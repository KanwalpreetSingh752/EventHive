function getDateParts(date, timeZone) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  })
    .formatToParts(date)
    .reduce((parts, item) => {
      parts[item.type] = item.value;
      return parts;
    }, {});
}

export function formatDateTimeForInput(value, timeZone) {
  const parts = getDateParts(new Date(value), timeZone);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function toISOStringInTimeZone(value, timeZone) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);

  if (!match) {
    throw new Error('Enter a valid date and time');
  }

  const [, year, month, day, hour, minute] = match;
  const localTime = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute)
  );
  let timestamp = localTime;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = getDateParts(new Date(timestamp), timeZone);
    const timeZoneOffset =
      Date.UTC(
        Number(parts.year),
        Number(parts.month) - 1,
        Number(parts.day),
        Number(parts.hour),
        Number(parts.minute),
        Number(parts.second)
      ) - timestamp;
    timestamp = localTime - timeZoneOffset;
  }

  const isoDate = new Date(timestamp).toISOString();

  if (formatDateTimeForInput(isoDate, timeZone) !== value) {
    throw new Error('Choose a time that exists in the selected time zone');
  }

  return isoDate;
}

export function formatEventDate(value, timeZone, options = {}) {
  return new Intl.DateTimeFormat(undefined, {
    timeZone: timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    ...options
  }).format(new Date(value));
}
