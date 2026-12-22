import {
  ASSISTANT_PERCENT_CHANGE_MAX,
  ASSISTANT_PRICE_VALUE_MAX,
} from "./limits";

export type PriceOperation =
  | "increase_amount"
  | "decrease_amount"
  | "increase_percent"
  | "decrease_percent"
  | "set_price"
  | "source_plus_amount"
  | "source_minus_amount";

export function calculateAssistantPrice(
  currentPrice: number | null,
  operation: PriceOperation,
  value: number,
) {
  if (
    !Number.isFinite(value) ||
    value < 0 ||
    value > ASSISTANT_PRICE_VALUE_MAX
  ) {
    throw new Error("Giá trị cập nhật không hợp lệ.");
  }
  if (operation !== "set_price" && value <= 0) {
    throw new Error("Mức tăng hoặc giảm phải lớn hơn 0.");
  }
  if (operation.endsWith("_percent") && value > ASSISTANT_PERCENT_CHANGE_MAX) {
    throw new Error("Tỷ lệ phần trăm không được vượt quá 1000.");
  }
  const current = currentPrice ?? 0;
  if (!Number.isFinite(current) || current < 0) {
    throw new Error("Giá hiện tại không hợp lệ.");
  }

  let next: number;
  switch (operation) {
    case "increase_amount":
      next = current + value;
      break;
    case "decrease_amount":
      next = current - value;
      break;
    case "increase_percent":
      next = current * (1 + value / 100);
      break;
    case "decrease_percent":
      next = current * (1 - value / 100);
      break;
    case "set_price":
      next = value;
      break;
    case "source_plus_amount":
      next = current + value;
      break;
    case "source_minus_amount":
      next = current - value;
      break;
  }

  const rounded = Math.round((next + Number.EPSILON) * 100) / 100;
  if (
    !Number.isFinite(rounded) ||
    rounded < 0 ||
    rounded > ASSISTANT_PRICE_VALUE_MAX
  ) {
    throw new Error(
      "Giá sau cập nhật phải nằm trong khoảng 0 đến 999.999.999.999,99.",
    );
  }
  return rounded;
}
