import { NextRequest, NextResponse } from "next/server";
import { ShopifyClient } from "@/lib/shopify/client";
import { ShopifyApiResponse } from "@/lib/shopify/types";
import { PRODUCTS_QUERY } from "@/lib/shopify/queries";
import { generateGMCFeed, formatGMCSummary } from "@/lib/gmc/feed";

interface VariantNode {
  id: string;
  sku?: string;
  price: string;
  compareAtPrice?: string;
  inventoryQuantity?: number;
  barcode?: string;
}

interface ImageNode {
  url: string;
  altText?: string;
}

interface ProductNode {
  id: string;
  title: string;
  handle: string;
  descriptionHtml?: string;
  vendor?: string;
  productType?: string;
  variants: {
    edges: { node: VariantNode }[];
  };
  images?: {
    edges: { node: ImageNode }[];
  };
}

interface ProductsResponse {
  products: {
    pageInfo: {
      hasNextPage: boolean;
      endCursor: string;
    };
    edges: { node: ProductNode }[];
  };
}

async function fetchAllProducts(client: ShopifyClient): Promise<ProductNode[]> {
  const allProducts: ProductNode[] = [];
  let cursor: string | undefined = undefined;
  let keepFetching = true;

  while (keepFetching) {
    const response: ShopifyApiResponse<ProductsResponse> = await client.graphql<ProductsResponse>(
      PRODUCTS_QUERY,
      { first: 50, after: cursor || null }
    );

    if (ShopifyClient.hasErrors(response) || !response.data?.products) {
      break;
    }

    const products = response.data.products;
    for (const edge of products.edges) {
      allProducts.push(edge.node);
    }

    if (products.pageInfo.hasNextPage && products.pageInfo.endCursor) {
      cursor = products.pageInfo.endCursor;
    } else {
      keepFetching = false;
    }

    // Safety limit
    if (allProducts.length >= 5000) {
      keepFetching = false;
    }
  }

  return allProducts;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { shopDomain, accessToken, apiVersion, currency } = body;

    if (!shopDomain || !accessToken) {
      return NextResponse.json(
        { error: "Shop domain and access token are required" },
        { status: 400 }
      );
    }

    const client = new ShopifyClient({
      shopDomain,
      accessToken,
      apiVersion: apiVersion || "2024-01",
    });

    // Fetch all products
    const allProducts = await fetchAllProducts(client);

    // Convert to GMC format
    const gmcProducts = allProducts.map((p) => ({
      id: p.id,
      title: p.title,
      handle: p.handle,
      descriptionHtml: p.descriptionHtml,
      vendor: p.vendor,
      productType: p.productType,
      variants: p.variants.edges.map((v) => ({
        id: v.node.id,
        sku: v.node.sku,
        price: v.node.price,
        compareAtPrice: v.node.compareAtPrice,
        inventoryQuantity: v.node.inventoryQuantity,
        barcode: v.node.barcode,
      })),
      images: p.images?.edges.map((i) => ({
        url: i.node.url,
        altText: i.node.altText,
      })) || [],
    }));

    // Generate feed
    const { csv, summary } = generateGMCFeed(
      gmcProducts,
      shopDomain,
      currency || "USD"
    );

    return NextResponse.json({
      csv,
      summary,
      summaryText: formatGMCSummary(summary),
    });
  } catch (error) {
    console.error("GMC feed generation error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Feed generation failed" },
      { status: 500 }
    );
  }
}
