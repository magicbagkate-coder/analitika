/**
 * The 1С variant an order line is for: the part after the last " - " of its title, without the "(sku-…)" tail.
 * "BALINA клатч … M1316 COFFEE - 0C-00039537 - M1316 COFFEE (sku-…)" → "M1316 COFFEE"; some titles glue the 1С code to the
 * variant ("… - 0C-00036337 M1044 COFFEE"), so a leading code is cut off too.
 */
export function extractOrderVariant(title: string): string {
  const withoutSku = title.replace(/\s*\(sku-[\s\S]*$/, '');
  const parts = withoutSku.split(' - ');
  return parts[parts.length - 1].replace(/^0C-\d+\s*/i, '').trim();
}
