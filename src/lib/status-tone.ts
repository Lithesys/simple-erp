export type StatusTone = "neutral" | "success" | "warning" | "danger";

const statusTones: Record<string, StatusTone> = {
  created: "neutral",
  draft: "neutral",
  "đã tạo": "neutral",
  "lưu tạm": "neutral",
  pending: "warning",
  "đợi duyệt": "warning",
  "chưa duyệt": "warning",
  "chờ nhập kho": "warning",
  received: "success",
  completed: "success",
  paid: "success",
  active: "success",
  "đã hoàn thành": "success",
  "hoàn thành": "success",
  "đã nhập hàng": "success",
  "đã trả": "success",
  "đang hoạt động": "success",
  "đang kinh doanh": "success",
  "đang sử dụng": "success",
  cancelled: "danger",
  canceled: "danger",
  unpaid: "danger",
  "đã hủy": "danger",
  "đã huỷ": "danger",
  "đang nợ": "danger",
  inactive: "warning",
  "đã khóa": "warning",
  "ngừng kinh doanh": "warning",
  "đã ngừng sử dụng": "warning",
};

export function getStatusTone(status: string): StatusTone {
  return statusTones[status.trim().toLocaleLowerCase("vi-VN")] ?? "neutral";
}
