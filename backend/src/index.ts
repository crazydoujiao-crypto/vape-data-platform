import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { Pool } from 'pg';
import { createClient } from 'redis';
import cron from 'node-cron';
import { scrapeVapeData } from './scraper';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const pool = new Pool({
  host: process.env.DB_HOST || 'postgres',
  port: parseInt(process.env.DB_PORT || '5432'),
  user: process.env.DB_USER || 'vapeuser',
  password: process.env.DB_PASSWORD || 'VapeData2026',
  database: process.env.DB_NAME || 'vapedb',
});

const redisClient = createClient({
  url: process.env.REDIS_URL || 'redis://redis:6379'
});

redisClient.on('error', (err) => console.error('Redis Client Error', err));
redisClient.connect();

async function initDatabase() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS products (
        id SERIAL PRIMARY KEY,
        name VARCHAR(500) NOT NULL,
        brand VARCHAR(100),
        price DECIMAL(10, 2),
        rating DECIMAL(3, 2),
        reviews_count INTEGER DEFAULT 0,
        image_url TEXT,
        product_url TEXT,
        source VARCHAR(50),
        category VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS price_history (
        id SERIAL PRIMARY KEY,
        product_id INTEGER REFERENCES products(id),
        price DECIMAL(10, 2),
        recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS scrape_logs (
        id SERIAL PRIMARY KEY,
        source VARCHAR(50),
        status VARCHAR(20),
        items_count INTEGER DEFAULT 0,
        error_message TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('Database tables initialized');
  } catch (error) {
    console.error('Database initialization error:', error);
  }
}

// API Routes
app.get('/api/stats', async (req, res) => {
  try {
    const cacheKey = 'dashboard_stats';
    const cached = await redisClient.get(cacheKey);
    
    if (cached) {
      return res.json(JSON.parse(cached));
    }

    const productsResult = await pool.query('SELECT COUNT(*) FROM products');
    const brandsResult = await pool.query('SELECT COUNT(DISTINCT brand) FROM products');
    const avgPriceResult = await pool.query('SELECT AVG(price) FROM products WHERE price > 0');
    const recordsResult = await pool.query('SELECT COUNT(*) FROM scrape_logs WHERE status = \'success\'');

    const stats = {
      totalProducts: parseInt(productsResult.rows[0].count),
      totalBrands: parseInt(brandsResult.rows[0].count),
      averagePrice: parseFloat(avgPriceResult.rows[0].avg) || 0,
      collectionRecords: parseInt(recordsResult.rows[0].count),
    };

    await redisClient.setEx(cacheKey, 300, JSON.stringify(stats));
    res.json(stats);
  } catch (error) {
    console.error('Stats error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/products', async (req, res) => {
  try {
    const { page = 1, limit = 20, brand, search } = req.query;
    const offset = (parseInt(page as string) - 1) * parseInt(limit as string);

    let query = 'SELECT * FROM products WHERE 1=1';
    const params: any[] = [];

    if (brand) {
      params.push(brand);
      query += ` AND brand = $${params.length}`;
    }

    if (search) {
      params.push(`%${search}%`);
      query += ` AND name ILIKE $${params.length}`;
    }

    query += ' ORDER BY created_at DESC';
    params.push(parseInt(limit as string), offset);
    query += ` LIMIT $${params.length - 1} OFFSET $${params.length}`;

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Products error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/products/top', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT * FROM products 
      WHERE rating > 0 
      ORDER BY rating DESC, reviews_count DESC 
      LIMIT 5
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Top products error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/brands/share', async (req, res) => {
  try {
    const cacheKey = 'brand_share';
    const cached = await redisClient.get(cacheKey);
    
    if (cached) {
      return res.json(JSON.parse(cached));
    }

    const result = await pool.query(`
      SELECT brand, COUNT(*) as count 
      FROM products 
      WHERE brand IS NOT NULL 
      GROUP BY brand 
      ORDER BY count DESC 
      LIMIT 10
    `);

    const total = result.rows.reduce((sum, row) => sum + parseInt(row.count), 0);
    const shares = result.rows.map(row => ({
      name: row.brand,
      value: parseInt(row.count),
      percentage: ((parseInt(row.count) / total) * 100).toFixed(1)
    }));

    await redisClient.setEx(cacheKey, 600, JSON.stringify(shares));
    res.json(shares);
  } catch (error) {
    console.error('Brand share error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/trends/price', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        DATE(created_at) as date,
        AVG(price) as avg_price,
        COUNT(*) as product_count
      FROM products
      WHERE price > 0 AND created_at > CURRENT_DATE - INTERVAL '30 days'
      GROUP BY DATE(created_at)
      ORDER BY date
    `);

    res.json(result.rows.map(row => ({
      date: row.date,
      avgPrice: parseFloat(row.avg_price),
      count: parseInt(row.product_count)
    })));
  } catch (error) {
    console.error('Price trends error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/scrape', async (req, res) => {
  try {
    const { keyword = 'vape' } = req.body;
    res.json({ message: 'Scrape job started', keyword });
    
    scrapeVapeData(pool, keyword).catch(console.error);
  } catch (error) {
    console.error('Scrape error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/scrape/logs', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT * FROM scrape_logs 
      ORDER BY created_at DESC 
      LIMIT 20
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Scrape logs error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

cron.schedule('0 2 * * *', () => {
  console.log('Running scheduled scrape...');
  scrapeVapeData(pool, 'vape').catch(console.error);
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  initDatabase();
});

export { pool, redisClient };
