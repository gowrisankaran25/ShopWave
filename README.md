# 🛍 ShopWave — E-Commerce Store

A full-featured e-commerce application built with **Express.js**, **SQLite**, and a vanilla JS SPA frontend.

---

## Features

| Feature | Details |
|---|---|
| **Product Listings** | Grid with filters, category chips, sort, search, pagination |
| **Product Detail** | Image, description, stock indicator, quantity selector, related products |
| **Shopping Cart** | Persistent (localStorage), quantity controls, order summary, free-shipping threshold |
| **Checkout** | Shipping form, order review, demo payment |
| **Order Processing** | Creates DB records, reduces stock, shows order confirmation |
| **User Auth** | Register, login, logout, session-based |
| **My Orders** | Full order history with status, item breakdown |
| **Order Detail** | Line items, shipping address, order status |
| **SQLite Database** | Users, Products, Orders, Order Items — auto-seeded with 12 products |

---

## Quick Start

### Prerequisites
- Node.js 18+ installed

### Install & Run

```bash
# 1. Install dependencies
npm install

# 2. Start the server
node server.js

# 3. Open in your browser
open http://localhost:3000
```

The database (`ecommerce.db`) is created automatically on first run and seeded with 12 sample products.

---

## Project Structure

```
ecommerce/
├── server.js              # Express backend — all API routes
├── ecommerce.db           # SQLite database (auto-created)
├── package.json
└── public/
    ├── index.html         # SPA shell + auth modals
    ├── css/
    │   └── style.css      # Full design system
    └── js/
        └── app.js         # SPA router + all page rendering
```

---

## API Endpoints

### Auth
| Method | Route | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Create account |
| `POST` | `/api/auth/login` | Sign in |
| `POST` | `/api/auth/logout` | Sign out |
| `GET`  | `/api/auth/me` | Current session |

### Products
| Method | Route | Description |
|---|---|---|
| `GET` | `/api/products` | List with `?category=&sort=&search=&page=&limit=` |
| `GET` | `/api/products/categories` | All distinct categories |
| `GET` | `/api/products/:id` | Single product + related |

### Orders *(requires login)*
| Method | Route | Description |
|---|---|---|
| `POST` | `/api/orders` | Place order |
| `GET`  | `/api/orders` | My order history |
| `GET`  | `/api/orders/:id` | Order detail |

---

## Security Notes

- Passwords are SHA-256 hashed (upgrade to bcrypt in production)
- Sessions use a hardcoded secret — set `SESSION_SECRET` env var in production
- Use HTTPS in production

---

## Tech Stack

- **Backend**: Node.js, Express 4, better-sqlite3, express-session
- **Frontend**: Vanilla HTML/CSS/JS (no framework), Instrument Serif + Inter fonts
- **Database**: SQLite (file-based, zero-config)
