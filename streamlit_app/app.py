"""
Shopify Store Builder - Streamlit Application

A REAL Shopify store builder that actually writes changes to your store.
Every "Applied ✓" means the change was verified in Shopify.
"""
import streamlit as st
import pandas as pd
from typing import List, Dict, Any

# Import local modules
from shopify.client import ShopifyClient
from shopify.connection import test_connection, format_connection_result
from builder.store_builder import StoreBuilder, BuildConfig, ParsedProduct
from builder.apply_engine import ApplyStatus
from utils.csv_parser import parse_csv_file, CSVValidationResult
from utils.gmc_feed import generate_gmc_feed, format_gmc_summary

# Page config
st.set_page_config(
    page_title="Shopify Store Builder",
    page_icon="🏪",
    layout="wide",
    initial_sidebar_state="expanded"
)

# Custom CSS
st.markdown("""
<style>
    .main-header {
        font-size: 2.5rem;
        font-weight: 700;
        margin-bottom: 0.5rem;
    }
    .sub-header {
        font-size: 1rem;
        color: #666;
        margin-bottom: 2rem;
    }
    .step-header {
        font-size: 1.5rem;
        font-weight: 600;
        margin-top: 1rem;
        margin-bottom: 1rem;
    }
    .success-box {
        background-color: #d4edda;
        border: 1px solid #c3e6cb;
        border-radius: 0.5rem;
        padding: 1rem;
        margin: 1rem 0;
    }
    .error-box {
        background-color: #f8d7da;
        border: 1px solid #f5c6cb;
        border-radius: 0.5rem;
        padding: 1rem;
        margin: 1rem 0;
    }
    .warning-box {
        background-color: #fff3cd;
        border: 1px solid #ffeeba;
        border-radius: 0.5rem;
        padding: 1rem;
        margin: 1rem 0;
    }
    .info-box {
        background-color: #cce5ff;
        border: 1px solid #b8daff;
        border-radius: 0.5rem;
        padding: 1rem;
        margin: 1rem 0;
    }
    .metric-card {
        background-color: #f8f9fa;
        border-radius: 0.5rem;
        padding: 1rem;
        text-align: center;
    }
    .metric-value {
        font-size: 2rem;
        font-weight: 700;
    }
    .metric-label {
        font-size: 0.875rem;
        color: #666;
    }
</style>
""", unsafe_allow_html=True)


def init_session_state():
    """Initialize session state variables"""
    defaults = {
        "step": 1,
        "connection_verified": False,
        "shop_domain": "",
        "access_token": "",
        "shop_name": "",
        "currency": "USD",
        "product_count": 0,
        "write_access": False,
        "products": [],
        "csv_result": None,
        "build_started": False,
        "build_complete": False,
        "build_result": None,
        "gmc_feed": None,
    }
    for key, value in defaults.items():
        if key not in st.session_state:
            st.session_state[key] = value


def render_header():
    """Render the app header"""
    st.markdown('<p class="main-header">🏪 Shopify Store Builder</p>', unsafe_allow_html=True)
    st.markdown('<p class="sub-header">Build your complete store from CSV - Real writes to Shopify with verification</p>', unsafe_allow_html=True)


def render_step_indicator():
    """Render step indicator"""
    steps = ["Connect", "Upload CSV", "Configure", "Build"]
    current = st.session_state.step
    
    cols = st.columns(len(steps))
    for i, (col, step_name) in enumerate(zip(cols, steps)):
        step_num = i + 1
        with col:
            if step_num < current:
                st.markdown(f"✅ **{step_name}**")
            elif step_num == current:
                st.markdown(f"🔵 **{step_name}**")
            else:
                st.markdown(f"⚪ {step_name}")
    
    st.divider()


