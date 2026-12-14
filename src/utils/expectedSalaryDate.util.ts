import { AppError } from './appError.util.js';

export const getNextExpectedSalaryDate = (
  expectedDay: number | null,
  timezone: string,
): string | null => {
  if (expectedDay === null) {
    return null;
  }

  const todayParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const parts = Object.fromEntries(
    todayParts.map((part) => [part.type, part.value]),
  );

  const year = Number(parts['year']);
  const month = Number(parts['month']);
  const day = Number(parts['day']);

  if (!year || !month || !day) {
    throw new AppError('Unable to calculate the expected salary date.', 500);
  }

  const getDaysInMonth = (targetYear: number, targetMonth: number): number =>
    new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();

  let targetYear = year;
  let targetMonth = month;

  const currentMonthDay = Math.min(
    expectedDay,
    getDaysInMonth(targetYear, targetMonth),
  );

  if (day > currentMonthDay) {
    targetMonth += 1;

    if (targetMonth > 12) {
      targetMonth = 1;
      targetYear += 1;
    }
  }

  const targetDay = Math.min(
    expectedDay,
    getDaysInMonth(targetYear, targetMonth),
  );

  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(
    targetDay,
  ).padStart(2, '0')}`;
};
