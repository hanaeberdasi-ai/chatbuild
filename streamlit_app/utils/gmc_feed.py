"""
Google Merchant Center Feed Generator
"""
import pandas as pd
from typing import List, Dict, Any, Tuple
from dataclasses import dataclass, field
import re


@dataclass
class GMCValidationResult:
    """Result of GMC product validation"""
    valid: bool
    product_id: str
    errors: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)


@dataclass
class GMCFeedSummary:
    """Summary of GMC feed generation"""
    total_products: int
    ready: int
    warnings: int
    errors: int
    validation_results: List[GMCValidationResult] = field(default_factory=list)


def is_valid_url(url: str) -> bool:
    """Check if URL is valid"""
    if not url:
        return False
    return url.startswith("http://") or url.startswith("https://")


def is_valid_gtin(gtin: str) -> bool:
    """Check if GTIN is valid (8, 12, 13, or 14 digits)"""
    if not gtin:
        return False
    cleaned = re.sub(r'\D', '', gtin)
    return len(cleaned) in [8, 12, 13, 14]


def strip_html(html: str) -> str:
    """Remove HTML tags from string"""
    if not html:
        return ""
    clean = re.sub(r'<[^>]+>', ' ', html)
    clean = re.sub(r'\s+', ' ', clean)
    return clean.strip()


def validate_gmc_product(product: Dict[str, Any]) -> GMCValidationResult:
    """
    Validate a product for GMC requirements.
    
    Args:
        product: Dict with GMC product fields
        
    Returns:
        GMCValidationResult with validation status
    """
    result = GMCValidationResult(
        valid=True,
        product_id=product.get("id", "unknown")
    )
    
    # Required fields
    if not product.get("id"):
        result.errors.append("Missing required field: id")
        result.valid = False
    
    title = product.get("title", "")
    if not title or len(title) < 3:
        result.errors.append("Title is missing or too short (min 3 characters)")
        result.valid = False
    elif len(title) > 150:
        result.warnings.append("Title exceeds 150 characters, may be truncated")
    
    description = product.get("description", "")
    if not description or len(description) < 10:
        result.errors.append("Description is missing or too short (min 10 characters)")
        result.valid = False
    
    if not is_valid_url(product.get("link", "")):
        result.errors.append("Link is missing or invalid")
        result.valid = False
    
    if not is_valid_url(product.get("image_link", "")):
        result.errors.append("Image link is missing or invalid")
        result.valid = False
    
    price = product.get("price", "")
    if not price or not re.match(r'^\d+(\.\d{2})?\s*[A-Z]{0,3}$', price.strip()):
        result.errors.append("Price is missing or invalid format (expected: 10.00 USD)")
        result.valid = False
    
    if not product.get("availability"):
        result.errors.append("Availability is missing")
        result.valid = False
    
    # Brand validation
    brand = product.get("brand", "")
    if not brand or brand.lower() == "unknown":
        result.warnings.append("Brand is missing - recommended for better visibility")
    
    # Identifier validation
    if product.get("identifier_exists") == "yes":
        if not product.get("gtin") and not product.get("mpn"):
            result.warnings.append("identifier_exists is 'yes' but no GTIN or MPN provided")
    
    # GTIN validation
    gtin = product.get("gtin", "")
    if gtin and not is_valid_gtin(gtin):
        result.warnings.append("GTIN format may be invalid")
    
    # Category validation
    if not product.get("google_product_category"):
        result.warnings.append("Google product category is missing - recommended")
    
    return result


