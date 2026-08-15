// Shopify GraphQL Queries and Mutations

// ===== SHOP QUERIES =====

export const SHOP_QUERY = `
  query ShopInfo {
    shop {
      id
      name
      email
      myshopifyDomain
      primaryDomain {
        url
      }
      currencyCode
      plan {
        displayName
      }
    }
  }
`;

export const PRODUCTS_COUNT_QUERY = `
  query ProductsCount {
    productsCount {
      count
    }
  }
`;

export const LOCATIONS_QUERY = `
  query Locations {
    locations(first: 10) {
      edges {
        node {
          id
          name
          isActive
        }
      }
    }
  }
`;

// ===== PRODUCT QUERIES =====

export const PRODUCTS_QUERY = `
  query Products($first: Int!, $after: String) {
    products(first: $first, after: $after) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          title
          handle
          descriptionHtml
          vendor
          productType
          tags
          status
          seo {
            title
            description
          }
          variants(first: 100) {
            edges {
              node {
                id
                title
                sku
                price
                compareAtPrice
                inventoryQuantity
              }
            }
          }
          images(first: 10) {
            edges {
              node {
                id
                url
                altText
              }
            }
          }
        }
      }
    }
  }
`;

export const PRODUCT_BY_HANDLE_QUERY = `
  query ProductByHandle($handle: String!) {
    productByHandle(handle: $handle) {
      id
      title
      handle
      descriptionHtml
      vendor
      productType
      tags
      status
      seo {
        title
        description
      }
      variants(first: 100) {
        edges {
          node {
            id
            title
            sku
            price
            compareAtPrice
            inventoryQuantity
          }
        }
      }
      images(first: 10) {
        edges {
          node {
            id
            url
            altText
          }
        }
      }
    }
  }
`;

export const PRODUCT_BY_ID_QUERY = `
  query ProductById($id: ID!) {
    product(id: $id) {
      id
      title
      handle
      descriptionHtml
      vendor
      productType
      tags
      status
      seo {
        title
        description
      }
      variants(first: 100) {
        edges {
          node {
            id
            title
            sku
            price
            compareAtPrice
            inventoryQuantity
          }
        }
      }
      images(first: 10) {
        edges {
          node {
            id
            url
            altText
          }
        }
      }
    }
  }
`;

export const SEARCH_PRODUCTS_BY_SKU_QUERY = `
  query SearchProductsBySku($query: String!) {
    products(first: 10, query: $query) {
      edges {
        node {
          id
          title
          handle
          variants(first: 100) {
            edges {
              node {
                id
                sku
              }
            }
          }
        }
      }
    }
  }
`;

// ===== PRODUCT MUTATIONS =====

export const PRODUCT_CREATE_MUTATION = `
  mutation ProductCreate($input: ProductInput!) {
    productCreate(input: $input) {
      product {
        id
        title
        handle
        status
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

export const PRODUCT_UPDATE_MUTATION = `
  mutation ProductUpdate($input: ProductInput!) {
    productUpdate(input: $input) {
      product {
        id
        title
        handle
        status
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

export const PRODUCT_VARIANT_CREATE_MUTATION = `
  mutation ProductVariantCreate($input: ProductVariantInput!) {
    productVariantCreate(input: $input) {
      productVariant {
        id
        title
        sku
        price
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

export const PRODUCT_VARIANT_UPDATE_MUTATION = `
  mutation ProductVariantUpdate($input: ProductVariantInput!) {
    productVariantUpdate(input: $input) {
      productVariant {
        id
        title
        sku
        price
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

export const PRODUCT_CREATE_MEDIA_MUTATION = `
  mutation ProductCreateMedia($productId: ID!, $media: [CreateMediaInput!]!) {
    productCreateMedia(productId: $productId, media: $media) {
      media {
        ... on MediaImage {
          id
          status
          image {
            url
            altText
          }
        }
      }
      mediaUserErrors {
        field
        message
        code
      }
    }
  }
`;

// ===== COLLECTION QUERIES =====

export const COLLECTIONS_QUERY = `
  query Collections($first: Int!, $after: String) {
    collections(first: $first, after: $after) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          title
          handle
          descriptionHtml
          productsCount {
            count
          }
          seo {
            title
            description
          }
        }
      }
    }
  }
`;

export const COLLECTION_BY_HANDLE_QUERY = `
  query CollectionByHandle($handle: String!) {
    collectionByHandle(handle: $handle) {
      id
      title
      handle
      descriptionHtml
      productsCount {
        count
      }
      seo {
        title
        description
      }
    }
  }
`;

export const COLLECTION_BY_ID_QUERY = `
  query CollectionById($id: ID!) {
    collection(id: $id) {
      id
      title
      handle
      descriptionHtml
      productsCount {
        count
      }
      products(first: 100) {
        edges {
          node {
            id
            title
          }
        }
      }
      seo {
        title
        description
      }
    }
  }
`;

// ===== COLLECTION MUTATIONS =====

export const COLLECTION_CREATE_MUTATION = `
  mutation CollectionCreate($input: CollectionInput!) {
    collectionCreate(input: $input) {
      collection {
        id
        title
        handle
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

export const COLLECTION_UPDATE_MUTATION = `
  mutation CollectionUpdate($input: CollectionInput!) {
    collectionUpdate(input: $input) {
      collection {
        id
        title
        handle
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

export const COLLECTION_ADD_PRODUCTS_MUTATION = `
  mutation CollectionAddProducts($id: ID!, $productIds: [ID!]!) {
    collectionAddProducts(id: $id, productIds: $productIds) {
      collection {
        id
        title
        productsCount {
          count
        }
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

// ===== PAGE QUERIES =====

export const PAGES_QUERY = `
  query Pages($first: Int!, $after: String) {
    pages(first: $first, after: $after) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          title
          handle
          body
          isPublished
        }
      }
    }
  }
`;

export const PAGE_BY_HANDLE_QUERY = `
  query PageByHandle($handle: String!) {
    pageByHandle(handle: $handle) {
      id
      title
      handle
      body
      isPublished
    }
  }
`;

export const PAGE_BY_ID_QUERY = `
  query PageById($id: ID!) {
    page(id: $id) {
      id
      title
      handle
      body
      isPublished
    }
  }
`;

// ===== PAGE MUTATIONS =====

export const PAGE_CREATE_MUTATION = `
  mutation PageCreate($page: PageCreateInput!) {
    pageCreate(page: $page) {
      page {
        id
        title
        handle
        isPublished
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

export const PAGE_UPDATE_MUTATION = `
  mutation PageUpdate($id: ID!, $page: PageUpdateInput!) {
    pageUpdate(id: $id, page: $page) {
      page {
        id
        title
        handle
        isPublished
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

// ===== MENU/NAVIGATION QUERIES =====

export const MENUS_QUERY = `
  query Menus($first: Int!) {
    menus(first: $first) {
      edges {
        node {
          id
          title
          handle
          items {
            id
            title
            url
          }
        }
      }
    }
  }
`;

export const MENU_BY_HANDLE_QUERY = `
  query MenuByHandle($handle: String!) {
    menu(handle: $handle) {
      id
      title
      handle
      items {
        id
        title
        url
      }
    }
  }
`;

// ===== THEME QUERIES =====

export const THEMES_QUERY = `
  query Themes {
    themes(first: 20) {
      nodes {
        id
        name
        role
      }
    }
  }
`;

// ===== METAFIELD MUTATIONS (for SEO and custom data) =====

export const METAFIELDS_SET_MUTATION = `
  mutation MetafieldsSet($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields {
        id
        namespace
        key
        value
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;
