const FIRST_CALENDAR_YEAR = 2025;

function monthIndex(date: Date) {
  return date.getFullYear() * 12 + date.getMonth();
}

function dateFromMonthIndex(index: number) {
  return new Date(Math.floor(index / 12), index % 12, 1, 12);
}

function calendarMonthBounds(currentDate: Date) {
  const firstYear = Math.min(FIRST_CALENDAR_YEAR, currentDate.getFullYear());
  return {
    first: firstYear * 12,
    last: currentDate.getFullYear() * 12 + 11,
  };
}

export function getDateRangeCalendarYears(currentDate = new Date()) {
  const { first, last } = calendarMonthBounds(currentDate);
  const firstYear = Math.floor(first / 12);
  const lastYear = Math.floor(last / 12);
  return Array.from(
    { length: lastYear - firstYear + 1 },
    (_, index) => firstYear + index,
  );
}

export function getInitialDateRangeCalendarMonths(
  anchorDate: Date,
  currentDate = new Date(),
) {
  const { first, last } = calendarMonthBounds(currentDate);
  const anchorMonth = Math.min(Math.max(monthIndex(anchorDate), first), last);
  const nextMonth = anchorMonth + 1;
  const left = nextMonth > last ? Math.max(first, last - 1) : anchorMonth;
  const right = Math.min(last, left + 1);

  return {
    left: dateFromMonthIndex(left),
    right: dateFromMonthIndex(right),
  };
}

export function canNavigateDateRangeCalendarMonth(
  month: Date,
  offset: number,
  currentDate = new Date(),
) {
  const { first, last } = calendarMonthBounds(currentDate);
  const target = monthIndex(month) + offset;
  return target >= first && target <= last;
}
