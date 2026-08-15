import { ParsedProduct } from "../shopify/types";

// AI optimization functions using OpenAI API

interface OptimizedProduct extends ParsedProduct {
  optimizedTitle?: string;
  optimizedDescription?: string;
  optimizedSeoTitle?: string;
  optimizedSeoDescription?: string;
  suggestedCategory?: string;
  suggestedTags?: string[];
  imageAltTexts?: string[];
}

interface CatalogAnalysis {
  categories: string[];
  suggestedCollections: SuggestedCollection[];
  targetAudience: string;
  brandVoice: string;
}

interface SuggestedCollection {
  title: string;
  handle: string;
  description: string;
  matchingProductHandles: string[];
  ruleColumn?: string;
  ruleCondition?: string;
}

interface BusinessContext {
  businessName: string;
  businessDescription?: string;
  targetMarket: string;
  currency: string;
  shippingInfo?: {
    countries?: string;
    processingTime?: string;
    estimatedDelivery?: string;
  };
  returnInfo?: {
    returnPeriodDays?: number;
    refundPeriodDays?: number;
  };
}

export async function optimizeProduct(
  product: ParsedProduct,
  context: BusinessContext,
  apiKey: string
): Promise<OptimizedProduct> {
  const prompt = `You are optimizing a product listing for an e-commerce store.

Business: ${context.businessName}
Target Market: ${context.targetMarket}
Currency: ${context.currency}

Current Product Data:
- Title: ${product.title}
- Description: ${product.descriptionHtml || "None provided"}
- Vendor: ${product.vendor || "Not specified"}
- Product Type: ${product.productType || "Not specified"}
- Tags: ${product.tags.join(", ") || "None"}
- Price: ${product.variants[0]?.price || "N/A"}
- SKU: ${product.variants[0]?.sku || "N/A"}

Create optimized content:
1. A clean, professional product title (max 150 chars)
2. A compelling product description (HTML, 150-300 words)
3. SEO title (max 60 chars)
4. SEO description (max 160 chars)
5. Suggested product category
6. Suggested tags (5-10 relevant tags)
7. Image alt text suggestion

IMPORTANT RULES:
- Use ONLY information from the provided data
- DO NOT invent specifications, certifications, or claims
- DO NOT add fake reviews, awards, or endorsements
- DO NOT create misleading product capabilities
- Keep descriptions factual and professional

Respond in JSON format:
{
  "title": "...",
  "description": "...",
  "seoTitle": "...",
  "seoDescription": "...",
  "category": "...",
  "tags": ["..."],
  "imageAltText": "..."
}`;

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "You are an e-commerce product content specialist. Create professional, accurate product content without inventing claims or specifications.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.7,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      console.error("OpenAI API error:", response.status);
      return { ...product };
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      return { ...product };
    }

    const parsed = JSON.parse(content);

    return {
      ...product,
      optimizedTitle: parsed.title || product.title,
      optimizedDescription: parsed.description || product.descriptionHtml,
      optimizedSeoTitle: parsed.seoTitle,
      optimizedSeoDescription: parsed.seoDescription,
      suggestedCategory: parsed.category,
      suggestedTags: parsed.tags || [],
      imageAltTexts: parsed.imageAltText ? [parsed.imageAltText] : [],
    };
  } catch (error) {
    console.error("Product optimization error:", error);
    return { ...product };
  }
}

