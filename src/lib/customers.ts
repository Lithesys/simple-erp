import {
  CUSTOMER_ADDRESS_MAX_LENGTH,
  CUSTOMER_NAME_MAX_LENGTH,
  CUSTOMER_PHONE_MAX_LENGTH,
} from "./validation-limits";

export type Customer = {
  id: string;
  name: string;
  phone: string;
  address: string;
};

export function customerValues(
  customer: Pick<Customer, "name" | "phone" | "address">,
) {
  const values = {
    name: customer.name.trim(),
    phone: customer.phone.trim(),
    address: customer.address.trim(),
  };
  if (!values.name) throw new Error("Vui lòng nhập tên khách hàng.");
  if (
    values.name.length > CUSTOMER_NAME_MAX_LENGTH ||
    values.phone.length > CUSTOMER_PHONE_MAX_LENGTH ||
    values.address.length > CUSTOMER_ADDRESS_MAX_LENGTH
  )
    throw new Error("Thông tin khách hàng quá dài.");
  return values;
}
