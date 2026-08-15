"""
CSV Parser for Shopify product imports
"""
import pandas as pd
import re
from typing import List, Dict, Any, Tuple
from dataclasses import dataclass, field


@dataclass
class ParsedProduct:
    """A product parsed from CSV"""
    handle: str
    title: str
    description_html: str = ""
    vendor: str = ""
    product_type: str = ""
    tags: List[str] = field(default_factory=list)
    published: bool = True
    variants: List[Dict[str, Any]] = field(default_factory=list)
    images: List[Dict[str, Any]] = field(default_factory=list)
    seo_title: str = ""
    seo_description: str = ""
    csv_row_indices: List[int] = field(default_factory=list)


@dataclass
class CSVValidationResult:
    """Result of CSV validation"""
    valid: bool
    total_rows: int
    valid_rows: int
    product_count: int
    variant_count: int
    errors: List[Dict[str, Any]]
    warnings: List[Dict[str, Any]]
    products: List[ParsedProduct]


# Column name mappings (various formats -> standard)
COLUMN_MAPPINGS = {
    "handle": "handle",
    "title": "title",
    "name": "title",
    "product_title": "title",
    "product title": "title",
    "body": "body_html",
    "body_html": "body_html",
    "body (html)": "body_html",
    "description": "body_html",
    "product_description": "body_html",
    "vendor": "vendor",
    "brand": "vendor",
    "product_type": "product_type",
    "type": "product_type",
    "product type": "product_type",
    "category": "product_type",
    "tags": "tags",
    "published": "published",
    "status": "published",
    "option1_name": "option1_name",
    "option1 name": "option1_name",
    "option1_value": "option1_value",
    "option1 value": "option1_value",
    "option2_name": "option2_name",
    "option2 name": "option2_name",
    "option2_value": "option2_value",
    "option2 value": "option2_value",
    "option3_name": "option3_name",
    "option3 name": "option3_name",
    "option3_value": "option3_value",
    "option3 value": "option3_value",
    "variant_sku": "variant_sku",
    "variant sku": "variant_sku",
    "sku": "variant_sku",
    "variant_price": "variant_price",
    "variant price": "variant_price",
    "price": "variant_price",
    "variant_compare_at_price": "variant_compare_at_price",
    "variant compare at price": "variant_compare_at_price",
    "compare_at_price": "variant_compare_at_price",
    "compare at price": "variant_compare_at_price",
    "variant_grams": "variant_grams",
    "variant grams": "variant_grams",
    "weight": "variant_grams",
    "variant_inventory_qty": "variant_inventory_qty",
    "variant inventory qty": "variant_inventory_qty",
    "inventory_qty": "variant_inventory_qty",
    "quantity": "variant_inventory_qty",
    "inventory": "variant_inventory_qty",
    "image_src": "image_src",
    "image src": "image_src",
    "image_url": "image_src",
    "image": "image_src",
    "image_alt_text": "image_alt_text",
    "image alt text": "image_alt_text",
    "image_alt": "image_alt_text",
    "alt_text": "image_alt_text",
    "seo_title": "seo_title",
    "seo title": "seo_title",
    "meta_title": "seo_title",
    "seo_description": "seo_description",
    "seo description": "seo_description",
    "meta_description": "seo_description",
    "variant_barcode": "variant_barcode",
    "variant barcode": "variant_barcode",
    "barcode": "variant_barcode",
    "gtin": "variant_barcode",
    "upc": "variant_barcode",
}


def normalize_column_name(col: str) -> str:
    """Normalize a column name to standard format"""
    col_lower = col.lower().strip()
    return COLUMN_MAPPINGS.get(col_lower, col_lower.replace(" ", "_").replace("-", "_"))


def generate_handle(title: str) -> str:
    """Generate a URL-friendly handle from title"""
    handle = title.lower()
    handle = re.sub(r'[^a-z0-9]+', '-', handle)
    handle = handle.strip('-')
    return handle[:250]


