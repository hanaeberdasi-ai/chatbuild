import { NextRequest, NextResponse } from "next/server";
import { parseCSV } from "@/lib/csv/parser";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { error: "No file provided" },
        { status: 400 }
      );
    }

    // Check file type
    if (!file.name.endsWith(".csv")) {
      return NextResponse.json(
        { error: "File must be a CSV" },
        { status: 400 }
      );
    }

    // Read file content
    const csvContent = await file.text();

    if (!csvContent.trim()) {
      return NextResponse.json(
        { error: "CSV file is empty" },
        { status: 400 }
      );
    }

    // Parse CSV
    const result = parseCSV(csvContent);

    return NextResponse.json({
      valid: result.valid,
      totalRows: result.totalRows,
      validRows: result.validRows,
      productCount: result.products.length,
      variantCount: result.products.reduce((sum, p) => sum + p.variants.length, 0),
      errors: result.errors,
      warnings: result.warnings,
      products: result.products,
    });
  } catch (error) {
    console.error("CSV parse error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to parse CSV" },
      { status: 500 }
    );
  }
}