export async function analyzeCatalog(
  products: ParsedProduct[],
  context: BusinessContext,
  apiKey: string
): Promise<CatalogAnalysis> {
  // Summarize catalog for analysis
  const productSummary = products.slice(0, 100).map((p) => ({
    title: p.title,
    type: p.productType,
    vendor: p.vendor,
    tags: p.tags.slice(0, 5),
    price: p.variants[0]?.price,
  }));

  const prompt = `Analyze this e-commerce product catalog and suggest a store structure.

Business: ${context.businessName}
Target Market: ${context.targetMarket}
Total Products: ${products.length}

Sample Products (first 100):
${JSON.stringify(productSummary, null, 2)}

Based on this catalog, suggest:
1. Main product categories identified
2. Collections to create (with which products belong in each)
3. Target audience description
4. Brand voice recommendation

IMPORTANT:
- Base collections ONLY on the actual products provided
- Use realistic, practical collection names
- Group products logically by type, category, or use case

Respond in JSON format:
{
  "categories": ["category1", "category2", ...],
  "collections": [
    {
      "title": "Collection Name",
      "handle": "collection-handle",
      "description": "Brief description",
      "ruleColumn": "PRODUCT_TYPE or TAG",
      "ruleCondition": "matching value"
    }
  ],
  "targetAudience": "Description of target customer",
  "brandVoice": "Recommended brand voice/tone"
}`;

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "You are an e-commerce strategist. Analyze product catalogs and suggest optimal store structures.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.7,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      console.error("OpenAI API error:", response.status);
      return getDefaultAnalysis(products);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      return getDefaultAnalysis(products);
    }

    const parsed = JSON.parse(content);

    // Map products to collections
    const collections: SuggestedCollection[] = (parsed.collections || []).map(
      (c: { title: string; handle: string; description: string; ruleColumn?: string; ruleCondition?: string }) => {
        const matchingProducts = products
          .filter((p) => {
            if (c.ruleColumn === "PRODUCT_TYPE") {
              return p.productType?.toLowerCase().includes(c.ruleCondition?.toLowerCase() || "");
            }
            if (c.ruleColumn === "TAG") {
              return p.tags.some((t) =>
                t.toLowerCase().includes(c.ruleCondition?.toLowerCase() || "")
              );
            }
            // Default: match by title
            return p.title.toLowerCase().includes(c.title.toLowerCase());
          })
          .map((p) => p.handle);

        return {
          title: c.title,
          handle: c.handle,
          description: c.description,
          matchingProductHandles: matchingProducts,
          ruleColumn: c.ruleColumn,
          ruleCondition: c.ruleCondition,
        };
      }
    );

    return {
      categories: parsed.categories || [],
      suggestedCollections: collections,
      targetAudience: parsed.targetAudience || "General consumers",
      brandVoice: parsed.brandVoice || "Professional and helpful",
    };
  } catch (error) {
    console.error("Catalog analysis error:", error);
    return getDefaultAnalysis(products);
  }
}

function getDefaultAnalysis(products: ParsedProduct[]): CatalogAnalysis {
  // Extract unique product types
  const productTypes = [...new Set(products.map((p) => p.productType).filter(Boolean))];

  // Create default collections from product types
  const collections: SuggestedCollection[] = productTypes.slice(0, 10).map((type) => ({
    title: type || "All Products",
    handle: (type || "all-products").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    description: `Browse our ${type?.toLowerCase() || "products"} collection`,
    matchingProductHandles: products.filter((p) => p.productType === type).map((p) => p.handle),
    ruleColumn: "PRODUCT_TYPE",
    ruleCondition: type,
  }));

  return {
    categories: productTypes as string[],
    suggestedCollections: collections,
    targetAudience: "General consumers",
    brandVoice: "Professional and helpful",
  };
}

