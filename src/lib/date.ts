import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import "dayjs/locale/vi";

export const APP_TIME_ZONE = "Asia/Ho_Chi_Minh";

dayjs.extend(utc);
dayjs.extend(timezone);

export function formatDate(value: string | Date | null | undefined) {
  return value ? dayjs(value).tz(APP_TIME_ZONE).format("DD/MM/YYYY") : "—";
}

export function formatDateTime(value: string | Date | null | undefined) {
  return value
    ? dayjs(value).tz(APP_TIME_ZONE).format("DD/MM/YYYY HH:mm")
    : "—";
}

export function formatDateTimeLocal(value: string | Date) {
  return dayjs(value).tz(APP_TIME_ZONE).format("YYYY-MM-DDTHH:mm");
}

export function dateTimeLocalToIso(value: string) {
  return dayjs.tz(value, "YYYY-MM-DDTHH:mm", APP_TIME_ZONE).toISOString();
}
