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

## Firebase (optional)

1. Download a Firebase service account JSON.
2. Save as `firebase-service-account.json` in the project root (gitignored).
3. Set `FIREBASE_SERVICE_ACCOUNT_PATH` in `.env`.

Without the file, notifications are still stored in MongoDB; FCM send is skipped.
