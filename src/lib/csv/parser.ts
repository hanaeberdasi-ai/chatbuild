import Papa from "papaparse";
import { CSVProduct, ParsedProduct, ParsedVariant, ParsedImage } from "../shopify/types";

export interface CSVValidationResult {
  valid: boolean;
  totalRows: number;
  validRows: number;
  errors: CSVError[];
  warnings: CSVWarning[];
  products: ParsedProduct[];
}

export interface CSVError {
  row: number;
  field: string;
  message: string;
}

export interface CSVWarning {
  row: number;
  field: string;
  message: string;
}

// Normalize field names to handle various CSV formats
function normalizeFieldName(field: string): string {
  return field
    .toLowerCase()
    .replace(/[\s-]/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

// Map common CSV field variations to standard names
const FIELD_MAPPINGS: Record<string, string> = {
  handle: "handle",
  title: "title",
  name: "title",
  product_title: "title",
  body: "body_html",
  body_html: "body_html",
  description: "body_html",
  product_description: "body_html",
  body_plain: "body_html",
  vendor: "vendor",
  brand: "vendor",
  product_type: "product_type",
  type: "product_type",
  category: "product_type",
  tags: "tags",
  published: "published",
  status: "published",
  option1_name: "option1_name",
  option1_value: "option1_value",
  option2_name: "option2_name",
  option2_value: "option2_value",
  option3_name: "option3_name",
  option3_value: "option3_value",
  variant_sku: "variant_sku",
  sku: "variant_sku",
  variant_price: "variant_price",
  price: "variant_price",
  variant_compare_at_price: "variant_compare_at_price",
  compare_at_price: "variant_compare_at_price",
  compare_price: "variant_compare_at_price",
  variant_grams: "variant_grams",
  weight: "variant_grams",
  variant_inventory_qty: "variant_inventory_qty",
  inventory_qty: "variant_inventory_qty",
  quantity: "variant_inventory_qty",
  inventory: "variant_inventory_qty",
  image_src: "image_src",
  image_url: "image_src",
  image: "image_src",
  image_alt_text: "image_alt_text",
  image_alt: "image_alt_text",
  alt_text: "image_alt_text",
  seo_title: "seo_title",
  meta_title: "seo_title",
  seo_description: "seo_description",
  meta_description: "seo_description",
  variant_barcode: "variant_barcode",
  barcode: "variant_barcode",
  gtin: "variant_barcode",
  upc: "variant_barcode",
};

function normalizeRow(row: Record<string, string>): CSVProduct {
  const normalized: Record<string, string> = {};

  for (const [key, value] of Object.entries(row)) {
    const normalizedKey = normalizeFieldName(key);
    const mappedKey = FIELD_MAPPINGS[normalizedKey] || normalizedKey;
    normalized[mappedKey] = value?.toString().trim() || "";
  }

  return normalized as unknown as CSVProduct;
}

function generateHandle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 250);
}

