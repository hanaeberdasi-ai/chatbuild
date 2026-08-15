// Shopify API Types

export interface ShopifyConfig {
  shopDomain: string;
  accessToken: string;
  apiVersion?: string;
}

export interface ShopifyApiResponse<T = unknown> {
  data?: T;
  errors?: ShopifyGraphQLError[];
  extensions?: {
    cost?: {
      requestedQueryCost: number;
      actualQueryCost: number;
      throttleStatus: {
        maximumAvailable: number;
        currentlyAvailable: number;
        restoreRate: number;
      };
    };
  };
}

export interface ShopifyGraphQLError {
  message: string;
  locations?: { line: number; column: number }[];
  path?: string[];
  extensions?: Record<string, unknown>;
}

export interface UserError {
  field?: string[];
  message: string;
  code?: string;
}

export interface ShopInfo {
  id: string;
  name: string;
  email: string;
  myshopifyDomain: string;
  primaryDomain?: {
    url: string;
  };
  currencyCode: string;
  plan?: {
    displayName: string;
  };
}

export interface ProductInput {
  title: string;
  descriptionHtml?: string;
  handle?: string;
  vendor?: string;
  productType?: string;
  tags?: string[];
  status?: "ACTIVE" | "DRAFT" | "ARCHIVED";
  seo?: {
    title?: string;
    description?: string;
  };
}

export interface ProductVariantInput {
  price: string;
  compareAtPrice?: string;
  sku?: string;
  barcode?: string;
  weight?: number;
  weightUnit?: "GRAMS" | "KILOGRAMS" | "OUNCES" | "POUNDS";
  inventoryQuantities?: {
    locationId: string;
    availableQuantity: number;
  }[];
  options?: string[];
}

export interface ShopifyProduct {
  id: string;
  title: string;
  handle: string;
  descriptionHtml?: string;
  vendor?: string;
  productType?: string;
  tags: string[];
  status: string;
  variants: {
    edges: {
      node: {
        id: string;
        title: string;
        sku?: string;
        price: string;
        compareAtPrice?: string;
        inventoryQuantity?: number;
      };
    }[];
  };
  images?: {
    edges: {
      node: {
        id: string;
        url: string;
        altText?: string;
      };
    }[];
  };
  seo?: {
    title?: string;
    description?: string;
  };
}

export interface CollectionInput {
  title: string;
  descriptionHtml?: string;
  handle?: string;
  seo?: {
    title?: string;
    description?: string;
  };
  ruleSet?: {
    appliedDisjunctively: boolean;
    rules: {
      column: string;
      relation: string;
      condition: string;
    }[];
  };
}

export interface ShopifyCollection {
  id: string;
  title: string;
  handle: string;
  descriptionHtml?: string;
  productsCount?: number;
  seo?: {
    title?: string;
    description?: string;
  };
}

export interface PageInput {
  title: string;
  body: string;
  handle?: string;
  isPublished?: boolean;
  seo?: {
    title?: string;
    description?: string;
  };
}

export interface ShopifyPage {
  id: string;
  title: string;
  handle: string;
  body: string;
  bodySummary?: string;
  isPublished: boolean;
  publishedAt?: string;
}

export interface NavigationMenuItem {
  title: string;
  url: string;
  items?: NavigationMenuItem[];
}

export interface ShopifyMenu {
  id: string;
  title: string;
  handle: string;
  items: {
    id: string;
    title: string;
    url: string;
  }[];
}

export type ApplyStatus = 
  | "PENDING"
  | "APPLYING"
  | "APPLIED"
  | "FAILED"
  | "SKIPPED"
  | "MANUAL_REVIEW";

export interface ApplyResult {
  success: boolean;
  status: ApplyStatus;
  resourceType: string;
  resourceId?: string;
  shopifyId?: string;
  errors?: string[];
  userErrors?: UserError[];
  verified: boolean;
  verificationDetails?: Record<string, unknown>;
}

export interface ConnectionTestResult {
  connected: boolean;
  shopInfo?: ShopInfo;
  readAccess: boolean;
  writeAccess: boolean;
  permissions: {
    products: boolean;
    collections: boolean;
    pages: boolean;
    themes: boolean;
    navigation: boolean;
  };
  productCount?: number;
  errors?: string[];
}

export interface CSVProduct {
  rowIndex: number;
  handle?: string;
  title: string;
  body_html?: string;
  vendor?: string;
  product_type?: string;
  tags?: string;
  published?: string;
  option1_name?: string;
  option1_value?: string;
  option2_name?: string;
  option2_value?: string;
  option3_name?: string;
  option3_value?: string;
  variant_sku?: string;
  variant_price?: string;
  variant_compare_at_price?: string;
  variant_grams?: string;
  variant_inventory_qty?: string;
  image_src?: string;
  image_alt_text?: string;
  seo_title?: string;
  seo_description?: string;
  [key: string]: string | number | undefined;
}

export interface ParsedProduct {
  handle: string;
  title: string;
  descriptionHtml?: string;
  vendor?: string;
  productType?: string;
  tags: string[];
  published: boolean;
  variants: ParsedVariant[];
  images: ParsedImage[];
  seo?: {
    title?: string;
    description?: string;
  };
  csvRowIndices: number[];
}

export interface ParsedVariant {
  sku?: string;
  price: string;
  compareAtPrice?: string;
  weight?: number;
  weightUnit?: string;
  inventoryQty?: number;
  options: string[];
}

export interface ParsedImage {
  src: string;
  altText?: string;
  position: number;
}

export interface BuildProgress {
  jobId: string;
  status: "pending" | "running" | "completed" | "failed";
  currentStep: string;
  totalSteps: number;
  completedSteps: number;
  products: {
    total: number;
    created: number;
    updated: number;
    failed: number;
  };
  collections: {
    total: number;
    created: number;
    failed: number;
  };
  pages: {
    total: number;
    created: number;
    failed: number;
  };
  navigation: {
    updated: boolean;
    failed: boolean;
  };
  seo: {
    optimized: number;
    failed: number;
  };
  gmcFeed: {
    ready: number;
    warnings: number;
    errors: number;
  };
  errors: string[];
}
