import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { buildJobs, applyLog as applyLogTable } from "@/db/schema";
import { eq, desc } from "drizzle-orm";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const jobId = searchParams.get("jobId");

  try {
    if (jobId) {
      // Get specific build job
      const job = await db
        .select()
        .from(buildJobs)
        .where(eq(buildJobs.id, jobId))
        .limit(1);

      if (job.length === 0) {
        return NextResponse.json({ error: "Job not found" }, { status: 404 });
      }

      // Get apply logs for this job
      const logs = await db
        .select()
        .from(applyLogTable)
        .where(eq(applyLogTable.buildJobId, jobId))
        .orderBy(desc(applyLogTable.createdAt));

      return NextResponse.json({
        job: job[0],
        logs,
      });
    } else {
      // Get recent build jobs
      const jobs = await db
        .select()
        .from(buildJobs)
        .orderBy(desc(buildJobs.createdAt))
        .limit(10);

      return NextResponse.json({ jobs });
    }
  } catch (error) {
    console.error("Report error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to get report" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { jobId, summary, steps, errors } = body;

    // Generate report content
    const reportDate = new Date().toISOString();
    
    const report = {
      generatedAt: reportDate,
      jobId,
      summary: {
        productsCreated: summary?.productsCreated || 0,
        productsUpdated: summary?.productsUpdated || 0,
        productsFailed: summary?.productsFailed || 0,
        collectionsCreated: summary?.collectionsCreated || 0,
        collectionsFailed: summary?.collectionsFailed || 0,
        pagesCreated: summary?.pagesCreated || 0,
        pagesFailed: summary?.pagesFailed || 0,
        seoOptimized: summary?.seoOptimized || 0,
      },
      steps: steps || [],
      errors: errors || [],
      manualActionsRequired: summary?.manualActionsRequired || [],
    };

    // Convert to CSV format
    const csvLines = [
      "Shopify Store Builder - Build Report",
      `Generated: ${reportDate}`,
      "",
      "SUMMARY",
      `Products Created,${report.summary.productsCreated}`,
      `Products Updated,${report.summary.productsUpdated}`,
      `Products Failed,${report.summary.productsFailed}`,
      `Collections Created,${report.summary.collectionsCreated}`,
      `Collections Failed,${report.summary.collectionsFailed}`,
      `Pages Created,${report.summary.pagesCreated}`,
      `Pages Failed,${report.summary.pagesFailed}`,
      "",
      "BUILD STEPS",
      "Step,Status,Message",
    ];

    for (const step of report.steps) {
      csvLines.push(`"${step.name}","${step.status}","${step.message || ""}"`);
    }

    if (report.errors.length > 0) {
      csvLines.push("");
      csvLines.push("ERRORS");
      for (const error of report.errors) {
        csvLines.push(`"${error}"`);
      }
    }

    if (report.manualActionsRequired.length > 0) {
      csvLines.push("");
      csvLines.push("MANUAL ACTIONS REQUIRED");
      for (const action of report.manualActionsRequired) {
        csvLines.push(`"${action}"`);
      }
    }

    return NextResponse.json({
      csv: csvLines.join("\n"),
      json: report,
    });
  } catch (error) {
    console.error("Report generation error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to generate report" },
      { status: 500 }
    );
  }
}
