import { ShopifyClient } from "../shopify/client";
import { ApplyEngine, ProductInput, CollectionInput, PageInput } from "../apply/engine";
import { ParsedProduct } from "../shopify/types";
import { analyzeCatalog, generatePageContent, BusinessContext, SuggestedCollection } from "../ai/optimizer";
import { PRODUCT_BY_HANDLE_QUERY, PAGE_BY_HANDLE_QUERY, COLLECTION_BY_HANDLE_QUERY } from "../shopify/queries";

export interface BuildConfig {
  shopDomain: string;
  accessToken: string;
  apiVersion?: string;
  targetMarket: string;
  currency: string;
  businessInfo: {
    name: string;
    description?: string;
    email?: string;
    phone?: string;
    address?: string;
  };
  shippingInfo: {
    countries?: string;
    processingTime?: string;
    estimatedDelivery?: string;
    freeShippingThreshold?: number;
    trackingAvailable?: boolean;
  };
  returnInfo: {
    returnPeriodDays?: number;
    refundPeriodDays?: number;
    returnConditions?: string;
  };
  openAiKey?: string;
}

export interface BuildStep {
  name: string;
  status: "pending" | "running" | "completed" | "failed" | "skipped";
  message?: string;
  details?: Record<string, unknown>;
}

export interface BuildResult {
  success: boolean;
  steps: BuildStep[];
  summary: {
    productsCreated: number;
    productsUpdated: number;
    productsFailed: number;
    collectionsCreated: number;
    collectionsFailed: number;
    pagesCreated: number;
    pagesFailed: number;
    seoOptimized: number;
    manualActionsRequired: string[];
  };
  gmcFeedCsv?: string;
  errors: string[];
}

interface ProductQueryResponse {
  productByHandle?: {
    id: string;
    title: string;
    handle: string;
  };
}

interface CollectionQueryResponse {
  collectionByHandle?: {
    id: string;
    title: string;
    handle: string;
  };
}

interface PageQueryResponse {
  pageByHandle?: {
    id: string;
    title: string;
    handle: string;
  };
}

export class StoreBuilder {
  private client: ShopifyClient;
  private applyEngine: ApplyEngine;
  private config: BuildConfig;
  private steps: BuildStep[] = [];
  private productIdMap: Map<string, string> = new Map(); // handle -> shopifyId
  private collectionIdMap: Map<string, string> = new Map(); // handle -> shopifyId

  constructor(config: BuildConfig) {
    this.config = config;
    this.client = new ShopifyClient({
      shopDomain: config.shopDomain,
      accessToken: config.accessToken,
      apiVersion: config.apiVersion,
    });
    this.applyEngine = new ApplyEngine(this.client);
  }

  private addStep(name: string): BuildStep {
    const step: BuildStep = { name, status: "pending" };
    this.steps.push(step);
    return step;
  }

  private updateStep(step: BuildStep, update: Partial<BuildStep>): void {
    Object.assign(step, update);
  }

