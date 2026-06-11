// ============================================================
// server.js  – Full E-Commerce Backend (Express + sql.js)
// Run: npm install && node server.js
// ============================================================

const express  = require('express');
const session  = require('express-session');
const crypto   = require('crypto');
const path     = require('path');
const fs       = require('fs');
const initSqlJs = require('sql.js');

// ── App setup (boot async so DB is ready first) ───────────────
async function startServer() {

const SQL = await initSqlJs();
const DB_PATH = path.join(__dirname, 'ecommerce.db');

// Load existing DB from disk or create fresh
let db;
if (fs.existsSync(DB_PATH)) {
  const fileBuffer = fs.readFileSync(DB_PATH);
  db = new SQL.Database(fileBuffer);
} else {
  db = new SQL.Database();
}

// Persist DB to disk after every write
function persist() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

// Helper wrappers to mimic better-sqlite3 API
function run(sql, params = []) {
  db.run(sql, params);
  persist();
}

function get(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  if (stmt.step()) {
    const row = stmt.getAsObject();
    stmt.free();
    return row;
  }
  stmt.free();
  return undefined;
}

function all(sql, params = []) {
  const results = [];
  const stmt = db.prepare(sql);
  stmt.bind(params);
  while (stmt.step()) results.push(stmt.getAsObject());
  stmt.free();
  return results;
}

function runGetId(sql, params = []) {
  db.run(sql, params);
  const row = get('SELECT last_insert_rowid() as id');
  persist();
  return row.id;
}

// ── Schema ────────────────────────────────────────────────────
db.run(`
  CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    email      TEXT UNIQUE NOT NULL,
    password   TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS products (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    description TEXT,
    price       REAL NOT NULL,
    category    TEXT,
    image       TEXT,
    stock       INTEGER DEFAULT 0,
    rating      REAL DEFAULT 4.0,
    reviews     INTEGER DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS orders (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER,
    total      REAL NOT NULL,
    status     TEXT DEFAULT 'pending',
    address    TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS order_items (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id   INTEGER,
    product_id INTEGER,
    quantity   INTEGER,
    price      REAL
  );
`);
persist();

// ── Seed products (Prices updated to Indian Rupees INR) ───────
const seedCount = get('SELECT COUNT(*) as c FROM products').c;
if (!seedCount || seedCount === 0) {
  const products = [
    [1,'Wireless Noise-Cancelling Headphones','Premium over-ear headphones with 40-hour battery life and active noise cancellation.',16499.00,'Electronics','https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400',45,4.8,312],
    [2,'Mechanical Keyboard','Compact TKL keyboard with Cherry MX switches and RGB backlight.',9999.00,'Electronics','https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=400',30,4.6,184],
    [3,'Minimalist Watch','Japanese quartz movement, sapphire crystal glass, leather strap.',19999.00,'Accessories','https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=400',20,4.7,256],
    [4,'Running Shoes','Lightweight mesh upper with responsive foam sole, available in 6 colors.',6999.00,'Footwear','https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400',80,4.5,428],
    [5,'Leather Backpack','Full-grain leather, 20L capacity, padded laptop sleeve.',12999.00,'Bags','https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=400',15,4.9,97],
    [6,'Ceramic Coffee Mug','Hand-thrown stoneware, 12oz, microwave & dishwasher safe.',1499.00,'Kitchen','https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?w=400',100,4.4,203],
    [7,'Yoga Mat','6mm thick eco-friendly TPE, non-slip surface, includes strap.',2499.00,'Sports','https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=400',60,4.6,315],
    [8,'Sunglasses','Polarised UV400 lenses, lightweight titanium frame.',8999.00,'Accessories','https://images.unsplash.com/photo-1572635196237-14b3f281503f?w=400',35,4.5,178],
    [9,'Plant-Based Protein Powder','25g protein per serving, vanilla flavour, 30 servings.',3999.00,'Health','https://images.unsplash.com/photo-1593095948071-474c5cc2989d?w=400',50,4.3,542],
    [10,'Desk Lamp','LED, 5 colour temperatures, USB-C charging port on base.',4999.00,'Home','https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=400',40,4.7,231],
    [11,'Wireless Charger','15W fast-charging pad, compatible with all Qi devices.',1999.00,'Electronics','https://images.unsplash.com/photo-1628815113969-0487917e8b76?w=400',75,4.4,389],
    [12,'Hardcover Notebook','A5 dotted pages, lay-flat binding, 192 pages.',999.00,'Stationery','https://images.unsplash.com/photo-1531346878377-a5be20888e57?w=400',120,4.8,167],
  ];
  products.forEach(p => run(
    `INSERT INTO products (id,name,description,price,category,image,stock,rating,reviews) VALUES (?,?,?,?,?,?,?,?,?)`,
    p
  ));
  console.log('✓ Database seeded with 12 products (INR prices)');
}

// ── Express ───────────────────────────────────────────────────
const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'shopwave-dev-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

// ── Helpers ───────────────────────────────────────────────────
const hashPw = pw => crypto.createHash('sha256').update(pw + 'salt-ecom').digest('hex');
const requireAuth = (req, res, next) =>
  req.session.userId ? next() : res.status(401).json({ error: 'Not authenticated' });

// ── Auth ──────────────────────────────────────────────────────
app.post('/api/auth/register', (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'All fields required' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  try {
    const id = runGetId(
      'INSERT INTO users (name, email, password) VALUES (?,?,?)',
      [name, email.toLowerCase(), hashPw(password)]
    );
    req.session.userId = id;
    req.session.userName = name;
    res.json({ success: true, user: { id, name, email } });
  } catch (e) {
    if (e.message.includes('UNIQUE')) return res.status(400).json({ error: 'Email already registered' });
    res.status(500).json({ error: 'Registration failed' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  const user = get('SELECT * FROM users WHERE email = ?', [email?.toLowerCase()]);
  if (!user || user.password !== hashPw(password))
    return res.status(401).json({ error: 'Invalid email or password' });
  req.session.userId = user.id;
  req.session.userName = user.name;
  res.json({ success: true, user: { id: user.id, name: user.name, email: user.email } });
});

app.post('/api/auth/logout', (req, res) => { req.session.destroy(); res.json({ success: true }); });

app.get('/api/auth/me', (req, res) => {
  if (!req.session.userId) return res.json({ user: null });
  const user = get('SELECT id, name, email, created_at FROM users WHERE id = ?', [req.session.userId]);
  res.json({ user: user || null });
});

// ── Products ──────────────────────────────────────────────────
app.get('/api/products', (req, res) => {
  const { category, search, sort, page = 1, limit = 12 } = req.query;
  let where = 'WHERE 1=1';
  const params = [];
  if (category && category !== 'All') { where += ' AND category = ?'; params.push(category); }
  if (search) { where += ' AND (name LIKE ? OR description LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
  const orderMap = { price_asc:'price ASC', price_desc:'price DESC', rating:'rating DESC', newest:'id DESC' };
  const orderBy = orderMap[sort] || 'id ASC';
  const offset = (parseInt(page) - 1) * parseInt(limit);

  const products = all(`SELECT * FROM products ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`, [...params, parseInt(limit), offset]);
  const countRow = get(`SELECT COUNT(*) as total FROM products ${where}`, params);
  const total = countRow ? countRow.total : 0;
  res.json({ products, total, pages: Math.ceil(total / parseInt(limit)) });
});

app.get('/api/products/categories', (req, res) => {
  const rows = all('SELECT DISTINCT category FROM products ORDER BY category');
  res.json(['All', ...rows.map(r => r.category)]);
});

app.get('/api/products/:id', (req, res) => {
  const product = get('SELECT * FROM products WHERE id = ?', [req.params.id]);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  const related = all('SELECT * FROM products WHERE category = ? AND id != ? LIMIT 4', [product.category, product.id]);
  res.json({ product, related });
});

// ── Orders ────────────────────────────────────────────────────
app.post('/api/orders', requireAuth, (req, res) => {
  const { items, address } = req.body;
  if (!items?.length) return res.status(400).json({ error: 'No items in order' });
  if (!address?.street) return res.status(400).json({ error: 'Shipping address required' });
  const total = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const orderId = runGetId(
    'INSERT INTO orders (user_id, total, address) VALUES (?,?,?)',
    [req.session.userId, total, JSON.stringify(address)]
  );
  items.forEach(item => run(
    'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?,?,?,?)',
    [orderId, item.id, item.quantity, item.price]
  ));
  items.forEach(item => run(
    'UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?',
    [item.quantity, item.id]
  ));
  res.json({ success: true, orderId });
});

app.get('/api/orders', requireAuth, (req, res) => {
  const orders = all(`
    SELECT o.id, o.total, o.status, o.created_at,
      GROUP_CONCAT(p.name || ' x' || oi.quantity, ', ') as items_summary
    FROM orders o
    LEFT JOIN order_items oi ON o.id = oi.order_id
    LEFT JOIN products p ON oi.product_id = p.id
    WHERE o.user_id = ?
    GROUP BY o.id
    ORDER BY o.created_at DESC
  `, [req.session.userId]);
  res.json({ orders });
});

app.get('/api/orders/:id', requireAuth, (req, res) => {
  const order = get('SELECT * FROM orders WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  const items = all(`
    SELECT oi.quantity, oi.price, p.name, p.image
    FROM order_items oi JOIN products p ON oi.product_id = p.id
    WHERE oi.order_id = ?
  `, [order.id]);
  let address = {};
  try { address = JSON.parse(order.address || '{}'); } catch(e) {}
  res.json({ order: { ...order, address, items } });
});

// ── SPA fallback ───────────────────────────────────────────────
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`\n🛍  ShopWave running → http://localhost:${PORT}\n`));

} // end startServer

startServer().catch(console.error);