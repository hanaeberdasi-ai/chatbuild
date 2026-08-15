import Papa from "papaparse";

export interface GMCProduct {
  id: string;
  title: string;
  description: string;
  link: string;
  image_link: string;
  availability: "in_stock" | "out_of_stock" | "preorder";
  price: string;
  sale_price?: string;
  brand: string;
  gtin?: string;
  mpn?: string;
  identifier_exists: "yes" | "no";
  condition: "new" | "refurbished" | "used";
  google_product_category?: string;
  product_type?: string;
  shipping?: string;
  shipping_weight?: string;
  additional_image_link?: string;
}

export interface GMCValidationResult {
  valid: boolean;
  productId: string;
  errors: string[];
  warnings: string[];
}

export interface GMCFeedSummary {
  totalProducts: number;
  ready: number;
  warnings: number;
  errors: number;
  validationResults: GMCValidationResult[];
}

interface ShopifyProductForGMC {
  id: string;
  title: string;
  handle: string;
  descriptionHtml?: string;
  vendor?: string;
  productType?: string;
  variants: {
    id: string;
    sku?: string;
    price: string;
    compareAtPrice?: string;
    inventoryQuantity?: number;
    barcode?: string;
  }[];
  images: {
    url: string;
    altText?: string;
  }[];
}

export function validateGMCProduct(product: GMCProduct): GMCValidationResult {
  const result: GMCValidationResult = {
    valid: true,
    productId: product.id,
    errors: [],
    warnings: [],
  };

  // Required fields
  if (!product.id) {
    result.errors.push("Missing required field: id");
    result.valid = false;
  }

  if (!product.title || product.title.length < 3) {
    result.errors.push("Title is missing or too short (min 3 characters)");
    result.valid = false;
  }

  if (product.title && product.title.length > 150) {
    result.warnings.push("Title exceeds 150 characters, may be truncated");
  }

  if (!product.description || product.description.length < 10) {
    result.errors.push("Description is missing or too short (min 10 characters)");
    result.valid = false;
  }

  if (!product.link || !isValidUrl(product.link)) {
    result.errors.push("Link is missing or invalid");
    result.valid = false;
  }

  if (!product.image_link || !isValidUrl(product.image_link)) {
    result.errors.push("Image link is missing or invalid");
    result.valid = false;
  }

  if (!product.price || !isValidPrice(product.price)) {
    result.errors.push("Price is missing or invalid format (expected: 10.00 USD)");
    result.valid = false;
  }

  if (!product.availability) {
    result.errors.push("Availability is missing");
    result.valid = false;
  }

  // Brand validation
  if (!product.brand || product.brand.toLowerCase() === "unknown") {
    result.warnings.push("Brand is missing - consider adding for better visibility");
  }

  // Identifier validation
  if (product.identifier_exists === "yes") {
    if (!product.gtin && !product.mpn) {
      result.warnings.push("identifier_exists is 'yes' but no GTIN or MPN provided");
    }
  }

  // GTIN validation
  if (product.gtin) {
    if (!isValidGTIN(product.gtin)) {
      result.warnings.push("GTIN format may be invalid");
    }
  }

  // Category validation
  if (!product.google_product_category) {
    result.warnings.push("Google product category is missing - recommended for better categorization");
  }

  return result;
}

function isValidUrl(url: string): boolean {
  try {
    new URL(url);
    return url.startsWith("http://") || url.startsWith("https://");
  } catch {
    return false;
  }
}

function isValidPrice(price: string): boolean {
  // Format: "10.00 USD" or "10.00"
  const priceRegex = /^\d+(\.\d{2})?\s*[A-Z]{0,3}$/;
  return priceRegex.test(price.trim());
}

function isValidGTIN(gtin: string): boolean {
  // GTIN can be 8, 12, 13, or 14 digits
  const cleaned = gtin.replace(/\D/g, "");
  return [8, 12, 13, 14].includes(cleaned.length);
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function convertToGMCProduct(
  product: ShopifyProductForGMC,
  shopDomain: string,
  currency: string
): GMCProduct[] {
  const gmcProducts: GMCProduct[] = [];

  for (const variant of product.variants) {
    const productUrl = `https://${shopDomain}/products/${product.handle}`;
    const imageUrl = product.images[0]?.url || "";
    const description = product.descriptionHtml
      ? stripHtml(product.descriptionHtml)
      : product.title;

    const hasGTIN = variant.barcode && isValidGTIN(variant.barcode);

    const gmcProduct: GMCProduct = {
      id: variant.sku || `${product.id}-${variant.id}`,
      title: product.title,
      description: description.substring(0, 5000),
      link: productUrl,
      image_link: imageUrl,
      availability:
        variant.inventoryQuantity === undefined || variant.inventoryQuantity > 0
          ? "in_stock"
          : "out_of_stock",
      price: `${variant.price} ${currency}`,
      sale_price: variant.compareAtPrice
        ? `${variant.price} ${currency}`
        : undefined,
      brand: product.vendor || "Unbranded",
      gtin: hasGTIN ? variant.barcode : undefined,
      mpn: variant.sku || undefined,
      identifier_exists: hasGTIN || variant.sku ? "yes" : "no",
      condition: "new",
      product_type: product.productType || undefined,
    };

    // Add additional images
    if (product.images.length > 1) {
      gmcProduct.additional_image_link = product.images
        .slice(1, 10)
        .map((img) => img.url)
        .join(",");
    }

    gmcProducts.push(gmcProduct);
  }

  return gmcProducts;
}

export function generateGMCFeed(
  products: ShopifyProductForGMC[],
  shopDomain: string,
  currency: string
): { csv: string; summary: GMCFeedSummary } {
  const gmcProducts: GMCProduct[] = [];
  const validationResults: GMCValidationResult[] = [];

  let ready = 0;
  let warnings = 0;
  let errors = 0;

  for (const product of products) {
    const converted = convertToGMCProduct(product, shopDomain, currency);

    for (const gmcProduct of converted) {
      gmcProducts.push(gmcProduct);

      const validation = validateGMCProduct(gmcProduct);
      validationResults.push(validation);

      if (validation.valid && validation.warnings.length === 0) {
        ready++;
      } else if (validation.valid) {
        warnings++;
      } else {
        errors++;
      }
    }
  }

  // Generate CSV
  const csv = Papa.unparse(gmcProducts, {
    columns: [
      "id",
      "title",
      "description",
      "link",
      "image_link",
      "availability",
      "price",
      "sale_price",
      "brand",
      "gtin",
      "mpn",
      "identifier_exists",
      "condition",
      "google_product_category",
      "product_type",
      "shipping",
      "shipping_weight",
      "additional_image_link",
    ],
  });

  return {
    csv,
    summary: {
      totalProducts: gmcProducts.length,
      ready,
      warnings,
      errors,
      validationResults,
    },
  };
}

export function formatGMCSummary(summary: GMCFeedSummary): string {
  const readyPercent = Math.round((summary.ready / summary.totalProducts) * 100);

  return `
Google Merchant Center Feed Summary
====================================
Total Products: ${summary.totalProducts.toLocaleString()}

Ready:     ${summary.ready.toLocaleString()} ✓
Warnings:  ${summary.warnings.toLocaleString()} ⚠️
Errors:    ${summary.errors.toLocaleString()} ❌

GMC Readiness: ${readyPercent}%

${
  summary.errors > 0
    ? `
⚠️ ${summary.errors} products have critical errors that must be fixed before Google Merchant Center submission.
`
    : ""
}
Note: Google makes the final approval decision. This tool cannot guarantee GMC approval.
`.trim();
}