def render_step_1_connect():
    """Step 1: Connect to Shopify"""
    st.markdown('<p class="step-header">Step 1: Connect to Shopify</p>', unsafe_allow_html=True)
    
    with st.form("connection_form"):
        shop_domain = st.text_input(
            "Shop Domain",
            value=st.session_state.shop_domain,
            placeholder="your-store.myshopify.com",
            help="Enter your Shopify store domain"
        )
        
        access_token = st.text_input(
            "Admin API Access Token",
            type="password",
            value=st.session_state.access_token,
            placeholder="shpat_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
            help="Your Shopify Admin API access token with write permissions"
        )
        
        submitted = st.form_submit_button("Test Connection", type="primary", use_container_width=True)
        
        if submitted:
            if not shop_domain or not access_token:
                st.error("Please enter both shop domain and access token")
            else:
                with st.spinner("Testing connection..."):
                    client = ShopifyClient(shop_domain, access_token)
                    result = test_connection(client)
                    
                    if result.connected:
                        st.session_state.shop_domain = shop_domain
                        st.session_state.access_token = access_token
                        st.session_state.shop_name = result.shop_name or shop_domain
                        st.session_state.currency = result.currency or "USD"
                        st.session_state.product_count = result.product_count or 0
                        st.session_state.write_access = result.write_access
                        
                        if result.write_access:
                            st.session_state.connection_verified = True
                            st.success("✅ Connection successful! Write access verified.")
                            st.session_state.step = 2
                            st.rerun()
                        else:
                            st.error("❌ Connection successful but write access is not available. Please use a token with write permissions.")
                    else:
                        error_msg = "\n".join(result.errors) if result.errors else "Connection failed"
                        st.error(f"❌ Connection failed: {error_msg}")
    
    # Show connection info if already connected
    if st.session_state.connection_verified:
        st.markdown('<div class="success-box">', unsafe_allow_html=True)
        st.markdown(f"""
        **🟢 Connected to Shopify**
        
        - **Shop:** {st.session_state.shop_name}
        - **Domain:** {st.session_state.shop_domain}
        - **Currency:** {st.session_state.currency}
        - **Existing Products:** {st.session_state.product_count:,}
        - **Write Access:** ✅ Available
        """)
        st.markdown('</div>', unsafe_allow_html=True)


def render_step_2_upload():
    """Step 2: Upload CSV"""
    st.markdown('<p class="step-header">Step 2: Upload Product CSV</p>', unsafe_allow_html=True)
    
    # Show connection status
    st.info(f"Connected to **{st.session_state.shop_name}** ({st.session_state.shop_domain})")
    
    uploaded_file = st.file_uploader(
        "Upload your product CSV",
        type=["csv"],
        help="Upload a Shopify-compatible product CSV file"
    )
    
    if uploaded_file is not None:
        with st.spinner("Parsing CSV..."):
            result, df = parse_csv_file(uploaded_file)
            st.session_state.csv_result = result
        
        if result.valid:
            st.success(f"✅ CSV parsed successfully: {result.product_count:,} products, {result.variant_count:,} variants")
            
            # Show preview
            with st.expander("📋 Product Preview", expanded=True):
                preview_data = []
                for p in result.products[:10]:
                    preview_data.append({
                        "Title": p.title,
                        "Handle": p.handle,
                        "Type": p.product_type,
                        "Variants": len(p.variants),
                        "Images": len(p.images)
                    })
                st.dataframe(pd.DataFrame(preview_data), use_container_width=True)
                
                if result.product_count > 10:
                    st.caption(f"... and {result.product_count - 10} more products")
            
            # Show warnings
            if result.warnings:
                with st.expander(f"⚠️ Warnings ({len(result.warnings)})", expanded=False):
                    for w in result.warnings[:20]:
                        st.warning(f"Row {w['row']}: {w['field']} - {w['message']}")
                    if len(result.warnings) > 20:
                        st.caption(f"... and {len(result.warnings) - 20} more warnings")
            
            # Store products and continue
            st.session_state.products = result.products
            
            col1, col2 = st.columns(2)
            with col1:
                if st.button("← Back", use_container_width=True):
                    st.session_state.step = 1
                    st.rerun()
            with col2:
                if st.button("Continue →", type="primary", use_container_width=True):
                    st.session_state.step = 3
                    st.rerun()
        else:
            st.error("❌ CSV validation failed")
            for err in result.errors[:10]:
                st.error(f"Row {err['row']}: {err['field']} - {err['message']}")
    
    else:
        if st.button("← Back"):
            st.session_state.step = 1
            st.rerun()


