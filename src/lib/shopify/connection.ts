import { ShopifyClient } from "./client";
import { ConnectionTestResult, ShopInfo } from "./types";
import {
  SHOP_QUERY,
  PRODUCTS_COUNT_QUERY,
  PRODUCTS_QUERY,
  COLLECTIONS_QUERY,
  PAGES_QUERY,
  THEMES_QUERY,
  MENUS_QUERY,
} from "./queries";

interface ShopQueryResponse {
  shop: ShopInfo;
}

interface ProductsCountResponse {
  productsCount: { count: number };
}

interface ProductsQueryResponse {
  products: {
    edges: { node: { id: string } }[];
  };
}

interface CollectionsQueryResponse {
  collections: {
    edges: { node: { id: string } }[];
  };
}

interface PagesQueryResponse {
  pages: {
    edges: { node: { id: string } }[];
  };
}

interface ThemesQueryResponse {
  themes: {
    nodes: { id: string; name: string; role: string }[];
  };
}

interface MenusQueryResponse {
  menus: {
    edges: { node: { id: string } }[];
  };
}

export async function testShopifyConnection(
  client: ShopifyClient
): Promise<ConnectionTestResult> {
  const result: ConnectionTestResult = {
    connected: false,
    readAccess: false,
    writeAccess: false,
    permissions: {
      products: false,
      collections: false,
      pages: false,
      themes: false,
      navigation: false,
    },
    errors: [],
  };

  // Test basic connection and shop info
  const shopResponse = await client.graphql<ShopQueryResponse>(SHOP_QUERY);

  if (ShopifyClient.hasErrors(shopResponse)) {
    result.errors = ShopifyClient.getErrorMessages(shopResponse);
    return result;
  }

  if (!shopResponse.data?.shop) {
    result.errors = ["Could not retrieve shop information"];
    return result;
  }

  result.connected = true;
  result.shopInfo = shopResponse.data.shop;
  result.readAccess = true;

  // Test products read access
  const productsCountResponse = await client.graphql<ProductsCountResponse>(PRODUCTS_COUNT_QUERY);
  if (!ShopifyClient.hasErrors(productsCountResponse) && productsCountResponse.data?.productsCount) {
    result.permissions.products = true;
    result.productCount = productsCountResponse.data.productsCount.count;
  }

  // Test products read with full query
  const productsResponse = await client.graphql<ProductsQueryResponse>(PRODUCTS_QUERY, { first: 1 });
  if (!ShopifyClient.hasErrors(productsResponse)) {
    result.permissions.products = true;
  }

  // Test collections read access
  const collectionsResponse = await client.graphql<CollectionsQueryResponse>(COLLECTIONS_QUERY, { first: 1 });
  if (!ShopifyClient.hasErrors(collectionsResponse)) {
    result.permissions.collections = true;
  }

  // Test pages read access
  const pagesResponse = await client.graphql<PagesQueryResponse>(PAGES_QUERY, { first: 1 });
  if (!ShopifyClient.hasErrors(pagesResponse)) {
    result.permissions.pages = true;
  }

  // Test themes read access
  const themesResponse = await client.graphql<ThemesQueryResponse>(THEMES_QUERY);
  if (!ShopifyClient.hasErrors(themesResponse)) {
    result.permissions.themes = true;
  }

  // Test navigation/menus read access
  const menusResponse = await client.graphql<MenusQueryResponse>(MENUS_QUERY, { first: 1 });
  if (!ShopifyClient.hasErrors(menusResponse)) {
    result.permissions.navigation = true;
  }

  // Write access test - we'll check for user errors in a mutation that would fail gracefully
  // We use a product update with an invalid ID to see if we get a permission error vs userError
  const writeTestQuery = `
    mutation WriteTest {
      productUpdate(input: { id: "gid://shopify/Product/0" }) {
        product { id }
        userErrors { field message code }
      }
    }
  `;

  const writeTestResponse = await client.graphql<{
    productUpdate: { userErrors: { code: string; message: string }[] };
  }>(writeTestQuery);

  // If we get a GraphQL error about access denied, write is not available
  // If we get a userError about "Product not found", we have write access
  if (ShopifyClient.hasErrors(writeTestResponse)) {
    const errors = ShopifyClient.getErrorMessages(writeTestResponse);
    const accessDenied = errors.some(
      (e) => e.toLowerCase().includes("access denied") || e.toLowerCase().includes("permission")
    );
    result.writeAccess = !accessDenied;
  } else if (writeTestResponse.data?.productUpdate?.userErrors) {
    // UserErrors mean the mutation was accepted but the input was invalid - write access works
    result.writeAccess = true;
  }

  return result;
}

export function formatConnectionTestResult(result: ConnectionTestResult): string {
  if (!result.connected) {
    return `❌ Connection Failed\n\nErrors:\n${result.errors?.join("\n") || "Unknown error"}`;
  }

  const lines = [
    `🟢 Connected`,
    ``,
    `Shop: ${result.shopInfo?.name || "Unknown"}`,
    `Domain: ${result.shopInfo?.myshopifyDomain || "Unknown"}`,
    `Currency: ${result.shopInfo?.currencyCode || "Unknown"}`,
    ``,
    `Products: ${result.productCount?.toLocaleString() || "Unknown"}`,
    ``,
    `Write Access: ${result.writeAccess ? "🟢 Available" : "🔴 Not Available"}`,
    ``,
    `Permissions:`,
    `  Products: ${result.permissions.products ? "🟢" : "🔴"}`,
    `  Collections: ${result.permissions.collections ? "🟢" : "🔴"}`,
    `  Pages: ${result.permissions.pages ? "🟢" : "🔴"}`,
    `  Themes: ${result.permissions.themes ? "🟢" : "🔴"}`,
    `  Navigation: ${result.permissions.navigation ? "🟢" : "🔴"}`,
  ];

  if (!result.writeAccess) {
    lines.push(
      ``,
      `⚠️ WRITE ACCESS NOT AVAILABLE`,
      `The application can read your store but cannot modify it.`,
      ``,
      `Required Shopify permissions:`,
      `- write_products`,
      `- write_product_listings`,
      `- write_content`,
      `- write_themes`,
      `- write_publications`,
      ``,
      `Please reconnect with a token that has write permissions.`
    );
  }

  return lines.join("\n");
}