export async function generatePageContent(
  pageType: "about" | "contact" | "faq" | "shipping" | "returns",
  context: BusinessContext,
  apiKey: string
): Promise<{ title: string; body: string }> {
  const prompts: Record<string, string> = {
    about: `Create an About Us page for:
Business: ${context.businessName}
Description: ${context.businessDescription || "E-commerce store"}
Target Market: ${context.targetMarket}

RULES:
- Use ONLY the provided business information
- DO NOT invent company history, founding dates, team members
- DO NOT claim certifications or awards not mentioned
- Keep it professional and factual`,

    contact: `Create a Contact Us page for:
Business: ${context.businessName}
Target Market: ${context.targetMarket}

Include: Contact form placeholder, response time expectations
DO NOT invent phone numbers, email addresses, or physical addresses`,

    faq: `Create an FAQ page for:
Business: ${context.businessName}
Target Market: ${context.targetMarket}
Shipping: ${context.shippingInfo?.processingTime || "Standard"} processing, ${context.shippingInfo?.estimatedDelivery || "varies"}
Returns: ${context.returnInfo?.returnPeriodDays || 30} day return policy

Base FAQs ONLY on the provided information`,

    shipping: `Create a Shipping Policy page for:
Business: ${context.businessName}
Target Market: ${context.targetMarket}
Shipping Countries: ${context.shippingInfo?.countries || context.targetMarket}
Processing Time: ${context.shippingInfo?.processingTime || "3-5 business days"}
Delivery Time: ${context.shippingInfo?.estimatedDelivery || "varies by location"}

Use ONLY the provided shipping details`,

    returns: `Create a Returns & Refunds Policy page for:
Business: ${context.businessName}
Return Period: ${context.returnInfo?.returnPeriodDays || 30} days
Refund Period: ${context.returnInfo?.refundPeriodDays || 14} days after return received

Base policy ONLY on provided information`,
  };

  const prompt = prompts[pageType] + `

Respond in JSON format:
{
  "title": "Page Title",
  "body": "<html content>"
}`;

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "You create professional e-commerce page content. Use only provided information, never invent details.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.7,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      return getDefaultPageContent(pageType, context);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      return getDefaultPageContent(pageType, context);
    }

    return JSON.parse(content);
  } catch (error) {
    console.error("Page content generation error:", error);
    return getDefaultPageContent(pageType, context);
  }
}

function getDefaultPageContent(
  pageType: string,
  context: BusinessContext
): { title: string; body: string } {
  const defaults: Record<string, { title: string; body: string }> = {
    about: {
      title: "About Us",
      body: `<h1>About ${context.businessName}</h1>
<p>Welcome to ${context.businessName}. We are committed to providing quality products to our customers in ${context.targetMarket}.</p>
<p>${context.businessDescription || "Thank you for choosing us for your shopping needs."}</p>`,
    },
    contact: {
      title: "Contact Us",
      body: `<h1>Contact Us</h1>
<p>We'd love to hear from you! If you have any questions about your order or our products, please don't hesitate to reach out.</p>
<p>We aim to respond to all inquiries within 24-48 business hours.</p>`,
    },
    faq: {
      title: "Frequently Asked Questions",
      body: `<h1>FAQ</h1>
<h2>Shipping</h2>
<p><strong>How long does shipping take?</strong></p>
<p>Processing typically takes ${context.shippingInfo?.processingTime || "3-5 business days"}. Delivery times vary by location.</p>
<h2>Returns</h2>
<p><strong>What is your return policy?</strong></p>
<p>We accept returns within ${context.returnInfo?.returnPeriodDays || 30} days of purchase.</p>`,
    },
    shipping: {
      title: "Shipping Policy",
      body: `<h1>Shipping Policy</h1>
<p><strong>Processing Time:</strong> ${context.shippingInfo?.processingTime || "3-5 business days"}</p>
<p><strong>Delivery Time:</strong> ${context.shippingInfo?.estimatedDelivery || "Varies by location"}</p>
<p><strong>Shipping Destinations:</strong> ${context.shippingInfo?.countries || context.targetMarket}</p>`,
    },
    returns: {
      title: "Returns & Refunds",
      body: `<h1>Returns & Refunds Policy</h1>
<p><strong>Return Period:</strong> ${context.returnInfo?.returnPeriodDays || 30} days from delivery</p>
<p><strong>Refund Processing:</strong> ${context.returnInfo?.refundPeriodDays || 14} days after we receive your return</p>
<p>Items must be unused and in original packaging.</p>`,
    },
  };

  return defaults[pageType] || { title: "Page", body: "<p>Content coming soon.</p>" };
}

export type { OptimizedProduct, CatalogAnalysis, SuggestedCollection, BusinessContext };