  async build(products: ParsedProduct[]): Promise<BuildResult> {
    const result: BuildResult = {
      success: true,
      steps: this.steps,
      summary: {
        productsCreated: 0,
        productsUpdated: 0,
        productsFailed: 0,
        collectionsCreated: 0,
        collectionsFailed: 0,
        pagesCreated: 0,
        pagesFailed: 0,
        seoOptimized: 0,
        manualActionsRequired: [],
      },
      errors: [],
    };

    try {
      // Step 1: Analyze catalog
      const analyzeStep = this.addStep("Analyzing catalog");
      this.updateStep(analyzeStep, { status: "running" });
      
      const businessContext: BusinessContext = {
        businessName: this.config.businessInfo.name,
        businessDescription: this.config.businessInfo.description,
        targetMarket: this.config.targetMarket,
        currency: this.config.currency,
        shippingInfo: this.config.shippingInfo,
        returnInfo: this.config.returnInfo,
      };

      let catalogAnalysis;
      if (this.config.openAiKey) {
        try {
          catalogAnalysis = await analyzeCatalog(products, businessContext, this.config.openAiKey);
          this.updateStep(analyzeStep, {
            status: "completed",
            message: `Found ${catalogAnalysis.suggestedCollections.length} collections`,
            details: {
              categories: catalogAnalysis.categories.length,
              collections: catalogAnalysis.suggestedCollections.length,
            },
          });
        } catch (error) {
          this.updateStep(analyzeStep, {
            status: "completed",
            message: "Using default analysis (AI unavailable)",
          });
          catalogAnalysis = this.getDefaultAnalysis(products);
        }
      } else {
        catalogAnalysis = this.getDefaultAnalysis(products);
        this.updateStep(analyzeStep, {
          status: "completed",
          message: "Using default analysis (no AI key)",
        });
      }

      // Step 2: Import/Update Products
      const productsStep = this.addStep("Processing products");
      this.updateStep(productsStep, { status: "running" });

      for (const product of products) {
        const productResult = await this.processProduct(product);
        
        if (productResult.created) {
          result.summary.productsCreated++;
        } else if (productResult.updated) {
          result.summary.productsUpdated++;
        } else if (productResult.failed) {
          result.summary.productsFailed++;
          result.errors.push(`Product "${product.title}": ${productResult.error}`);
        }
      }

      this.updateStep(productsStep, {
        status: result.summary.productsFailed > 0 ? "completed" : "completed",
        message: `Created: ${result.summary.productsCreated}, Updated: ${result.summary.productsUpdated}, Failed: ${result.summary.productsFailed}`,
        details: {
          created: result.summary.productsCreated,
          updated: result.summary.productsUpdated,
          failed: result.summary.productsFailed,
        },
      });

      // Step 3: Create Collections
      const collectionsStep = this.addStep("Creating collections");
      this.updateStep(collectionsStep, { status: "running" });

      for (const collection of catalogAnalysis.suggestedCollections) {
        const collectionResult = await this.processCollection(collection);
        
        if (collectionResult.created) {
          result.summary.collectionsCreated++;
        } else if (collectionResult.failed) {
          result.summary.collectionsFailed++;
          result.errors.push(`Collection "${collection.title}": ${collectionResult.error}`);
        }
      }

      this.updateStep(collectionsStep, {
        status: "completed",
        message: `Created: ${result.summary.collectionsCreated}, Failed: ${result.summary.collectionsFailed}`,
      });

      // Step 4: Create Pages
      const pagesStep = this.addStep("Creating pages");
      this.updateStep(pagesStep, { status: "running" });

      const pageTypes: Array<"about" | "contact" | "faq" | "shipping" | "returns"> = [
        "about",
        "contact",
        "faq",
        "shipping",
        "returns",
      ];

      for (const pageType of pageTypes) {
        const pageResult = await this.processPage(pageType, businessContext);
        
        if (pageResult.created || pageResult.updated) {
          result.summary.pagesCreated++;
        } else if (pageResult.failed) {
          result.summary.pagesFailed++;
          result.errors.push(`Page "${pageType}": ${pageResult.error}`);
        }
      }

      this.updateStep(pagesStep, {
        status: "completed",
        message: `Created/Updated: ${result.summary.pagesCreated}, Failed: ${result.summary.pagesFailed}`,
      });

      // Step 5: Navigation (note: may require manual action)
      const navStep = this.addStep("Setting up navigation");
      this.updateStep(navStep, { status: "running" });
      
      // Navigation typically requires theme customization or metaobjects
      // For now, we note this as manual action
      result.summary.manualActionsRequired.push(
        "Navigation menus may need manual configuration in Shopify Admin > Online Store > Navigation"
      );
      
      this.updateStep(navStep, {
        status: "completed",
        message: "Navigation structure prepared - manual configuration may be required",
      });

      // Step 6: Theme/Homepage (limited by API)
      const themeStep = this.addStep("Homepage configuration");
      this.updateStep(themeStep, { status: "running" });
      
      result.summary.manualActionsRequired.push(
        "Homepage content requires theme customization in Shopify Admin > Online Store > Themes > Customize"
      );
      
      this.updateStep(themeStep, {
        status: "completed",
        message: "Theme modification requires manual action",
      });

      // Step 7: Policies (typically require Shopify Admin)
      const policiesStep = this.addStep("Store policies");
      this.updateStep(policiesStep, { status: "running" });
      
      result.summary.manualActionsRequired.push(
        "Legal policies (Privacy, Terms, Refund) require manual configuration in Shopify Admin > Settings > Policies"
      );
      
      this.updateStep(policiesStep, {
        status: "completed",
        message: "Policy pages created - legal policies require manual configuration",
      });

      // Determine overall success
      result.success =
        result.summary.productsFailed === 0 &&
        result.summary.collectionsFailed === 0 &&
        result.summary.pagesFailed === 0;

    } catch (error) {
      result.success = false;
      result.errors.push(error instanceof Error ? error.message : "Unknown error occurred");
    }

    result.steps = this.steps;
    return result;
  }