def parse_csv(df: pd.DataFrame) -> CSVValidationResult:
    """
    Parse a CSV DataFrame into products.
    
    Args:
        df: Pandas DataFrame with product data
        
    Returns:
        CSVValidationResult with validation info and parsed products
    """
    result = CSVValidationResult(
        valid=True,
        total_rows=len(df),
        valid_rows=0,
        product_count=0,
        variant_count=0,
        errors=[],
        warnings=[],
        products=[]
    )
    
    if df.empty:
        result.valid = False
        result.errors.append({
            "row": 0,
            "field": "CSV",
            "message": "CSV file is empty"
        })
        return result
    
    # Normalize column names
    df.columns = [normalize_column_name(col) for col in df.columns]
    
    # Check for required columns
    if "title" not in df.columns and "handle" not in df.columns:
        result.valid = False
        result.errors.append({
            "row": 0,
            "field": "columns",
            "message": "CSV must have a 'title' or 'handle' column"
        })
        return result
    
    # Group rows by handle (variants belong to same product)
    product_map: Dict[str, ParsedProduct] = {}
    
    for idx, row in df.iterrows():
        row_num = idx + 2  # +2 for 1-indexed + header row
        
        # Get title and handle
        title = str(row.get("title", "")).strip() if pd.notna(row.get("title")) else ""
        handle = str(row.get("handle", "")).strip() if pd.notna(row.get("handle")) else ""
        
        if not title and not handle:
            result.errors.append({
                "row": row_num,
                "field": "title",
                "message": "Row must have a title or handle"
            })
            continue
        
        if not title:
            title = handle
        if not handle:
            handle = generate_handle(title)
        
        # Get or create product
        if handle not in product_map:
            product_map[handle] = ParsedProduct(
                handle=handle,
                title=title,
                description_html=str(row.get("body_html", "")) if pd.notna(row.get("body_html")) else "",
                vendor=str(row.get("vendor", "")) if pd.notna(row.get("vendor")) else "",
                product_type=str(row.get("product_type", "")) if pd.notna(row.get("product_type")) else "",
                tags=[t.strip() for t in str(row.get("tags", "")).split(",") if t.strip()] if pd.notna(row.get("tags")) else [],
                published=str(row.get("published", "true")).lower() != "false",
                seo_title=str(row.get("seo_title", "")) if pd.notna(row.get("seo_title")) else "",
                seo_description=str(row.get("seo_description", "")) if pd.notna(row.get("seo_description")) else "",
            )
        
        product = product_map[handle]
        product.csv_row_indices.append(row_num)
        
        # Add variant
        variant = {
            "sku": str(row.get("variant_sku", "")) if pd.notna(row.get("variant_sku")) else "",
            "price": str(row.get("variant_price", "0.00")) if pd.notna(row.get("variant_price")) else "0.00",
            "compare_at_price": str(row.get("variant_compare_at_price", "")) if pd.notna(row.get("variant_compare_at_price")) else "",
            "weight": float(row.get("variant_grams", 0)) if pd.notna(row.get("variant_grams")) else None,
            "inventory_qty": int(row.get("variant_inventory_qty", 0)) if pd.notna(row.get("variant_inventory_qty")) else None,
            "barcode": str(row.get("variant_barcode", "")) if pd.notna(row.get("variant_barcode")) else "",
            "options": []
        }
        
        # Add options
        for i in range(1, 4):
            opt_val = row.get(f"option{i}_value")
            if pd.notna(opt_val) and str(opt_val).strip():
                variant["options"].append(str(opt_val).strip())
        
        # Validate price
        try:
            price_val = float(variant["price"])
            if price_val < 0:
                result.warnings.append({
                    "row": row_num,
                    "field": "price",
                    "message": f"Negative price {variant['price']}, using 0.00"
                })
                variant["price"] = "0.00"
        except ValueError:
            result.warnings.append({
                "row": row_num,
                "field": "price",
                "message": f"Invalid price '{variant['price']}', using 0.00"
            })
            variant["price"] = "0.00"
        
        product.variants.append(variant)
        result.variant_count += 1
        
        # Add image if present
        image_src = row.get("image_src")
        if pd.notna(image_src) and str(image_src).strip():
            image_url = str(image_src).strip()
            # Check if image already exists
            if not any(img["src"] == image_url for img in product.images):
                product.images.append({
                    "src": image_url,
                    "alt_text": str(row.get("image_alt_text", "")) if pd.notna(row.get("image_alt_text")) else "",
                    "position": len(product.images) + 1
                })
                
                # Validate image URL
                if not image_url.startswith("http://") and not image_url.startswith("https://"):
                    result.warnings.append({
                        "row": row_num,
                        "field": "image_src",
                        "message": f"Image URL may be invalid: {image_url[:50]}..."
                    })
        
        result.valid_rows += 1
    
    # Convert map to list
    result.products = list(product_map.values())
    result.product_count = len(result.products)
    
    # Additional validation
    for product in result.products:
        # Check for duplicate SKUs
        skus = [v["sku"] for v in product.variants if v["sku"]]
        if len(skus) != len(set(skus)):
            result.warnings.append({
                "row": product.csv_row_indices[0],
                "field": "sku",
                "message": f"Product '{product.title}' has duplicate SKUs"
            })
        
        # Check for zero prices
        for variant in product.variants:
            if variant["price"] == "0.00":
                result.warnings.append({
                    "row": product.csv_row_indices[0],
                    "field": "price",
                    "message": f"Product '{product.title}' has zero or missing price"
                })
                break
    
    # Set validity based on critical errors only
    result.valid = len(result.errors) == 0
    
    return result


def parse_csv_file(file) -> Tuple[CSVValidationResult, pd.DataFrame]:
    """
    Parse a CSV file upload.
    
    Args:
        file: Streamlit uploaded file
        
    Returns:
        Tuple of (CSVValidationResult, DataFrame)
    """
    try:
        df = pd.read_csv(file)
        result = parse_csv(df)
        return result, df
    except Exception as e:
        return CSVValidationResult(
            valid=False,
            total_rows=0,
            valid_rows=0,
            product_count=0,
            variant_count=0,
            errors=[{"row": 0, "field": "CSV", "message": str(e)}],
            warnings=[],
            products=[]
        ), pd.DataFrame()
