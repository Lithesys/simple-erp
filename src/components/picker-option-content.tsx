export type PickerOptionPresentation =
  | {
      kind: "customer";
      name: string;
      phone?: string | null;
      address?: string | null;
    }
  | {
      kind: "pos-product";
      name: string;
      stock: string;
    }
  | {
      kind: "management-product";
      sku?: string | null;
      name: string;
    };

export function PickerOptionContent({
  presentation,
}: {
  presentation: PickerOptionPresentation;
}) {
  if (presentation.kind === "customer") {
    const contactDetails = [
      presentation.phone,
      presentation.address,
    ]
      .filter(Boolean)
      .join(" - ") || "Chưa có thông tin liên hệ";

    return (
      <span className="picker-option-content picker-option-content--customer">
        <strong className="picker-option-content__primary">
          {presentation.name}
        </strong>
        <span className="picker-option-content__secondary">
          {contactDetails}
        </span>
      </span>
    );
  }

  if (presentation.kind === "pos-product") {
    return (
      <span className="picker-option-content picker-option-content--pos-product">
        <strong className="picker-option-content__primary">
          {presentation.name}
        </strong>
        <span className="picker-option-content__secondary">
          {presentation.stock}
        </span>
      </span>
    );
  }

  return (
    <span className="picker-option-content picker-option-content--management-product">
      {presentation.sku && (
        <strong className="picker-option-content__sku">
          {presentation.sku}
        </strong>
      )}
      {presentation.sku && <span aria-hidden="true"> - </span>}
      <span className="picker-option-content__name">{presentation.name}</span>
    </span>
  );
}
