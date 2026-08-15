import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  integer,
  decimal,
  jsonb,
} from "drizzle-orm/pg-core";

// Store configurations
export const stores = pgTable("stores", {
  id: uuid("id").primaryKey().defaultRandom(),
  shopDomain: varchar("shop_domain", { length: 255 }).notNull().unique(),
  shopName: varchar("shop_name", { length: 255 }),
  accessToken: text("access_token").notNull(),
  apiVersion: varchar("api_version", { length: 50 }).default("2024-01"),
  currency: varchar("currency", { length: 10 }).default("USD"),
  targetMarket: varchar("target_market", { length: 100 }).default("United States"),
  writeAccessVerified: boolean("write_access_verified").default(false),
  lastConnectedAt: timestamp("last_connected_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Business information
export const businessInfo = pgTable("business_info", {
  id: uuid("id").primaryKey().defaultRandom(),
  storeId: uuid("store_id").references(() => stores.id).notNull(),
  businessName: varchar("business_name", { length: 255 }),
  businessDescription: text("business_description"),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 50 }),
  address: text("address"),
  city: varchar("city", { length: 100 }),
  state: varchar("state", { length: 100 }),
  postalCode: varchar("postal_code", { length: 20 }),
  country: varchar("country", { length: 100 }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Shipping information
export const shippingInfo = pgTable("shipping_info", {
  id: uuid("id").primaryKey().defaultRandom(),
  storeId: uuid("store_id").references(() => stores.id).notNull(),
  shippingCountries: text("shipping_countries"),
  shippingMethod: varchar("shipping_method", { length: 255 }),
  shippingCost: decimal("shipping_cost", { precision: 10, scale: 2 }),
  freeShippingThreshold: decimal("free_shipping_threshold", { precision: 10, scale: 2 }),
  processingTime: varchar("processing_time", { length: 100 }),
  estimatedDelivery: varchar("estimated_delivery", { length: 100 }),
  trackingAvailable: boolean("tracking_available").default(true),
  expressAvailable: boolean("express_available").default(false),
  expressShippingCost: decimal("express_shipping_cost", { precision: 10, scale: 2 }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Return/Refund policy information
export const returnInfo = pgTable("return_info", {
  id: uuid("id").primaryKey().defaultRandom(),
  storeId: uuid("store_id").references(() => stores.id).notNull(),
  returnPeriodDays: integer("return_period_days").default(30),
  refundPeriodDays: integer("refund_period_days").default(14),
  returnConditions: text("return_conditions"),
  excludedProducts: text("excluded_products"),
  returnShippingResponsibility: varchar("return_shipping_responsibility", { length: 50 }).default("customer"),
  restockingFeePercent: integer("restocking_fee_percent").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Product mappings from CSV to Shopify
export const productMappings = pgTable("product_mappings", {
  id: uuid("id").primaryKey().defaultRandom(),
  storeId: uuid("store_id").references(() => stores.id).notNull(),
  csvRowIndex: integer("csv_row_index"),
  sku: varchar("sku", { length: 255 }),
  handle: varchar("handle", { length: 255 }),
  title: varchar("title", { length: 500 }),
  shopifyProductId: varchar("shopify_product_id", { length: 100 }),
  shopifyVariantIds: jsonb("shopify_variant_ids"),
  status: varchar("status", { length: 50 }).default("pending"),
  lastSyncedAt: timestamp("last_synced_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Collection mappings
export const collectionMappings = pgTable("collection_mappings", {
  id: uuid("id").primaryKey().defaultRandom(),
  storeId: uuid("store_id").references(() => stores.id).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  handle: varchar("handle", { length: 255 }),
  shopifyCollectionId: varchar("shopify_collection_id", { length: 100 }),
  collectionType: varchar("collection_type", { length: 50 }).default("smart"),
  productCount: integer("product_count").default(0),
  status: varchar("status", { length: 50 }).default("pending"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Page mappings
export const pageMappings = pgTable("page_mappings", {
  id: uuid("id").primaryKey().defaultRandom(),
  storeId: uuid("store_id").references(() => stores.id).notNull(),
  pageType: varchar("page_type", { length: 50 }).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  handle: varchar("handle", { length: 255 }),
  shopifyPageId: varchar("shopify_page_id", { length: 100 }),
  content: text("content"),
  status: varchar("status", { length: 50 }).default("pending"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Build jobs for tracking progress
export const buildJobs = pgTable("build_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  storeId: uuid("store_id").references(() => stores.id).notNull(),
  status: varchar("status", { length: 50 }).default("pending"),
  currentStep: varchar("current_step", { length: 100 }),
  totalSteps: integer("total_steps").default(0),
  completedSteps: integer("completed_steps").default(0),
  productsTotal: integer("products_total").default(0),
  productsCreated: integer("products_created").default(0),
  productsUpdated: integer("products_updated").default(0),
  productsFailed: integer("products_failed").default(0),
  collectionsTotal: integer("collections_total").default(0),
  collectionsCreated: integer("collections_created").default(0),
  collectionsFailed: integer("collections_failed").default(0),
  pagesTotal: integer("pages_total").default(0),
  pagesCreated: integer("pages_created").default(0),
  pagesFailed: integer("pages_failed").default(0),
  errorLog: jsonb("error_log"),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Apply log for tracking individual operations
export const applyLog = pgTable("apply_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  buildJobId: uuid("build_job_id").references(() => buildJobs.id).notNull(),
  storeId: uuid("store_id").references(() => stores.id).notNull(),
  resourceType: varchar("resource_type", { length: 50 }).notNull(),
  resourceId: varchar("resource_id", { length: 255 }),
  action: varchar("action", { length: 50 }).notNull(),
  status: varchar("status", { length: 50 }).default("pending"),
  requestPayload: jsonb("request_payload"),
  responsePayload: jsonb("response_payload"),
  shopifyErrors: jsonb("shopify_errors"),
  userErrors: jsonb("user_errors"),
  verified: boolean("verified").default(false),
  verificationDetails: jsonb("verification_details"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").defaultNow(),
});

// GMC Feed entries
export const gmcFeedEntries = pgTable("gmc_feed_entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  storeId: uuid("store_id").references(() => stores.id).notNull(),
  productMappingId: uuid("product_mapping_id").references(() => productMappings.id),
  shopifyProductId: varchar("shopify_product_id", { length: 100 }),
  gmcId: varchar("gmc_id", { length: 255 }),
  title: varchar("title", { length: 500 }),
  description: text("description"),
  link: text("link"),
  imageLink: text("image_link"),
  availability: varchar("availability", { length: 50 }),
  price: varchar("price", { length: 50 }),
  brand: varchar("brand", { length: 255 }),
  gtin: varchar("gtin", { length: 50 }),
  mpn: varchar("mpn", { length: 100 }),
  condition: varchar("condition", { length: 50 }).default("new"),
  googleProductCategory: varchar("google_product_category", { length: 500 }),
  validationStatus: varchar("validation_status", { length: 50 }).default("pending"),
  validationErrors: jsonb("validation_errors"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});
