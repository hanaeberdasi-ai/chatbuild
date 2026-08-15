# Shopify Store Builder

A **real** Shopify store builder that actually writes changes to your Shopify store. This is NOT an audit tool or recommendation engine - it creates actual products, collections, pages, and more in your Shopify store.

## 🎯 Main Objective

> "I provide my Shopify connection, my product CSV, my target market, and my business information. The tool builds the store. When it says Applied ✓, I open Shopify and the changes are actually there."

## ✨ Features

### Real Shopify Writes with Verification
Every change goes through a strict process:
1. Generate change
2. Send Shopify API mutation
3. Receive Shopify response
4. Check GraphQL/API errors
5. Re-fetch object from Shopify
6. Verify the requested value exists
7. **ONLY THEN** show: Applied ✓

If verification fails: `❌ Apply failed` - never falsely reports success.

### What Gets Created/Updated

- **Products** - Import from CSV with deduplication
- **Variants** - Full variant support with pricing
- **Collections** - AI-suggested smart collections based on catalog
- **Pages** - About, Contact, FAQ, Shipping, Returns
- **SEO** - Optimized titles and descriptions
- **Google Merchant Center Feed** - Ready for GMC submission

### Connection Testing

Before allowing any build, the app tests your credentials:

```
Shopify Connection
🟢 Connected

Shop: Example Store
Domain: example.myshopify.com
Products: 1,284

Write Access: 🟢 Available

Permissions:
🟢 Products
🟢 Collections
🟢 Pages
🟢 Themes
🟢 Navigation
```

If write access is missing, you'll see a clear warning - no false promises.

## 🚀 Getting Started

### Prerequisites

1. **Shopify Store** - Development or live store
2. **Admin API Access Token** - With write permissions
3. **Product CSV** - Shopify-compatible format

### Required Shopify Permissions

Your Admin API token needs these scopes:
- `write_products`
- `read_products`
- `write_content`
- `read_content`
- `write_themes` (optional, for theme access)

### Environment Variables

```env
# Required
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db

# Optional - enables AI product optimization
OPENAI_API_KEY=sk-...
```

### Setup

```bash
# Install dependencies
npm install

# Push database schema
npx drizzle-kit push

# Run development server
npm run dev
```

## 📋 CSV Format

The app supports Shopify-compatible CSV exports. Required columns:

| Column | Required | Description |
|--------|----------|-------------|
| Title | Yes | Product title |
| Handle | No | URL-friendly name (auto-generated if missing) |
| Body (HTML) | No | Product description |
| Vendor | No | Brand/manufacturer |
| Product Type | No | Category |
| Tags | No | Comma-separated tags |
| Variant SKU | No | Stock keeping unit |
| Variant Price | Yes | Price |
| Image Src | No | Image URL |

The app also supports variations like:
- `body_html`, `description`, `body` → maps to Body (HTML)
- `sku`, `variant_sku` → maps to Variant SKU
- `price`, `variant_price` → maps to Variant Price

## 🏗️ Build Process

### Step 1: Connect
Enter your Shopify store domain and Admin API access token. The app verifies:
- Connection works
- Read access available
- Write access available
- All required permissions granted

### Step 2: Upload CSV
Upload your product CSV. The app:
- Validates the format
- Shows errors and warnings
- Groups variants by product handle
- Previews imported products

### Step 3: Configure
Set up your store:
- Target market (US, UK, etc.)
- Currency
- Business information
- Shipping policy details
- Return policy details

### Step 4: Build
Click **BUILD MY STORE** and watch the magic happen:

```
Analyzing catalog...         ✓
Processing products...       ✓ 1,020 created, 264 updated
Creating collections...      ✓ 18 created
Creating pages...            ✓ 5 created
Setting up navigation...     ✓
Homepage configuration...    ⚠ Manual action required
Store policies...            ⚠ Manual action required
```

### Step 5: Verify
After completion:
1. Open Shopify Admin → Products → Verify products exist
2. Open Shopify Admin → Collections → Verify collections exist
3. Open Shopify Admin → Pages → Verify pages exist
4. Open your storefront → Verify content appears
5. Download GMC feed → Ready for Google Merchant Center

## ⚠️ Known Limitations

### Theme Modifications
Theme customization (homepage, sections) typically requires:
- Theme app extensions
- Direct theme file access
- Shopify's Theme Customizer

The app creates content but may require manual theme configuration.

### Legal Policies
Privacy Policy, Terms of Service, and Refund Policy require manual configuration in:
`Shopify Admin > Settings > Policies`

### Navigation Menus
Navigation may need manual setup in:
`Shopify Admin > Online Store > Navigation`

### Inventory Management
Inventory quantities may require:
- Location ID specification
- Inventory management API access

## 🛡️ Safety Features

- **Never deletes products** - Only creates or updates
- **Never deletes themes** - Read-only theme access
- **Duplicate detection** - Matches by SKU/handle before creating
- **Verification** - Every write is verified with a re-fetch
- **Clear error reporting** - Failed operations are clearly marked

## 📊 Google Merchant Center Feed

After building, generate a GMC-ready feed:

```
Google Merchant Center Feed Summary
====================================
Total Products: 1,284

Ready:     1,201 ✓
Warnings:  65 ⚠️
Errors:    18 ❌

GMC Readiness: 94%
```

The feed includes:
- id, title, description
- link, image_link
- availability, price
- brand, gtin, mpn
- condition, product_type
- google_product_category

**Note:** Google makes final approval decisions. This tool cannot guarantee GMC approval.

## 🔧 API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/shopify/test-connection` | POST | Test Shopify credentials |
| `/api/csv/parse` | POST | Parse product CSV |
| `/api/build` | POST | Run full store build |
| `/api/gmc/generate` | POST | Generate GMC feed |
| `/api/health` | GET | Health check |

## 🏛️ Architecture

```
src/
├── app/                    # Next.js App Router
│   ├── api/               # API Routes
│   └── page.tsx           # Main UI
├── components/            # React Components
│   ├── ui/               # Reusable UI components
│   └── StoreBuilder/     # Main builder components
├── lib/
│   ├── shopify/          # Shopify client & queries
│   ├── apply/            # Apply engine with verification
│   ├── csv/              # CSV parsing
│   ├── ai/               # AI optimization (optional)
│   ├── gmc/              # GMC feed generation
│   └── builder/          # Store builder orchestration
└── db/                    # Database schema & connection
```

## 🧪 Testing Your Integration

1. Create a Shopify development store
2. Generate Admin API access token with write permissions
3. Upload a small test CSV (5-10 products)
4. Run the build
5. Verify in Shopify Admin:
   - Products appear
   - Collections exist
   - Pages are created
6. If anything says "Applied ✓" but isn't visible, that's a bug

## 📝 License

MIT

## 🙏 Important Notice

This tool writes **real changes** to your Shopify store. Always:
- Test on a development store first
- Have a backup plan
- Review changes in Shopify Admin after building
- Verify storefront appearance

**Never use on production without thorough testing.**
