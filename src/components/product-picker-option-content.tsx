type ProductPickerOptionContentProps = {
  sku?: string;
  name: string;
  details?: string;
};

export function ProductPickerOptionContent({
  sku,
  name,
  details,
}: ProductPickerOptionContentProps) {
  return (
    <span className="picker-product-option-content">
      <span className="picker-product-option-identity">
        {sku && <strong>{sku}</strong>}
        <span>{name}</span>
      </span>
      {details && <small>{details}</small>}
    </span>
  );
}
