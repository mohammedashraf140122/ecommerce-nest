/**
 * End-to-end API smoke tests for ecommerce-nest
 * Usage: node scripts/e2e-smoke.js
 */
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
let passed = 0;
let failed = 0;
const results = [];

function assert(name, cond, detail = '') {
  if (cond) {
    passed += 1;
    results.push(`PASS  ${name}`);
  } else {
    failed += 1;
    results.push(`FAIL  ${name}${detail ? ' — ' + detail : ''}`);
  }
}

async function req(method, urlPath, { token, body, form } = {}) {
  const headers = {};
  let bodyInit;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    bodyInit = JSON.stringify(body);
  }
  if (form) {
    bodyInit = form;
  }
  const res = await fetch(`${BASE}${urlPath}`, { method, headers, body: bodyInit });
  let data = null;
  const text = await res.text();
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data, ok: res.status >= 200 && res.status < 300 };
}

async function main() {
  console.log(`E2E against ${BASE}\n`);

  // Health
  let r = await req('GET', '/health');
  assert('GET /health', r.ok && r.data?.mongo === 'up', JSON.stringify(r.data));

  // Logins
  r = await req('POST', '/auth/login', {
    body: { email: 'admin@ecommerce.local', password: 'Admin123!' },
  });
  assert('Login ADMIN', r.ok && r.data?.user?.role === 'ADMIN', JSON.stringify(r.data));
  const adminToken = r.data?.accessToken;

  r = await req('POST', '/auth/login', {
    body: { email: 'seller1@ecommerce.local', password: 'Seller123!' },
  });
  assert('Login SELLER1', r.ok && r.data?.user?.role === 'SELLER', JSON.stringify(r.data));
  const sellerToken = r.data?.accessToken;
  const sellerId = r.data?.user?.sellerId;

  r = await req('POST', '/auth/login', {
    body: { email: 'seller2@ecommerce.local', password: 'Seller123!' },
  });
  assert('Login SELLER2', r.ok && r.data?.user?.role === 'SELLER');
  const seller2Token = r.data?.accessToken;

  r = await req('POST', '/auth/login', {
    body: { email: 'customer@ecommerce.local', password: 'Customer123!' },
  });
  assert('Login CUSTOMER', r.ok && r.data?.user?.role === 'CUSTOMER');
  const customerToken = r.data?.accessToken;
  const customerRefresh = r.data?.refreshToken;

  // Auth extras
  r = await req('POST', '/auth/refresh', { body: { refreshToken: customerRefresh } });
  assert('POST /auth/refresh', r.ok && !!r.data?.accessToken);
  const customerToken2 = r.data?.accessToken || customerToken;

  r = await req('POST', '/auth/forgot-password', {
    body: { email: 'customer@ecommerce.local' },
  });
  assert('POST /auth/forgot-password', r.ok);

  // Users
  r = await req('GET', '/users/me', { token: customerToken2 });
  assert('GET /users/me', r.ok && r.data?.email);

  r = await req('POST', '/users/me/fcm-token', {
    token: customerToken2,
    body: { token: 'e2e-fcm-token-abcdefghij' },
  });
  assert('POST /users/me/fcm-token', r.ok);

  r = await req('POST', '/users/me/addresses', {
    token: customerToken2,
    body: {
      label: 'Work',
      line1: '456 Office Rd',
      city: 'Giza',
      country: 'EG',
      isDefault: false,
    },
  });
  assert('POST /users/me/addresses', r.ok);

  r = await req('GET', '/users', { token: adminToken });
  assert('GET /users (admin)', r.ok && Array.isArray(r.data) && r.data.length >= 4);

  // Sellers
  r = await req('GET', '/sellers/me', { token: sellerToken });
  assert('GET /sellers/me', r.ok && r.data?.storeName);

  r = await req('GET', '/sellers', { token: adminToken });
  assert('GET /sellers (admin)', r.ok && Array.isArray(r.data));

  // Products
  r = await req('GET', '/products?page=1&limit=10');
  assert(
    'GET /products paginated',
    r.ok && Array.isArray(r.data?.data) && r.data?.meta?.total >= 2,
    JSON.stringify(r.data?.meta),
  );
  let productId = r.data?.data?.[0]?._id;
  let productId2 = r.data?.data?.[1]?._id;

  r = await req('GET', `/products/${productId}`);
  assert('GET /products/:id', r.ok && r.data?._id === productId);

  r = await req('GET', '/products/mine?page=1&limit=10', { token: sellerToken });
  assert('GET /products/mine', r.ok && Array.isArray(r.data?.data));

  r = await req('POST', '/products', {
    token: sellerToken,
    body: {
      title: `E2E Product ${Date.now()}`,
      description: 'created by e2e',
      price: 99,
      stock: 10,
      category: 'test',
    },
  });
  assert('POST /products', r.ok && !!r.data?._id);
  const createdProductId = r.data?._id;

  // Upload image
  const pngPath = path.join(__dirname, 'e2e-sample.png');
  // 1x1 PNG
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  fs.writeFileSync(pngPath, png);
  const form = new FormData();
  form.append('files', new Blob([png], { type: 'image/png' }), 'e2e-sample.png');
  r = await req('POST', `/products/${createdProductId}/images`, {
    token: sellerToken,
    form,
  });
  assert(
    'POST /products/:id/images',
    r.ok && Array.isArray(r.data?.images) && r.data.images.length > 0,
    JSON.stringify(r.data?.images),
  );
  try {
    fs.unlinkSync(pngPath);
  } catch {}

  r = await req('PATCH', `/products/${createdProductId}/stock`, {
    token: sellerToken,
    body: { stock: 15 },
  });
  assert('PATCH /products/:id/stock', r.ok && r.data?.stock === 15);

  // Seller isolation: seller2 cannot edit seller1 product
  r = await req('PATCH', `/products/${createdProductId}`, {
    token: seller2Token,
    body: { title: 'hacked' },
  });
  assert('Seller isolation (403)', r.status === 403);

  // Re-fetch public products for cart (ensure stock)
  r = await req('GET', '/products?page=1&limit=10');
  productId = r.data?.data?.find((p) => p.stock > 0)?._id || productId;
  productId2 =
    r.data?.data?.find((p) => p._id !== productId && p.stock > 0)?._id ||
    productId2;

  // Cart + checkout
  r = await req('DELETE', '/cart', { token: customerToken2 });
  assert('DELETE /cart', r.ok);

  r = await req('POST', '/cart/items', {
    token: customerToken2,
    body: { productId, quantity: 1 },
  });
  assert('POST /cart/items #1', r.ok && r.data?.items?.length >= 1);

  if (productId2) {
    r = await req('POST', '/cart/items', {
      token: customerToken2,
      body: { productId: productId2, quantity: 1 },
    });
    assert('POST /cart/items #2', r.ok);
  } else {
    assert('POST /cart/items #2', true, 'skipped (only one product)');
  }

  r = await req('GET', '/cart', { token: customerToken2 });
  assert('GET /cart', r.ok && r.data?.items?.length >= 1);

  r = await req('POST', '/orders/checkout', {
    token: customerToken2,
    body: {
      paymentMethod: 'ONLINE',
      shippingAddress: {
        line1: '123 Test St',
        city: 'Cairo',
        country: 'EG',
        phone: '01000000000',
      },
    },
  });
  assert(
    'POST /orders/checkout ONLINE',
    r.ok && !!r.data?.order?._id && !!r.data?.payment?._id,
    JSON.stringify(r.data?.message || r.data),
  );
  const orderId = r.data?.order?._id;
  const paymentId = r.data?.payment?._id;

  r = await req('GET', '/orders/me?page=1&limit=10', { token: customerToken2 });
  assert('GET /orders/me', r.ok && Array.isArray(r.data?.data));

  r = await req('GET', '/orders/seller?page=1&limit=10', { token: sellerToken });
  assert('GET /orders/seller', r.ok && Array.isArray(r.data?.data));

  r = await req('GET', '/orders?page=1&limit=10', { token: adminToken });
  assert('GET /orders (admin)', r.ok && Array.isArray(r.data?.data));

  r = await req('GET', `/orders/${orderId}`, { token: customerToken2 });
  assert('GET /orders/:id', r.ok && r.data?._id === orderId);

  r = await req('PATCH', `/orders/${orderId}/items/status`, {
    token: sellerToken,
    body: { status: 'SHIPPED' },
  });
  assert('PATCH /orders/:id/items/status', r.ok, JSON.stringify(r.data?.message || r.data));

  r = await req('PATCH', `/orders/${orderId}/status`, {
    token: adminToken,
    body: { status: 'PROCESSING' },
  });
  assert('PATCH /orders/:id/status (admin)', r.ok);

  // Payments
  r = await req('GET', '/payments/me?page=1&limit=10', { token: customerToken2 });
  assert('GET /payments/me', r.ok && Array.isArray(r.data?.data));

  r = await req('GET', '/payments?page=1&limit=10', { token: adminToken });
  assert('GET /payments (admin)', r.ok && Array.isArray(r.data?.data));

  r = await req('GET', `/payments/${paymentId}`, { token: customerToken2 });
  assert('GET /payments/:id', r.ok);

  // Notifications
  r = await req('GET', '/notifications/me', { token: customerToken2 });
  assert('GET /notifications/me (customer)', r.ok && Array.isArray(r.data));
  const notifId = r.data?.[0]?._id;
  if (notifId) {
    r = await req('PATCH', `/notifications/${notifId}/read`, {
      token: customerToken2,
    });
    assert('PATCH /notifications/:id/read', r.ok);
  } else {
    assert('PATCH /notifications/:id/read', true, 'skipped (no notifications)');
  }

  r = await req('GET', '/notifications/me', { token: sellerToken });
  assert('GET /notifications/me (seller)', r.ok && Array.isArray(r.data));

  // Register pending seller + admin approve
  const email = `e2e.seller.${Date.now()}@ecommerce.local`;
  r = await req('POST', '/auth/register/seller', {
    body: {
      email,
      name: 'E2E Seller',
      password: 'Seller123!',
      storeName: 'E2E Store',
    },
  });
  assert('POST /auth/register/seller', r.ok && r.data?.sellerStatus === 'PENDING');
  const pendingSellerId = r.data?.user?.sellerId;

  r = await req('POST', '/auth/login', {
    body: { email, password: 'Seller123!' },
  });
  assert('Pending seller cannot login', r.status === 401);

  if (pendingSellerId) {
    r = await req('PATCH', `/sellers/${pendingSellerId}/approve`, {
      token: adminToken,
    });
    assert('PATCH /sellers/:id/approve', r.ok && r.data?.status === 'APPROVED');

    r = await req('POST', '/auth/login', {
      body: { email, password: 'Seller123!' },
    });
    assert('Approved seller can login', r.ok);
  }

  // Cleanup soft-delete created product
  r = await req('DELETE', `/products/${createdProductId}`, { token: sellerToken });
  assert('DELETE /products/:id soft', r.ok);

  console.log('\n' + results.join('\n'));
  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
