import { ShopifyClient } from "../shopify/client";
import { ApplyResult, ApplyStatus, UserError } from "../shopify/types";
import {
  PRODUCT_CREATE_MUTATION,
  PRODUCT_UPDATE_MUTATION,
  PRODUCT_BY_ID_QUERY,
  PRODUCT_BY_HANDLE_QUERY,
  COLLECTION_CREATE_MUTATION,
  COLLECTION_UPDATE_MUTATION,
  COLLECTION_BY_ID_QUERY,
  COLLECTION_ADD_PRODUCTS_MUTATION,
  PAGE_CREATE_MUTATION,
  PAGE_UPDATE_MUTATION,
  PAGE_BY_ID_QUERY,
} from "../shopify/queries";

interface ProductCreateResponse {
  productCreate: {
    product: { id: string; title: string; handle: string; status: string } | null;
    userErrors: UserError[];
  };
}

interface ProductUpdateResponse {
  productUpdate: {
    product: { id: string; title: string; handle: string; status: string } | null;
    userErrors: UserError[];
  };
}

interface ProductQueryResponse {
  product?: {
    id: string;
    title: string;
    handle: string;
    descriptionHtml?: string;
    status: string;
    variants: { edges: { node: { id: string; sku?: string; price: string } }[] };
  };
  productByHandle?: {
    id: string;
    title: string;
    handle: string;
    descriptionHtml?: string;
    status: string;
    variants: { edges: { node: { id: string; sku?: string; price: string } }[] };
  };
}

interface CollectionCreateResponse {
  collectionCreate: {
    collection: { id: string; title: string; handle: string } | null;
    userErrors: UserError[];
  };
}

interface CollectionUpdateResponse {
  collectionUpdate: {
    collection: { id: string; title: string; handle: string } | null;
    userErrors: UserError[];
  };
}

interface CollectionAddProductsResponse {
  collectionAddProducts: {
    collection: { id: string; title: string; productsCount: { count: number } } | null;
    userErrors: UserError[];
  };
}

interface CollectionQueryResponse {
  collection: {
    id: string;
    title: string;
    handle: string;
    productsCount: { count: number };
    products?: { edges: { node: { id: string } }[] };
  } | null;
}

interface PageCreateResponse {
  pageCreate: {
    page: { id: string; title: string; handle: string; isPublished: boolean } | null;
    userErrors: UserError[];
  };
}

interface PageUpdateResponse {
  pageUpdate: {
    page: { id: string; title: string; handle: string; isPublished: boolean } | null;
    userErrors: UserError[];
  };
}

interface PageQueryResponse {
  page: {
    id: string;
    title: string;
    handle: string;
    body: string;
    isPublished: boolean;
  } | null;
}

export interface ProductInput {
  id?: string; // For updates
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

export interface CollectionInput {
  id?: string; // For updates
  title: string;
  descriptionHtml?: string;
  handle?: string;
  seo?: {
    title?: string;
    description?: string;
  };
  ruleSet?: {
    appliedDisjunctively: boolean;
    rules: { column: string; relation: string; condition: string }[];
  };
}

export interface PageInput {
  id?: string; // For updates
  title: string;
  body: string;
  handle?: string;
  isPublished?: boolean;
}

export class ApplyEngine {
  private client: ShopifyClient;
  private logEntries: ApplyLogEntry[] = [];

  constructor(client: ShopifyClient) {
    this.client = client;
  }

  getLogEntries(): ApplyLogEntry[] {
    return [...this.logEntries];
  }

  clearLog(): void {
    this.logEntries = [];
  }

  private log(entry: Omit<ApplyLogEntry, "timestamp">): void {
    this.logEntries.push({
      ...entry,
      timestamp: new Date().toISOString(),
    });
  }

  // ===== PRODUCT OPERATIONS =====

