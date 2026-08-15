import { NextRequest, NextResponse } from "next/server";
import { StoreBuilder, BuildConfig } from "@/lib/builder/store-builder";
import { ParsedProduct } from "@/lib/shopify/types";
import { db } from "@/db";
import { buildJobs, stores } from "@/db/schema";
import { eq } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";

export const maxDuration = 300; // 5 minutes max for build operations

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      shopDomain,
      accessToken,
      apiVersion,
      targetMarket,
      currency,
      businessInfo,
      shippingInfo,
      returnInfo,
      products,
    } = body;

    // Validate required fields
    if (!shopDomain || !accessToken) {
      return NextResponse.json(
        { error: "Shop domain and access token are required" },
        { status: 400 }
      );
    }

    if (!products || !Array.isArray(products) || products.length === 0) {
      return NextResponse.json(
        { error: "Products array is required" },
        { status: 400 }
      );
    }

    // Get OpenAI API key from environment
    const openAiKey = process.env.OPENAI_API_KEY;

    // Build configuration
    const config: BuildConfig = {
      shopDomain,
      accessToken,
      apiVersion: apiVersion || "2024-01",
      targetMarket: targetMarket || "United States",
      currency: currency || "USD",
      businessInfo: businessInfo || { name: shopDomain.split(".")[0] },
      shippingInfo: shippingInfo || {},
      returnInfo: returnInfo || {},
      openAiKey,
    };

    // Create or update store record
    const existingStore = await db
      .select()
      .from(stores)
      .where(eq(stores.shopDomain, shopDomain))
      .limit(1);

    let storeId: string;

    if (existingStore.length > 0) {
      storeId = existingStore[0].id;
      await db
        .update(stores)
        .set({
          accessToken,
          apiVersion: config.apiVersion,
          currency,
          targetMarket,
          updatedAt: new Date(),
        })
        .where(eq(stores.id, storeId));
    } else {
      storeId = uuidv4();
      await db.insert(stores).values({
        id: storeId,
        shopDomain,
        accessToken,
        apiVersion: config.apiVersion,
        currency,
        targetMarket,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    // Create build job record
    const jobId = uuidv4();
    await db.insert(buildJobs).values({
      id: jobId,
      storeId,
      status: "running",
      currentStep: "initializing",
      totalSteps: 7,
      completedSteps: 0,
      productsTotal: products.length,
      startedAt: new Date(),
      createdAt: new Date(),
    });

    // Initialize builder
    const builder = new StoreBuilder(config);

    // Cast products to ParsedProduct type
    const parsedProducts: ParsedProduct[] = products;

    // Run the build
    const result = await builder.build(parsedProducts);

    // Update build job with results
    await db
      .update(buildJobs)
      .set({
        status: result.success ? "completed" : "failed",
        currentStep: result.success ? "completed" : "failed",
        completedSteps: result.steps.filter((s) => s.status === "completed").length,
        productsCreated: result.summary.productsCreated,
        productsUpdated: result.summary.productsUpdated,
        productsFailed: result.summary.productsFailed,
        collectionsCreated: result.summary.collectionsCreated,
        collectionsFailed: result.summary.collectionsFailed,
        pagesCreated: result.summary.pagesCreated,
        pagesFailed: result.summary.pagesFailed,
        errorLog: result.errors.length > 0 ? result.errors : null,
        completedAt: new Date(),
      })
      .where(eq(buildJobs.id, jobId));

    // Return result
    return NextResponse.json({
      jobId,
      success: result.success,
      steps: result.steps,
      summary: result.summary,
      applyLog: builder.getApplyLog(),
      errors: result.errors,
    });
  } catch (error) {
    console.error("Build error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Build failed" },
      { status: 500 }
    );
  }
}
