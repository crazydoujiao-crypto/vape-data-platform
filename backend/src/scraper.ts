import { Pool } from 'pg';
import axios from 'axios';
import * as cheerio from 'cheerio';

interface ProductData {
  name: string;
  brand?: string;
  price?: number;
  rating?: number;
  reviewsCount?: number;
  imageUrl?: string;
  productUrl?: string;
  source: string;
  category?: string;
}

const SCRAPER_API_KEY = process.env.SCRAPER_API_KEY || '';
const VAPE_SITES = [
  { name: 'VapeWorld', url: 'https://www.vapeworld.com/collections/vape-kits' },
  { name: 'EightVape', url: 'https://www.eightvape.com/collections/vape-kits' },
  { name: 'DirectVapor', url: 'https://www.directvapor.com/vape-kits' },
  { name: 'Vapor4Life', url: 'https://www.vapor4life.com/collections/vape-kits' },
];

export async function scrapeVapeData(pool: Pool, keyword: string): Promise<void> {
  const logQuery = `
    INSERT INTO scrape_logs (source, status, items_count, error_message)
    VALUES ($1, $2, $3, $4)
    RETURNING id
  `;

  try {
    console.log(\`Starting scrape for keyword: \${keyword}\`);
    
    let allProducts: ProductData[] = [];
    
    // 抓取各个网站
    for (const site of VAPE_SITES) {
      try {
        console.log(\`Scraping \${site.name}...\`);
        const products = await scrapeVapeSite(site.url, site.name);
        allProducts = [...allProducts, ...products];
        console.log(\`Found \${products.length} products from \${site.name}\`);
      } catch (err) {
        console.error(\`Error scraping \${site.name}:\`, err);
      }
    }
    
    // 如果没有获取到数据，使用模拟数据
    if (allProducts.length === 0) {
      console.log('No data from scrape, using mock data...');
      allProducts = generateMockProducts();
    }
    
    let insertedCount = 0;
    
    for (const product of allProducts) {
      try {
        const result = await pool.query(\`
          INSERT INTO products (name, brand, price, rating, reviews_count, image_url, product_url, source, category)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          ON CONFLICT DO NOTHING
          RETURNING id
        \`, [
          product.name,
          product.brand,
          product.price,
          product.rating,
          product.reviewsCount,
          product.imageUrl,
          product.productUrl,
          product.source,
          product.category
        ]);
        
        if (result.rows.length > 0) {
          insertedCount++;
          
          if (product.price) {
            await pool.query(\`
              INSERT INTO price_history (product_id, price)
              VALUES ($1, $2)
            \`, [result.rows[0].id, product.price]);
          }
        }
      } catch (err) {
        console.error('Error inserting product:', err);
      }
    }

    await pool.query(logQuery, ['vape_sites', 'success', insertedCount, null]);
    console.log(\`Scrape completed. Inserted \${insertedCount} products.\`);
    
  } catch (error) {
    console.error('Scrape error:', error);
    await pool.query(logQuery, ['vape_sites', 'error', 0, (error as Error).message]);
  }
}
// 抓取单个电子烟网站
async function scrapeVapeSite(url: string, sourceName: string): Promise<ProductData[]> {
  const products: ProductData[] = [];
  
  try {
    let finalUrl = url;
    
    // 如果有 ScraperAPI，使用它
    if (SCRAPER_API_KEY) {
      finalUrl = \`http://api.scraperapi.com?api_key=\${SCRAPER_API_KEY}&url=\${encodeURIComponent(url)}&render=true\`;
    }
    
    const response = await axios.get(finalUrl, {
      timeout: 60000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      }
    });
    
    const $ = cheerio.load(response.data);
    
    // 尝试多种选择器来匹配产品
    const productSelectors = [
      '.product-item',
      '.product-card',
      '.product-grid-item',
      '.col-product',
      '[class*="product"]',
      '.shopify-collection-product',
      '.product-grid__item',
      '.product-list-item',
      '.product-preview',
      '.product-tile'
    ];
    
    let $products = $();
    for (const selector of productSelectors) {
      $products = $(selector);
      if ($products.length > 0) {
        console.log(\`Found \${$products.length} products using selector: \${selector}\`);
        break;
      }
    }
    
    $products.each((_, el) => {
      try {
        const $el = $(el);
        
        const name = 
          $el.find('.product-title, .product-name, .title, h3, h4').first().text().trim() ||
          $el.attr('data-name') ||
          $el.find('[class*="title"]').first().text().trim();
        
        const priceText = 
          $el.find('.price, .product-price, [class*="price"]').first().text().trim() ||
          $el.attr('data-price') || '';
        
        const price = parseFloat(priceText.replace(/[^0-9.]/g, '')) || undefined;
        
        const image = 
          $el.find('img').first().attr('src') ||
          $el.find('img').first().attr('data-src') ||
          $el.find('[class*="image"] img').first().attr('src') || '';
        
        const productUrl = 
          $el.find('a').first().attr('href') || '';
        
        if (name && name.length > 3) {
          const brand = extractBrand(name);
          
          products.push({
            name,
            brand,
            price,
            rating: undefined,
            reviewsCount: undefined,
            imageUrl: image.startsWith('http') ? image : '',
            productUrl: productUrl.startsWith('http') ? productUrl : '',
            source: sourceName,
            category: 'Vape Kit'
          });
        }
      } catch (err) {
        // 忽略单个产品的解析错误
      }
    });
    
  } catch (error) {
    console.error(\`Error fetching \${url}:\`, (error as Error).message);
  }
  
  return products;
}

// 从产品名称中提取品牌
function extractBrand(productName: string): string | undefined {
  const knownBrands = [
    'JUUL', 'SMOK', 'VOOPOO', 'GeekVape', 'Vaporesso', 
    'Elf Bar', 'Lost Mary', 'Hyde', 'RELX', 'VUSE',
    'NJOY', 'Blu', 'Logic', 'Puff Bar', 'Posh',
    'Oxva', 'Aspire', 'Innokin', 'Eleaf', 'Wismec'
  ];
  
  const upperName = productName.toUpperCase();
  
  for (const brand of knownBrands) {
    if (upperName.includes(brand)) {
      return brand;
    }
  }
  
  return undefined;
}

// 生成模拟数据
function generateMockProducts(): ProductData[] {
  const brands = ['JUUL', 'SMOK', 'VOOPOO', 'GeekVape', 'Vaporesso', 'Elf Bar', 'Lost Mary', 'Hyde'];
  const categories = ['Pod System', 'Box Mod', 'Disposable', 'Tank', 'Coil', 'E-Liquid'];
  
  const products = [
    { name: 'JUUL Starter Kit', brand: 'JUUL', price: 49.99, rating: 4.2 },
    { name: 'SMOK Nord 4', brand: 'SMOK', price: 39.99, rating: 4.5 },
    { name: 'VOOPOO Drag X Plus', brand: 'VOOPOO', price: 59.99, rating: 4.7 },
    { name: 'GeekVape Aegis Legend 2', brand: 'GeekVape', price: 79.99, rating: 4.8 },
    { name: 'Vaporesso XROS 3', brand: 'Vaporesso', price: 29.99, rating: 4.3 },
    { name: 'Elf Bar BC5000', brand: 'Elf Bar', price: 19.99, rating: 4.4 },
    { name: 'Lost Mary OS5000', brand: 'Lost Mary', price: 21.99, rating: 4.6 },
    { name: 'Hyde Edge Rave', brand: 'Hyde', price: 17.99, rating: 4.1 },
    { name: 'SMOK RPM 5', brand: 'SMOK', price: 44.99, rating: 4.4 },
    { name: 'VOOPOO Vinci X 2', brand: 'VOOPOO', price: 54.99, rating: 4.5 },
  ];

  return products.map(p => ({
    ...p,
    reviewsCount: Math.floor(Math.random() * 5000) + 100,
    imageUrl: '',
    productUrl: '#',
    source: 'mock_data',
    category: categories[Math.floor(Math.random() * categories.length)]
  }));
}
