"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scrapeVapeData = scrapeVapeData;
async function scrapeVapeData(pool, keyword) {
    const logQuery = `
    INSERT INTO scrape_logs (source, status, items_count, error_message)
    VALUES ($1, $2, $3, $4)
    RETURNING id
  `;
    try {
        console.log(`Starting scrape for keyword: ${keyword}`);
        const mockProducts = generateMockProducts();
        let insertedCount = 0;
        for (const product of mockProducts) {
            try {
                const result = await pool.query(`
          INSERT INTO products (name, brand, price, rating, reviews_count, image_url, product_url, source, category)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          ON CONFLICT DO NOTHING
          RETURNING id
        `, [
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
                        await pool.query(`
              INSERT INTO price_history (product_id, price)
              VALUES ($1, $2)
            `, [result.rows[0].id, product.price]);
                    }
                }
            }
            catch (err) {
                console.error('Error inserting product:', err);
            }
        }
        await pool.query(logQuery, ['mock', 'success', insertedCount, null]);
        console.log(`Scrape completed. Inserted ${insertedCount} products.`);
    }
    catch (error) {
        console.error('Scrape error:', error);
        await pool.query(logQuery, ['mock', 'error', 0, error.message]);
    }
}
function generateMockProducts() {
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
        { name: 'GeekVape Wenax H1', brand: 'GeekVape', price: 24.99, rating: 4.2 },
        { name: 'JUUL Virginia Tobacco Pods', brand: 'JUUL', price: 15.99, rating: 4.0 },
        { name: 'Elf Bar TE5000', brand: 'Elf Bar', price: 18.99, rating: 4.3 },
        { name: 'Vaporesso Luxe XR', brand: 'Vaporesso', price: 49.99, rating: 4.6 },
        { name: 'SMOK Novo 5', brand: 'SMOK', price: 34.99, rating: 4.3 },
    ];
    return products.map(p => ({
        ...p,
        reviewsCount: Math.floor(Math.random() * 5000) + 100,
        imageUrl: `https://via.placeholder.com/300x300?text=${encodeURIComponent(p.name)}`,
        productUrl: '#',
        source: 'mock_data',
        category: categories[Math.floor(Math.random() * categories.length)]
    }));
}