  private getDefaultAnalysis(products: ParsedProduct[]): { suggestedCollections: SuggestedCollection[] } {
    const productTypes = [...new Set(products.map((p) => p.productType).filter(Boolean))];
    
    return {
      suggestedCollections: productTypes.slice(0, 10).map((type) => ({
        title: type || "All Products",
        handle: (type || "all-products").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        description: `Browse our ${type?.toLowerCase() || "products"} collection`,
        matchingProductHandles: products.filter((p) => p.productType === type).map((p) => p.handle),
        ruleColumn: "PRODUCT_TYPE",
        ruleCondition: type,
      })),
    };
  }

  private async processProduct(
    product: ParsedProduct
  ): Promise<{ created?: boolean; updated?: boolean; failed?: boolean; error?: string }> {
    try {
      // Check if product already exists
      const existingResponse = await this.client.graphql<ProductQueryResponse>(
        PRODUCT_BY_HANDLE_QUERY,
        { handle: product.handle }
      );

      const existingProduct = existingResponse.data?.productByHandle;

      const productInput: ProductInput = {
        title: product.title,
        descriptionHtml: product.descriptionHtml,
        handle: product.handle,
        vendor: product.vendor,
        productType: product.productType,
        tags: product.tags,
        status: product.published ? "ACTIVE" : "DRAFT",
        seo: product.seo,
      };

      if (existingProduct) {
        // Update existing product
        productInput.id = existingProduct.id;
        const updateResult = await this.applyEngine.applyProductUpdate(productInput);

        if (updateResult.success && updateResult.verified) {
          this.productIdMap.set(product.handle, existingProduct.id);
          return { updated: true };
        } else {
          return { failed: true, error: updateResult.errors?.join(", ") || "Update failed" };
        }
      } else {
        // Create new product
        const createResult = await this.applyEngine.applyProductCreate(productInput);

        if (createResult.success && createResult.verified && createResult.shopifyId) {
          this.productIdMap.set(product.handle, createResult.shopifyId);
          return { created: true };
        } else {
          return { failed: true, error: createResult.errors?.join(", ") || "Create failed" };
        }
      }
    } catch (error) {
      return { failed: true, error: error instanceof Error ? error.message : "Unknown error" };
    }
  }

  private async processCollection(
    collection: SuggestedCollection
  ): Promise<{ created?: boolean; failed?: boolean; error?: string }> {
    try {
      // Check if collection already exists
      const existingResponse = await this.client.graphql<CollectionQueryResponse>(
        COLLECTION_BY_HANDLE_QUERY,
        { handle: collection.handle }
      );

      const existingCollection = existingResponse.data?.collectionByHandle;

      if (existingCollection) {
        this.collectionIdMap.set(collection.handle, existingCollection.id);
        
        // Add products to existing collection
        const productIds = collection.matchingProductHandles
          .map((handle) => this.productIdMap.get(handle))
          .filter(Boolean) as string[];

        if (productIds.length > 0) {
          await this.applyEngine.applyCollectionAddProducts(existingCollection.id, productIds);
        }
        
        return { created: false }; // Already existed
      }

      const collectionInput: CollectionInput = {
        title: collection.title,
        descriptionHtml: `<p>${collection.description}</p>`,
        handle: collection.handle,
      };

      // Add smart collection rules if available
      if (collection.ruleColumn && collection.ruleCondition) {
        collectionInput.ruleSet = {
          appliedDisjunctively: false,
          rules: [
            {
              column: collection.ruleColumn,
              relation: "EQUALS",
              condition: collection.ruleCondition,
            },
          ],
        };
      }

      const createResult = await this.applyEngine.applyCollectionCreate(collectionInput);

      if (createResult.success && createResult.verified && createResult.shopifyId) {
        this.collectionIdMap.set(collection.handle, createResult.shopifyId);

        // Add products to collection (for manual collections)
        if (!collectionInput.ruleSet) {
          const productIds = collection.matchingProductHandles
            .map((handle) => this.productIdMap.get(handle))
            .filter(Boolean) as string[];

          if (productIds.length > 0) {
            await this.applyEngine.applyCollectionAddProducts(createResult.shopifyId, productIds);
          }
        }

        return { created: true };
      } else {
        return { failed: true, error: createResult.errors?.join(", ") || "Create failed" };
      }
    } catch (error) {
      return { failed: true, error: error instanceof Error ? error.message : "Unknown error" };
    }
  }