def render_step_3_configure():
    """Step 3: Configure business info"""
    st.markdown('<p class="step-header">Step 3: Configure Your Store</p>', unsafe_allow_html=True)
    
    product_count = len(st.session_state.products)
    st.info(f"**{product_count:,} products** ready to import to **{st.session_state.shop_name}**")
    
    # Target market
    st.subheader("🎯 Target Market")
    col1, col2 = st.columns(2)
    with col1:
        target_market = st.selectbox(
            "Target Market",
            ["United States", "Canada", "United Kingdom", "Australia", "Germany", "France", "Global"],
            index=0
        )
    with col2:
        currency = st.selectbox(
            "Currency",
            ["USD", "CAD", "GBP", "EUR", "AUD"],
            index=["USD", "CAD", "GBP", "EUR", "AUD"].index(st.session_state.currency) if st.session_state.currency in ["USD", "CAD", "GBP", "EUR", "AUD"] else 0
        )
    
    # Business info
    st.subheader("🏢 Business Information")
    business_name = st.text_input("Business Name", value=st.session_state.shop_name)
    business_description = st.text_area("Business Description (optional)", placeholder="Brief description of your business...")
    business_email = st.text_input("Contact Email", placeholder="support@example.com")
    
    # Shipping info
    st.subheader("📦 Shipping Information")
    col1, col2 = st.columns(2)
    with col1:
        shipping_countries = st.text_input("Shipping Countries", value=target_market)
        processing_time = st.text_input("Processing Time", value="3-5 business days")
    with col2:
        estimated_delivery = st.text_input("Estimated Delivery", value="5-10 business days")
    
    # Return info
    st.subheader("↩️ Return Policy")
    col1, col2 = st.columns(2)
    with col1:
        return_period = st.number_input("Return Period (days)", value=30, min_value=0)
        refund_period = st.number_input("Refund Processing (days)", value=14, min_value=0)
    with col2:
        return_conditions = st.text_area("Return Conditions", value="Items must be unused and in original packaging")
    
    st.divider()
    
    # Navigation
    col1, col2 = st.columns(2)
    with col1:
        if st.button("← Back", use_container_width=True):
            st.session_state.step = 2
            st.rerun()
    with col2:
        if st.button("🚀 BUILD MY STORE", type="primary", use_container_width=True):
            # Store config
            st.session_state.build_config = {
                "target_market": target_market,
                "currency": currency,
                "business_name": business_name,
                "business_description": business_description,
                "business_email": business_email,
                "shipping_countries": shipping_countries,
                "processing_time": processing_time,
                "estimated_delivery": estimated_delivery,
                "return_period": return_period,
                "refund_period": refund_period,
                "return_conditions": return_conditions,
            }
            st.session_state.step = 4
            st.session_state.build_started = True
            st.rerun()


def render_step_4_build():
    """Step 4: Build the store"""
    st.markdown('<p class="step-header">Step 4: Building Your Store</p>', unsafe_allow_html=True)
    
    if st.session_state.build_complete and st.session_state.build_result:
        render_build_results()
        return
    
    # Run the build
    config = st.session_state.build_config
    build_config = BuildConfig(
        shop_domain=st.session_state.shop_domain,
        access_token=st.session_state.access_token,
        target_market=config["target_market"],
        currency=config["currency"],
        business_name=config["business_name"],
        business_description=config["business_description"],
        business_email=config["business_email"],
        shipping_countries=config["shipping_countries"],
        processing_time=config["processing_time"],
        estimated_delivery=config["estimated_delivery"],
        return_period_days=config["return_period"],
        refund_period_days=config["refund_period"],
        return_conditions=config["return_conditions"],
    )
    
    # Progress container
    progress_container = st.container()
    status_container = st.empty()
    log_container = st.container()
    
    # Convert ParsedProduct objects from csv_parser to the format expected by store_builder
    from utils.csv_parser import ParsedProduct as CSVParsedProduct
    
    products_for_builder = []
    for p in st.session_state.products:
        if isinstance(p, CSVParsedProduct):
            products_for_builder.append(ParsedProduct(
                handle=p.handle,
                title=p.title,
                description_html=p.description_html,
                vendor=p.vendor,
                product_type=p.product_type,
                tags=p.tags,
                published=p.published,
                variants=p.variants,
                images=p.images,
                seo_title=p.seo_title,
                seo_description=p.seo_description,
            ))
        else:
            products_for_builder.append(p)
    
    # Run build
    with progress_container:
        st.info("🔄 Building your store... This may take a few minutes.")
        progress_bar = st.progress(0)
    
    builder = StoreBuilder(build_config)
    result = builder.build(products_for_builder)
    
    # Update progress
    progress_bar.progress(100)
    
    # Store result
    st.session_state.build_result = result
    st.session_state.build_complete = True
    
    st.rerun()


