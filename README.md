# Ecommerce API

Multi-seller NestJS API with MongoDB, role-based auth (Admin / Seller / Customer), and Firebase Cloud Messaging.

## Quick start

```bash
# 1) Env
cp .env.example .env

# 2) Mongo (local already on :27017, or)
docker compose up -d mongo

# 3) Install & run
npm install
npm run seed
npm run start:dev
```

API: `http://localhost:3000`  
Swagger: `http://localhost:3000/api`

## Roles

| Role | Access |
|------|--------|
| ADMIN | Users, sellers approval, all products/orders/payments |
| SELLER | Own products, inventory, own order items |
| CUSTOMER | Cart, checkout, own orders, profile, FCM token |

## Seed accounts

| Email | Password | Role |
|-------|----------|------|
| admin@ecommerce.local | Admin123! | ADMIN |
| seller1@ecommerce.local | Seller123! | SELLER |
| seller2@ecommerce.local | Seller123! | SELLER |
| customer@ecommerce.local | Customer123! | CUSTOMER |

## Firebase

1. Keep your service account JSON in the project root (already gitignored).
2. Set `FIREBASE_SERVICE_ACCOUNT_PATH` in `.env` to that filename.
3. After login, clients call `POST /users/me/fcm-token` with the device token.

Without a valid device token, notifications are stored in MongoDB only.

## Production extras

- Helmet + rate limiting
- Atomic stock reservation with rollback
- Per-seller item status: `PATCH /orders/:id/items/status`
- Pagination on products/orders/payments (`page`, `limit`)
- Product image upload: `POST /products/:id/images` (multipart)
- Auth: forgot/reset password + email verify (SMTP optional; logs in console)
- Stripe-ready online payments (`STRIPE_SECRET_KEY`) + webhook
- Dockerfile for deployment

## Postman

Import both files from `postman/`:

1. `Ecommerce_API.postman_collection.json`
2. `Ecommerce_API.postman_environment.json`

Then run folder **9. Full Flow** in order (after `npm run seed` + API running).
Login requests auto-save tokens into collection variables.

Automated smoke tests:

```bash
npm run seed
npm run test:e2e
```
