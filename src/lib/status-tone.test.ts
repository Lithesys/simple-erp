import { describe, expect, it } from "vitest";
import { getStatusTone } from "./status-tone";

describe("getStatusTone", () => {
  it.each([
    ["Đã tạo", "neutral"],
    ["Lưu tạm", "neutral"],
    ["Đợi duyệt", "warning"],
    ["Đã hoàn thành", "success"],
    ["Đang hoạt động", "success"],
    ["Đã huỷ", "danger"],
    ["Đang nợ", "danger"],
    ["Không rõ", "neutral"],
  ] as const)("maps %s to %s", (status, tone) => {
    expect(getStatusTone(status)).toBe(tone);
  });
});