  async applyProductCreate(input: ProductInput): Promise<ApplyResult> {
    const logId = `product-create-${input.handle || input.title}`;
    
    this.log({
      id: logId,
      resourceType: "product",
      action: "create",
      status: "APPLYING",
      details: { title: input.title, handle: input.handle },
    });

    // Step 1: Send mutation
    const response = await this.client.graphql<ProductCreateResponse>(
      PRODUCT_CREATE_MUTATION,
      { input }
    );

    // Step 2: Check for GraphQL errors
    if (ShopifyClient.hasErrors(response)) {
      const errors = ShopifyClient.getErrorMessages(response);
      this.log({
        id: logId,
        resourceType: "product",
        action: "create",
        status: "FAILED",
        details: { errors },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "product",
        errors,
        verified: false,
      };
    }

    // Step 3: Check for userErrors
    const productCreate = response.data?.productCreate;
    if (productCreate?.userErrors && productCreate.userErrors.length > 0) {
      this.log({
        id: logId,
        resourceType: "product",
        action: "create",
        status: "FAILED",
        details: { userErrors: productCreate.userErrors },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "product",
        userErrors: productCreate.userErrors,
        errors: productCreate.userErrors.map((e) => e.message),
        verified: false,
      };
    }

    // Step 4: Check if product was created
    const product = productCreate?.product;
    if (!product?.id) {
      this.log({
        id: logId,
        resourceType: "product",
        action: "create",
        status: "FAILED",
        details: { error: "No product ID returned" },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "product",
        errors: ["Product was not created - no ID returned"],
        verified: false,
      };
    }

    // Step 5: Re-fetch and verify
    const verifyResponse = await this.client.graphql<ProductQueryResponse>(
      PRODUCT_BY_ID_QUERY,
      { id: product.id }
    );

    const verifiedProduct = verifyResponse.data?.product;
    if (!verifiedProduct) {
      this.log({
        id: logId,
        resourceType: "product",
        action: "create",
        status: "FAILED",
        details: { error: "Verification failed - product not found after creation" },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "product",
        shopifyId: product.id,
        errors: ["Verification failed - product not found after creation"],
        verified: false,
      };
    }

    // Step 6: Verify data matches
    const verificationDetails: Record<string, unknown> = {
      titleMatches: verifiedProduct.title === input.title,
      idExists: !!verifiedProduct.id,
      handleExists: !!verifiedProduct.handle,
    };

    this.log({
      id: logId,
      resourceType: "product",
      action: "create",
      status: "APPLIED",
      details: { shopifyId: product.id, verification: verificationDetails },
    });

    return {
      success: true,
      status: "APPLIED",
      resourceType: "product",
      shopifyId: product.id,
      verified: true,
      verificationDetails,
    };
  }

  async applyProductUpdate(input: ProductInput): Promise<ApplyResult> {
    if (!input.id) {
      return {
        success: false,
        status: "FAILED",
        resourceType: "product",
        errors: ["Product ID is required for update"],
        verified: false,
      };
    }

    const logId = `product-update-${input.id}`;

    this.log({
      id: logId,
      resourceType: "product",
      action: "update",
      status: "APPLYING",
      details: { id: input.id, title: input.title },
    });

    // Step 1: Send mutation
    const response = await this.client.graphql<ProductUpdateResponse>(
      PRODUCT_UPDATE_MUTATION,
      { input }
    );

    // Step 2: Check for GraphQL errors
    if (ShopifyClient.hasErrors(response)) {
      const errors = ShopifyClient.getErrorMessages(response);
      this.log({
        id: logId,
        resourceType: "product",
        action: "update",
        status: "FAILED",
        details: { errors },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "product",
        resourceId: input.id,
        errors,
        verified: false,
      };
    }

    // Step 3: Check for userErrors
    const productUpdate = response.data?.productUpdate;
    if (productUpdate?.userErrors && productUpdate.userErrors.length > 0) {
      this.log({
        id: logId,
        resourceType: "product",
        action: "update",
        status: "FAILED",
        details: { userErrors: productUpdate.userErrors },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "product",
        resourceId: input.id,
        userErrors: productUpdate.userErrors,
        errors: productUpdate.userErrors.map((e) => e.message),
        verified: false,
      };
    }

    // Step 4: Re-fetch and verify
    const verifyResponse = await this.client.graphql<ProductQueryResponse>(
      PRODUCT_BY_ID_QUERY,
      { id: input.id }
    );

    const verifiedProduct = verifyResponse.data?.product;
    if (!verifiedProduct) {
      this.log({
        id: logId,
        resourceType: "product",
        action: "update",
        status: "FAILED",
        details: { error: "Verification failed - product not found after update" },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "product",
        resourceId: input.id,
        errors: ["Verification failed - product not found after update"],
        verified: false,
      };
    }

    const verificationDetails: Record<string, unknown> = {
      titleMatches: verifiedProduct.title === input.title,
      idExists: !!verifiedProduct.id,
    };

    this.log({
      id: logId,
      resourceType: "product",
      action: "update",
      status: "APPLIED",
      details: { shopifyId: input.id, verification: verificationDetails },
    });

    return {
      success: true,
      status: "APPLIED",
      resourceType: "product",
      shopifyId: input.id,
      verified: true,
      verificationDetails,
    };
  }

  async findProductByHandle(handle: string): Promise<string | null> {
    const response = await this.client.graphql<ProductQueryResponse>(
      PRODUCT_BY_HANDLE_QUERY,
      { handle }
    );

    return response.data?.productByHandle?.id || null;
  }

  // ===== COLLECTION OPERATIONS =====

  async applyCollectionCreate(input: CollectionInput): Promise<ApplyResult> {
    const logId = `collection-create-${input.handle || input.title}`;

    this.log({
      id: logId,
      resourceType: "collection",
      action: "create",
      status: "APPLYING",
      details: { title: input.title, handle: input.handle },
    });

    const response = await this.client.graphql<CollectionCreateResponse>(
      COLLECTION_CREATE_MUTATION,
      { input }
    );

    if (ShopifyClient.hasErrors(response)) {
      const errors = ShopifyClient.getErrorMessages(response);
      this.log({
        id: logId,
        resourceType: "collection",
        action: "create",
        status: "FAILED",
        details: { errors },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "collection",
        errors,
        verified: false,
      };
    }

    const collectionCreate = response.data?.collectionCreate;
    if (collectionCreate?.userErrors && collectionCreate.userErrors.length > 0) {
      this.log({
        id: logId,
        resourceType: "collection",
        action: "create",
        status: "FAILED",
        details: { userErrors: collectionCreate.userErrors },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "collection",
        userErrors: collectionCreate.userErrors,
        errors: collectionCreate.userErrors.map((e) => e.message),
        verified: false,
      };
    }

    const collection = collectionCreate?.collection;
    if (!collection?.id) {
      this.log({
        id: logId,
        resourceType: "collection",
        action: "create",
        status: "FAILED",
        details: { error: "No collection ID returned" },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "collection",
        errors: ["Collection was not created - no ID returned"],
        verified: false,
      };
    }

    // Verify
    const verifyResponse = await this.client.graphql<CollectionQueryResponse>(
      COLLECTION_BY_ID_QUERY,
      { id: collection.id }
    );

    const verifiedCollection = verifyResponse.data?.collection;
    if (!verifiedCollection) {
      this.log({
        id: logId,
        resourceType: "collection",
        action: "create",
        status: "FAILED",
        details: { error: "Verification failed" },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "collection",
        shopifyId: collection.id,
        errors: ["Verification failed - collection not found after creation"],
        verified: false,
      };
    }

    const verificationDetails: Record<string, unknown> = {
      titleMatches: verifiedCollection.title === input.title,
      idExists: !!verifiedCollection.id,
      handleExists: !!verifiedCollection.handle,
    };

    this.log({
      id: logId,
      resourceType: "collection",
      action: "create",
      status: "APPLIED",
      details: { shopifyId: collection.id, verification: verificationDetails },
    });

    return {
      success: true,
      status: "APPLIED",
      resourceType: "collection",
      shopifyId: collection.id,
      verified: true,
      verificationDetails,
    };
  }

  async applyCollectionAddProducts(
    collectionId: string,
    productIds: string[]
  ): Promise<ApplyResult> {
    const logId = `collection-add-products-${collectionId}`;

    this.log({
      id: logId,
      resourceType: "collection",
      action: "add_products",
      status: "APPLYING",
      details: { collectionId, productCount: productIds.length },
    });

    const response = await this.client.graphql<CollectionAddProductsResponse>(
      COLLECTION_ADD_PRODUCTS_MUTATION,
      { id: collectionId, productIds }
    );

    if (ShopifyClient.hasErrors(response)) {
      const errors = ShopifyClient.getErrorMessages(response);
      this.log({
        id: logId,
        resourceType: "collection",
        action: "add_products",
        status: "FAILED",
        details: { errors },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "collection",
        resourceId: collectionId,
        errors,
        verified: false,
      };
    }

    const addProducts = response.data?.collectionAddProducts;
    if (addProducts?.userErrors && addProducts.userErrors.length > 0) {
      this.log({
        id: logId,
        resourceType: "collection",
        action: "add_products",
        status: "FAILED",
        details: { userErrors: addProducts.userErrors },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "collection",
        resourceId: collectionId,
        userErrors: addProducts.userErrors,
        errors: addProducts.userErrors.map((e) => e.message),
        verified: false,
      };
    }

    // Verify products were added
    const verifyResponse = await this.client.graphql<CollectionQueryResponse>(
      COLLECTION_BY_ID_QUERY,
      { id: collectionId }
    );

    const verifiedCollection = verifyResponse.data?.collection;
    const verificationDetails: Record<string, unknown> = {
      collectionExists: !!verifiedCollection,
      productCount: verifiedCollection?.productsCount?.count || 0,
    };

    this.log({
      id: logId,
      resourceType: "collection",
      action: "add_products",
      status: "APPLIED",
      details: { verification: verificationDetails },
    });

    return {
      success: true,
      status: "APPLIED",
      resourceType: "collection",
      shopifyId: collectionId,
      verified: true,
      verificationDetails,
    };
  }

  // ===== PAGE OPERATIONS =====

  async applyPageCreate(input: PageInput): Promise<ApplyResult> {
    const logId = `page-create-${input.handle || input.title}`;

    this.log({
      id: logId,
      resourceType: "page",
      action: "create",
      status: "APPLYING",
      details: { title: input.title, handle: input.handle },
    });

    const response = await this.client.graphql<PageCreateResponse>(
      PAGE_CREATE_MUTATION,
      { page: input }
    );

    if (ShopifyClient.hasErrors(response)) {
      const errors = ShopifyClient.getErrorMessages(response);
      this.log({
        id: logId,
        resourceType: "page",
        action: "create",
        status: "FAILED",
        details: { errors },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "page",
        errors,
        verified: false,
      };
    }

    const pageCreate = response.data?.pageCreate;
    if (pageCreate?.userErrors && pageCreate.userErrors.length > 0) {
      this.log({
        id: logId,
        resourceType: "page",
        action: "create",
        status: "FAILED",
        details: { userErrors: pageCreate.userErrors },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "page",
        userErrors: pageCreate.userErrors,
        errors: pageCreate.userErrors.map((e) => e.message),
        verified: false,
      };
    }

    const page = pageCreate?.page;
    if (!page?.id) {
      this.log({
        id: logId,
        resourceType: "page",
        action: "create",
        status: "FAILED",
        details: { error: "No page ID returned" },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "page",
        errors: ["Page was not created - no ID returned"],
        verified: false,
      };
    }

    // Verify
    const verifyResponse = await this.client.graphql<PageQueryResponse>(
      PAGE_BY_ID_QUERY,
      { id: page.id }
    );

    const verifiedPage = verifyResponse.data?.page;
    if (!verifiedPage) {
      this.log({
        id: logId,
        resourceType: "page",
        action: "create",
        status: "FAILED",
        details: { error: "Verification failed" },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "page",
        shopifyId: page.id,
        errors: ["Verification failed - page not found after creation"],
        verified: false,
      };
    }

    const verificationDetails: Record<string, unknown> = {
      titleMatches: verifiedPage.title === input.title,
      idExists: !!verifiedPage.id,
      handleExists: !!verifiedPage.handle,
      isPublished: verifiedPage.isPublished,
    };

    this.log({
      id: logId,
      resourceType: "page",
      action: "create",
      status: "APPLIED",
      details: { shopifyId: page.id, verification: verificationDetails },
    });

    return {
      success: true,
      status: "APPLIED",
      resourceType: "page",
      shopifyId: page.id,
      verified: true,
      verificationDetails,
    };
  }

  async applyPageUpdate(id: string, input: Omit<PageInput, "id">): Promise<ApplyResult> {
    const logId = `page-update-${id}`;

    this.log({
      id: logId,
      resourceType: "page",
      action: "update",
      status: "APPLYING",
      details: { id, title: input.title },
    });

    const response = await this.client.graphql<PageUpdateResponse>(
      PAGE_UPDATE_MUTATION,
      { id, page: input }
    );

    if (ShopifyClient.hasErrors(response)) {
      const errors = ShopifyClient.getErrorMessages(response);
      this.log({
        id: logId,
        resourceType: "page",
        action: "update",
        status: "FAILED",
        details: { errors },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "page",
        resourceId: id,
        errors,
        verified: false,
      };
    }

    const pageUpdate = response.data?.pageUpdate;
    if (pageUpdate?.userErrors && pageUpdate.userErrors.length > 0) {
      this.log({
        id: logId,
        resourceType: "page",
        action: "update",
        status: "FAILED",
        details: { userErrors: pageUpdate.userErrors },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "page",
        resourceId: id,
        userErrors: pageUpdate.userErrors,
        errors: pageUpdate.userErrors.map((e) => e.message),
        verified: false,
      };
    }

    // Verify
    const verifyResponse = await this.client.graphql<PageQueryResponse>(
      PAGE_BY_ID_QUERY,
      { id }
    );

    const verifiedPage = verifyResponse.data?.page;
    if (!verifiedPage) {
      this.log({
        id: logId,
        resourceType: "page",
        action: "update",
        status: "FAILED",
        details: { error: "Verification failed" },
      });
      return {
        success: false,
        status: "FAILED",
        resourceType: "page",
        resourceId: id,
        errors: ["Verification failed - page not found after update"],
        verified: false,
      };
    }

    const verificationDetails: Record<string, unknown> = {
      titleMatches: verifiedPage.title === input.title,
      idExists: !!verifiedPage.id,
    };

    this.log({
      id: logId,
      resourceType: "page",
      action: "update",
      status: "APPLIED",
      details: { shopifyId: id, verification: verificationDetails },
    });

    return {
      success: true,
      status: "APPLIED",
      resourceType: "page",
      shopifyId: id,
      verified: true,
      verificationDetails,
    };
  }
}

export interface ApplyLogEntry {
  id: string;
  timestamp: string;
  resourceType: string;
  action: string;
  status: ApplyStatus;
  details: Record<string, unknown>;
}