export function parseCSV(csvContent: string): CSVValidationResult {
  const result: CSVValidationResult = {
    valid: true,
    totalRows: 0,
    validRows: 0,
    errors: [],
    warnings: [],
    products: [],
  };

  // Parse CSV
  const parsed = Papa.parse<Record<string, string>>(csvContent, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });

  if (parsed.errors.length > 0) {
    result.valid = false;
    parsed.errors.forEach((err) => {
      result.errors.push({
        row: err.row ?? 0,
        field: "CSV",
        message: err.message,
      });
    });
    return result;
  }

  const rows = parsed.data;
  result.totalRows = rows.length;

  if (rows.length === 0) {
    result.valid = false;
    result.errors.push({
      row: 0,
      field: "CSV",
      message: "CSV file is empty or contains no data rows",
    });
    return result;
  }

  // Normalize rows
  const normalizedRows: CSVProduct[] = rows.map((row, index) => ({
    ...normalizeRow(row),
    rowIndex: index + 2, // +2 for 1-indexed + header row
  }));

  // Group variants by handle/title
  const productMap = new Map<string, ParsedProduct>();

  for (const row of normalizedRows) {
    // Validate required fields
    if (!row.title && !row.handle) {
      result.errors.push({
        row: row.rowIndex,
        field: "title",
        message: "Product must have a title or handle",
      });
      continue;
    }

    const title = row.title || row.handle || "";
    const handle = row.handle || generateHandle(title);
    const productKey = handle;

    // Get or create product
    let product = productMap.get(productKey);
    if (!product) {
      product = {
        handle,
        title,
        descriptionHtml: row.body_html || undefined,
        vendor: row.vendor || undefined,
        productType: row.product_type || undefined,
        tags: row.tags ? row.tags.split(",").map((t) => t.trim()).filter(Boolean) : [],
        published: row.published?.toLowerCase() !== "false",
        variants: [],
        images: [],
        seo: {
          title: row.seo_title || undefined,
          description: row.seo_description || undefined,
        },
        csvRowIndices: [],
      };
      productMap.set(productKey, product);
    }

    product.csvRowIndices.push(row.rowIndex);

    // Add variant
    const variant: ParsedVariant = {
      sku: row.variant_sku || undefined,
      price: row.variant_price || "0.00",
      compareAtPrice: row.variant_compare_at_price || undefined,
      weight: row.variant_grams ? parseFloat(row.variant_grams) : undefined,
      weightUnit: "GRAMS",
      inventoryQty: row.variant_inventory_qty ? parseInt(row.variant_inventory_qty, 10) : undefined,
      options: [],
    };

    // Add options
    if (row.option1_value) {
      variant.options.push(row.option1_value);
    }
    if (row.option2_value) {
      variant.options.push(row.option2_value);
    }
    if (row.option3_value) {
      variant.options.push(row.option3_value);
    }

    // Validate price
    const priceNum = parseFloat(variant.price);
    if (isNaN(priceNum) || priceNum < 0) {
      result.warnings.push({
        row: row.rowIndex,
        field: "price",
        message: `Invalid price "${row.variant_price}", defaulting to 0.00`,
      });
      variant.price = "0.00";
    }

    product.variants.push(variant);

    // Add image if present
    if (row.image_src) {
      // Check if image already exists
      const imageExists = product.images.some((img) => img.src === row.image_src);
      if (!imageExists) {
        product.images.push({
          src: row.image_src,
          altText: row.image_alt_text || undefined,
          position: product.images.length + 1,
        });
      }
    }

    result.validRows++;
  }

  // Convert map to array
  result.products = Array.from(productMap.values());

  // Validate products
  for (const product of result.products) {
    // Check for duplicate SKUs within product
    const skus = product.variants.map((v) => v.sku).filter(Boolean);
    const uniqueSkus = new Set(skus);
    if (skus.length !== uniqueSkus.size) {
      result.warnings.push({
        row: product.csvRowIndices[0],
        field: "sku",
        message: `Product "${product.title}" has duplicate SKUs within variants`,
      });
    }

    // Check for missing prices
    for (const variant of product.variants) {
      if (!variant.price || variant.price === "0.00") {
        result.warnings.push({
          row: product.csvRowIndices[0],
          field: "price",
          message: `Variant may have missing or zero price`,
        });
        break;
      }
    }

    // Check image URLs
    for (const image of product.images) {
      if (!image.src.startsWith("http://") && !image.src.startsWith("https://")) {
        result.warnings.push({
          row: product.csvRowIndices[0],
          field: "image",
          message: `Image URL "${image.src}" may be invalid`,
        });
      }
    }
  }

  // Set validity based on critical errors only
  result.valid = result.errors.length === 0;

  return result;
}

export function generateCleanedCSV(products: ParsedProduct[]): string {
  const rows: Record<string, string>[] = [];

  for (const product of products) {
    for (let i = 0; i < product.variants.length; i++) {
      const variant = product.variants[i];
      const isFirstVariant = i === 0;
      const image = isFirstVariant ? product.images[0] : undefined;

      rows.push({
        Handle: product.handle,
        Title: isFirstVariant ? product.title : "",
        "Body (HTML)": isFirstVariant ? product.descriptionHtml || "" : "",
        Vendor: isFirstVariant ? product.vendor || "" : "",
        "Product Type": isFirstVariant ? product.productType || "" : "",
        Tags: isFirstVariant ? product.tags.join(", ") : "",
        Published: isFirstVariant ? (product.published ? "TRUE" : "FALSE") : "",
        "Option1 Name": variant.options[0] ? "Size" : "",
        "Option1 Value": variant.options[0] || "",
        "Option2 Name": variant.options[1] ? "Color" : "",
        "Option2 Value": variant.options[1] || "",
        "Option3 Name": variant.options[2] ? "Material" : "",
        "Option3 Value": variant.options[2] || "",
        "Variant SKU": variant.sku || "",
        "Variant Price": variant.price,
        "Variant Compare At Price": variant.compareAtPrice || "",
        "Variant Grams": variant.weight?.toString() || "",
        "Variant Inventory Qty": variant.inventoryQty?.toString() || "",
        "Image Src": image?.src || "",
        "Image Alt Text": image?.altText || "",
        "SEO Title": isFirstVariant ? product.seo?.title || "" : "",
        "SEO Description": isFirstVariant ? product.seo?.description || "" : "",
      });
    }
  }

  return Papa.unparse(rows);
}