def render_build_results():
    """Render build results"""
    result = st.session_state.build_result
    summary = result["summary"]
    
    # Success/failure banner
    if result["success"]:
        st.success("✅ Store Build Complete!")
    else:
        st.warning("⚠️ Store Build Partially Complete - Some items failed")
    
    # Summary metrics
    st.subheader("📊 Build Summary")
    col1, col2, col3, col4 = st.columns(4)
    
    with col1:
        st.metric("Products Created", summary.products_created)
    with col2:
        st.metric("Products Updated", summary.products_updated)
    with col3:
        st.metric("Collections", summary.collections_created)
    with col4:
        st.metric("Pages", summary.pages_created)
    
    # Failed items
    total_failed = summary.products_failed + summary.collections_failed + summary.pages_failed
    if total_failed > 0:
        st.error(f"❌ {total_failed} items failed to apply")
        with st.expander("View Errors"):
            for error in result.get("errors", []):
                st.error(error)
    
    # Build steps
    st.subheader("📋 Build Steps")
    for step in result.get("steps", []):
        status_icon = {
            "completed": "✅",
            "failed": "❌",
            "running": "🔄",
            "pending": "⏳",
            "skipped": "⏭️"
        }.get(step.status, "❓")
        
        st.markdown(f"{status_icon} **{step.name}** - {step.message}")
    
    # Manual actions
    if summary.manual_actions_required:
        st.subheader("⚠️ Manual Actions Required")
        for action in summary.manual_actions_required:
            st.warning(action)
    
    # Apply log
    apply_log = result.get("apply_log", [])
    if apply_log:
        with st.expander(f"📝 Apply Log ({len(apply_log)} entries)"):
            for entry in apply_log[-50:]:  # Last 50 entries
                status_color = {
                    ApplyStatus.APPLIED: "🟢",
                    ApplyStatus.FAILED: "🔴",
                    ApplyStatus.APPLYING: "🔵",
                }.get(entry.status, "⚪")
                
                st.markdown(f"{status_color} **{entry.resource_type}** - {entry.action} - {entry.status.value}")
    
    # Actions
    st.divider()
    st.subheader("🔗 Next Steps")
    
    col1, col2 = st.columns(2)
    with col1:
        st.link_button(
            "Open Shopify Admin",
            f"https://{st.session_state.shop_domain}/admin",
            use_container_width=True
        )
    with col2:
        st.link_button(
            "View Storefront",
            f"https://{st.session_state.shop_domain}",
            use_container_width=True
        )
    
    # GMC Feed
    st.divider()
    st.subheader("📦 Google Merchant Center Feed")
    
    if st.button("Generate GMC Feed", type="secondary"):
        with st.spinner("Generating feed..."):
            # Convert products for GMC
            gmc_products = []
            for p in st.session_state.products:
                gmc_products.append({
                    "id": p.handle,
                    "title": p.title,
                    "handle": p.handle,
                    "descriptionHtml": p.description_html,
                    "vendor": p.vendor,
                    "productType": p.product_type,
                    "variants": p.variants,
                    "images": [{"url": img.get("src", "")} for img in p.images],
                })
            
            csv_content, gmc_summary = generate_gmc_feed(
                gmc_products,
                st.session_state.shop_domain,
                st.session_state.build_config["currency"]
            )
            
            st.session_state.gmc_feed = csv_content
            st.code(format_gmc_summary(gmc_summary))
    
    if st.session_state.gmc_feed:
        st.download_button(
            "⬇️ Download google_merchant_feed.csv",
            st.session_state.gmc_feed,
            "google_merchant_feed.csv",
            "text/csv",
            use_container_width=True
        )
    
    # Reset
    st.divider()
    if st.button("🔄 Build Another Store", use_container_width=True):
        for key in list(st.session_state.keys()):
            del st.session_state[key]
        st.rerun()


def main():
    """Main app entry point"""
    init_session_state()
    render_header()
    render_step_indicator()
    
    # Render current step
    if st.session_state.step == 1:
        render_step_1_connect()
    elif st.session_state.step == 2:
        render_step_2_upload()
    elif st.session_state.step == 3:
        render_step_3_configure()
    elif st.session_state.step == 4:
        render_step_4_build()
    
    # Footer
    st.divider()
    st.caption("Shopify Store Builder • Writes real changes to your Shopify store • Always verify in Shopify Admin")


if __name__ == "__main__":
    main()
