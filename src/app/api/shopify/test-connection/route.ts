import { NextRequest, NextResponse } from "next/server";
import { ShopifyClient } from "@/lib/shopify/client";
import { testShopifyConnection } from "@/lib/shopify/connection";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { shopDomain, accessToken, apiVersion } = body;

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

    const result = await testShopifyConnection(client);

    return NextResponse.json(result);
  } catch (error) {
    console.error("Connection test error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Connection test failed" },
      { status: 500 }
    );
  }
}
