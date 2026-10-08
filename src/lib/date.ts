import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import "dayjs/locale/vi";

dayjs.extend(utc);
dayjs.extend(timezone);

export function formatDate(value: string | Date | null | undefined) {
  return value ? dayjs(value).tz("Asia/Ho_Chi_Minh").format("DD/MM/YYYY") : "—";
}

export function formatDateTime(value: string | Date | null | undefined) {
  return value
    ? dayjs(value).tz("Asia/Ho_Chi_Minh").format("DD/MM/YYYY HH:mm")
    : "—";
}
