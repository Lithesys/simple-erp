export type GregorianDateRangePreset = {
  label: string;
  start: string;
  end: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const APP_TIME_ZONE_OFFSET_MS = 7 * 60 * 60 * 1000;

function toIsoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * DAY_MS);
}

export function getGregorianDateRangePresets(now = new Date()): GregorianDateRangePreset[] {
  // The app timezone is Asia/Ho_Chi_Minh (UTC+7, without daylight-saving changes).
  // Use UTC date math after applying the fixed offset so Android does not need
  // Intl calendar data to build these common presets.
  const appNow = new Date(now.getTime() + APP_TIME_ZONE_OFFSET_MS);
  const todayDate = new Date(Date.UTC(
    appNow.getUTCFullYear(),
    appNow.getUTCMonth(),
    appNow.getUTCDate(),
  ));
  const today = toIsoDate(todayDate);
  const weekStart = addDays(todayDate, -((todayDate.getUTCDay() + 6) % 7));
  const monthStart = new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth(), 1));
  const previousMonthEnd = addDays(monthStart, -1);
  const previousMonthStart = new Date(Date.UTC(
    previousMonthEnd.getUTCFullYear(),
    previousMonthEnd.getUTCMonth(),
    1,
  ));
  const yearStart = new Date(Date.UTC(todayDate.getUTCFullYear(), 0, 1));
  const previousYearEnd = addDays(yearStart, -1);
  const previousYearStart = new Date(Date.UTC(previousYearEnd.getUTCFullYear(), 0, 1));

  return [
    { label: "Hôm nay", start: today, end: today },
    { label: "Hôm qua", start: toIsoDate(addDays(todayDate, -1)), end: toIsoDate(addDays(todayDate, -1)) },
    { label: "Tuần này", start: toIsoDate(weekStart), end: today },
    { label: "Tháng này", start: toIsoDate(monthStart), end: today },
    { label: "Tháng trước", start: toIsoDate(previousMonthStart), end: toIsoDate(previousMonthEnd) },
    { label: "Năm này (dương lịch)", start: toIsoDate(yearStart), end: today },
    { label: "Năm trước (dương lịch)", start: toIsoDate(previousYearStart), end: toIsoDate(previousYearEnd) },
  ];
}
