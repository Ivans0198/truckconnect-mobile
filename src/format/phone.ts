// "+61400777888" → "+61 400 777 888"; "0412555901" → "0412 555 901" (móvil);
// "+61390001234" → "+61 3 9000 1234"; "0390001234" → "03 9000 1234" (fijo).
// Lo que no sea un número australiano se muestra tal cual.
export function formatAuPhone(phone: string): string {
  const compact = phone.replace(/\s/g, "");
  const mobile = /^\+61(4\d{2})(\d{3})(\d{3})$/.exec(compact);
  if (mobile) return `+61 ${mobile.slice(1).join(" ")}`;
  const landline = /^\+61([2378])(\d{4})(\d{4})$/.exec(compact);
  if (landline) return `+61 ${landline.slice(1).join(" ")}`;
  const localMobile = /^(04\d{2})(\d{3})(\d{3})$/.exec(compact);
  if (localMobile) return localMobile.slice(1).join(" ");
  const localLandline = /^(0[2378])(\d{4})(\d{4})$/.exec(compact);
  if (localLandline) return localLandline.slice(1).join(" ");
  return phone;
}
