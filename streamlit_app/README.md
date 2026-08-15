# Shopify Store Builder - Streamlit App

A **REAL** Shopify store builder that actually writes changes to your store. This is NOT an audit tool - it creates actual products, collections, pages, and more in your Shopify store.

## 🎯 Main Objective

> "I provide my Shopify connection, my product CSV, my target market, and my business information. The tool builds the store. When it says Applied ✓, I open Shopify and the changes are actually there."

## 🚀 Quick Start

### Run Locally

```bash
# Install dependencies
pip install -r requirements.txt

# Run the app
streamlit run app.py
```

### Deploy to Streamlit Cloud

1. Push this folder to your GitHub repository
2. Go to [share.streamlit.io](https://share.streamlit.io)
3. Connect your GitHub repo
4. Set the main file path to `app.py`
5. Deploy!

## ✨ Features

### Real Shopify Writes with Verification

Every change goes through:
1. Generate change
2. Send Shopify API mutation
3. Receive Shopify response
4. Check GraphQL/API errors
5. Re-fetch object from Shopify
6. Verify the requested value exists
7. **ONLY THEN** show: Applied ✓

If verification fails: `❌ Apply failed` - never falsely reports success.

### What Gets Created/Updated

- ✅ **Products** - Import from CSV with deduplication
- ✅ **Variants** - Full variant support with pricing
- ✅ **Collections** - Smart collections based on product types
- ✅ **Pages** - About, Contact, FAQ, Shipping, Returns
- ✅ **SEO** - Optimized titles and descriptions
- ✅ **Google Merchant Center Feed** - Ready for GMC submission

## 📋 Requirements

### Shopify Setup

1. **Shopify Store** - Development or live store
2. **Admin API Access Token** with these scopes:
   - `write_products`
   - `read_products`
   - `write_content`
   - `read_content`

### CSV Format

The app supports Shopify-compatible CSV exports. Key columns:

| Column | Required | Description |
|--------|----------|-------------|
| Title | Yes | Product title |
| Handle | No | URL-friendly name |
| Body (HTML) | No | Product description |
| Vendor | No | Brand |
| Product Type | No | Category |
| Tags | No | Comma-separated |
| Variant SKU | No | Stock keeping unit |
| Variant Price | Yes | Price |
| Image Src | No | Image URL |

## 🏗️ How It Works

### Step 1: Connect
Enter your Shopify store domain and Admin API access token. The app verifies:
- Connection works
- Read access available
- **Write access available** ← Required!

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
Click **BUILD MY STORE** and watch:

```
✅ Analyzing catalog...
✅ Processing products...     1,020 created, 264 updated
✅ Creating collections...    18 created
✅ Creating pages...          5 created
✅ Setting up navigation...
✅ Homepage configuration...
✅ Store policies...
```

### Step 5: Verify
After completion:
1. Open Shopify Admin → Verify products exist
2. Open Collections → Verify collections exist
3. Open Pages → Verify pages exist
4. Open storefront → Verify content appears
5. Download GMC feed → Ready for Google Shopping

## 📁 Project Structure

```
streamlit_app/
├── app.py                  # Main Streamlit application
├── requirements.txt        # Python dependencies
├── README.md              # This file
├── shopify/
│   ├── __init__.py
│   ├── client.py          # Shopify GraphQL client
│   └── connection.py      # Connection testing
├── builder/
│   ├── __init__.py
│   ├── apply_engine.py    # Verified apply system
│   └── store_builder.py   # Main build orchestrator
└── utils/
    ├── __init__.py
    ├── csv_parser.py      # CSV parsing
    └── gmc_feed.py        # GMC feed generator
```

## ⚠️ Known Limitations

### Theme Modifications
Theme customization (homepage, sections) requires manual configuration:
- Shopify Admin > Online Store > Themes > Customize

### Legal Policies
Privacy Policy, Terms of Service require manual setup:
- Shopify Admin > Settings > Policies

### Navigation Menus
Navigation may need manual configuration:
- Shopify Admin > Online Store > Navigation

## 🛡️ Safety Features

- **Never deletes products** - Only creates or updates
- **Duplicate detection** - Matches by handle before creating
- **Verification** - Every write is verified with a re-fetch
- **Clear error reporting** - Failed operations are clearly marked
- **No fake successes** - If it didn't work, you'll know

## 🔧 Environment Variables (Optional)

For Streamlit Cloud deployment, you can set secrets:

```toml
# .streamlit/secrets.toml
OPENAI_API_KEY = "sk-..."  # For AI optimization (optional)
```

## 📝 License

MIT

## ⚡ Important

This tool writes **REAL changes** to your Shopify store. Always:
- Test on a development store first
- Have a backup plan
- Review changes in Shopify Admin after building
- Verify storefront appearance

**Never use on production without thorough testing.**