  private async processPage(
    pageType: "about" | "contact" | "faq" | "shipping" | "returns",
    context: BusinessContext
  ): Promise<{ created?: boolean; updated?: boolean; failed?: boolean; error?: string }> {
    try {
      const handle = pageType === "returns" ? "returns-refunds" : pageType;

      // Check if page exists
      const existingResponse = await this.client.graphql<PageQueryResponse>(
        PAGE_BY_HANDLE_QUERY,
        { handle }
      );

      const existingPage = existingResponse.data?.pageByHandle;

      // Generate content
      let content: { title: string; body: string };
      if (this.config.openAiKey) {
        try {
          content = await generatePageContent(pageType, context, this.config.openAiKey);
        } catch {
          content = this.getDefaultPageContent(pageType, context);
        }
      } else {
        content = this.getDefaultPageContent(pageType, context);
      }

      const pageInput: PageInput = {
        title: content.title,
        body: content.body,
        handle,
        isPublished: true,
      };

      if (existingPage) {
        const updateResult = await this.applyEngine.applyPageUpdate(existingPage.id, pageInput);
        return updateResult.success ? { updated: true } : { failed: true, error: updateResult.errors?.join(", ") };
      } else {
        const createResult = await this.applyEngine.applyPageCreate(pageInput);
        return createResult.success ? { created: true } : { failed: true, error: createResult.errors?.join(", ") };
      }
    } catch (error) {
      return { failed: true, error: error instanceof Error ? error.message : "Unknown error" };
    }
  }

  private getDefaultPageContent(
    pageType: string,
    context: BusinessContext
  ): { title: string; body: string } {
    const defaults: Record<string, { title: string; body: string }> = {
      about: {
        title: "About Us",
        body: `<h1>About ${context.businessName}</h1>
<p>Welcome to ${context.businessName}. We are dedicated to serving customers in ${context.targetMarket}.</p>
${context.businessDescription ? `<p>${context.businessDescription}</p>` : ""}`,
      },
      contact: {
        title: "Contact Us",
        body: `<h1>Contact Us</h1>
<p>We'd love to hear from you! Please reach out with any questions about your order or our products.</p>
<p>We aim to respond within 24-48 business hours.</p>`,
      },
      faq: {
        title: "Frequently Asked Questions",
        body: `<h1>FAQ</h1>
<h2>Shipping</h2>
<p><strong>How long does shipping take?</strong></p>
<p>Processing: ${context.shippingInfo?.processingTime || "3-5 business days"}. Delivery times vary by location.</p>
<h2>Returns</h2>
<p><strong>What is your return policy?</strong></p>
<p>Returns accepted within ${context.returnInfo?.returnPeriodDays || 30} days.</p>`,
      },
      shipping: {
        title: "Shipping Policy",
        body: `<h1>Shipping Policy</h1>
<p><strong>Processing:</strong> ${context.shippingInfo?.processingTime || "3-5 business days"}</p>
<p><strong>Delivery:</strong> ${context.shippingInfo?.estimatedDelivery || "Varies by location"}</p>
<p><strong>Countries:</strong> ${context.shippingInfo?.countries || context.targetMarket}</p>`,
      },
      returns: {
        title: "Returns & Refunds",
        body: `<h1>Returns & Refunds Policy</h1>
<p><strong>Return Period:</strong> ${context.returnInfo?.returnPeriodDays || 30} days</p>
<p><strong>Refund Processing:</strong> ${context.returnInfo?.refundPeriodDays || 14} days after return received</p>
<p>Items must be unused and in original packaging.</p>`,
      },
    };

    return defaults[pageType] || { title: "Page", body: "<p>Content coming soon.</p>" };
  }

  getApplyLog() {
    return this.applyEngine.getLogEntries();
  }
}