def convert_to_gmc_product(
    product: Dict[str, Any],
    shop_domain: str,
    currency: str
) -> List[Dict[str, Any]]:
    """
    Convert a Shopify product to GMC product format.
    
    Args:
        product: Shopify product dict
        shop_domain: Store domain
        currency: Currency code
        
    Returns:
        List of GMC products (one per variant)
    """
    gmc_products = []
    
    variants = product.get("variants", [{}])
    images = product.get("images", [])
    primary_image = images[0].get("url", "") if images else ""
    
    description = product.get("descriptionHtml", "") or product.get("description_html", "")
    description_text = strip_html(description) if description else product.get("title", "")
    
    for variant in variants:
        barcode = variant.get("barcode", "")
        has_gtin = is_valid_gtin(barcode)
        sku = variant.get("sku", "")
        
        # Build product URL
        handle = product.get("handle", "")
        product_url = f"https://{shop_domain}/products/{handle}" if handle else ""
        
        # Determine availability
        inventory = variant.get("inventoryQuantity") or variant.get("inventory_qty")
        if inventory is None or inventory > 0:
            availability = "in_stock"
        else:
            availability = "out_of_stock"
        
        # Build price string
        price = variant.get("price", "0.00")
        price_str = f"{price} {currency}"
        
        gmc_product = {
            "id": sku or f"{product.get('id', 'unknown')}-{variant.get('id', 'default')}",
            "title": product.get("title", ""),
            "description": description_text[:5000],
            "link": product_url,
            "image_link": primary_image,
            "availability": availability,
            "price": price_str,
            "brand": product.get("vendor", "") or "Unbranded",
            "gtin": barcode if has_gtin else "",
            "mpn": sku or "",
            "identifier_exists": "yes" if (has_gtin or sku) else "no",
            "condition": "new",
            "product_type": product.get("productType", "") or product.get("product_type", ""),
            "google_product_category": "",  # Would need mapping
        }
        
        # Add compare at price as sale
        compare_price = variant.get("compareAtPrice") or variant.get("compare_at_price")
        if compare_price:
            gmc_product["sale_price"] = price_str
        
        # Add additional images
        if len(images) > 1:
            additional = [img.get("url", "") for img in images[1:10] if img.get("url")]
            if additional:
                gmc_product["additional_image_link"] = ",".join(additional)
        
        gmc_products.append(gmc_product)
    
    return gmc_products


def generate_gmc_feed(
    products: List[Dict[str, Any]],
    shop_domain: str,
    currency: str
) -> Tuple[str, GMCFeedSummary]:
    """
    Generate a GMC feed CSV from products.
    
    Args:
        products: List of Shopify products
        shop_domain: Store domain
        currency: Currency code
        
    Returns:
        Tuple of (CSV string, GMCFeedSummary)
    """
    gmc_products = []
    validation_results = []
    ready = 0
    warnings = 0
    errors = 0
    
    for product in products:
        converted = convert_to_gmc_product(product, shop_domain, currency)
        
        for gmc_product in converted:
            gmc_products.append(gmc_product)
            
            validation = validate_gmc_product(gmc_product)
            validation_results.append(validation)
            
            if validation.valid and len(validation.warnings) == 0:
                ready += 1
            elif validation.valid:
                warnings += 1
            else:
                errors += 1
    
    # Create DataFrame and CSV
    df = pd.DataFrame(gmc_products)
    
    # Reorder columns
    columns = [
        "id", "title", "description", "link", "image_link",
        "availability", "price", "sale_price", "brand",
        "gtin", "mpn", "identifier_exists", "condition",
        "google_product_category", "product_type", "additional_image_link"
    ]
    
    # Only include columns that exist
    columns = [c for c in columns if c in df.columns]
    df = df[columns]
    
    csv_string = df.to_csv(index=False)
    
    summary = GMCFeedSummary(
        total_products=len(gmc_products),
        ready=ready,
        warnings=warnings,
        errors=errors,
        validation_results=validation_results
    )
    
    return csv_string, summary


def format_gmc_summary(summary: GMCFeedSummary) -> str:
    """Format GMC summary as readable text"""
    ready_percent = round((summary.ready / summary.total_products) * 100) if summary.total_products > 0 else 0
    
    text = f"""
Google Merchant Center Feed Summary
====================================
Total Products: {summary.total_products:,}

Ready:     {summary.ready:,} ✓
Warnings:  {summary.warnings:,} ⚠️
Errors:    {summary.errors:,} ❌

GMC Readiness: {ready_percent}%
"""
    
    if summary.errors > 0:
        text += f"""
⚠️ {summary.errors} products have critical errors that must be fixed before Google Merchant Center submission.
"""
    
    text += """
Note: Google makes the final approval decision. This tool cannot guarantee GMC approval.
"""
    
    return text.strip()
