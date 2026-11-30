const crypto = require('crypto');
const https = require('https');

function generateRandomKey() {
  return `${Date.now()}${Math.floor(100000 + Math.random() * 900000)}`; }  function buildAuthorization(apiKey, secretKey, uriPath, bodyString, randomKey) { const signature = crypto .createHmac('sha256', secretKey) .update(`${randomKey}${uriPath}${bodyString}`)
    .digest('base64');

  const authString = `apiKey:${apiKey}&randomKey:${randomKey}&signature:${signature}`; return `IYZWSv2 ${Buffer.from(authString).toString('base64')}`;
}

function resolveIyzipayHost(rawEnvValue) {
  const cleaned = String(rawEnvValue || '')
    .replace(/[\[\]"'`]/g, '')
    .trim();

  if (!cleaned) {
    return 'api.iyzipay.com';
  }

  try {
    const withProtocol = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
    const parsed = new URL(withProtocol);
    return parsed.hostname || 'api.iyzipay.com';
  } catch (_) {
    const hostOnly = cleaned
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      .split(':')[0]
      .trim();
    return hostOnly || 'api.iyzipay.com';
  }
}

function maskKey(val) {
  const s = String(val || '');
  if (s.length <= 8) return `len:${s.length}`;
  return `${s.slice(0, 4)}...${s.slice(-4)} (len:${s.length})`;
}

function normalizeBasketItems(items, fallbackPrice) {
  if (!Array.isArray(items) || items.length === 0) {
    return [
      {
        id: 'CNC-PARCA-01',
        name: 'CNC Torna & Freze Kesici Takım Parçası',
        category1: 'Talaşlı İmalat',
        category2: 'CNC Takım & Parçalar',
        itemType: 'PHYSICAL',
        price: fallbackPrice
      }
    ];
  }

  return items.map((item, idx) => ({
    id: String(item.id || `CNC-PARCA-0${idx + 1}`),
    name: String(item.name || 'CNC Torna & Freze Kesici Takım Parçası'),
    category1: String(item.category1 || 'Talaşlı İmalat'),
    category2: String(item.category2 || 'CNC Takım & Parçalar'),
    itemType: String(item.itemType || 'PHYSICAL'),
    price: String(item.price || fallbackPrice)
  }));
}

function postJson(hostname, path, headers, bodyString) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname,
        port: 443,
        path,
        method: 'POST',
        headers: {
          ...headers,
          'Content-Length': Buffer.byteLength(bodyString)
        }
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve({ statusCode: res.statusCode || 500, body: data });
        });
      }
    );

    req.on('error', (err) => reject(err));
    req.setTimeout(15000, () => {
      req.destroy(new Error('iyzico bağlantı zaman aşımı (15s).'));
    });
    req.write(bodyString);
    req.end();
  });
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'POST') {
    return res.status(405).json({
      status: 'failure',
      errorMessage: 'Yalnızca POST istekleri kabul edilir.'
    });
  }

  try {
    const apiKey = String(
      process.env.IYZICO_API_KEY || 'uyk1bvieswQr2g5nPSzLsPV8isS5mEDs'
    ).trim();
    const secretKey = String(
      process.env.IYZICO_SECRET_KEY || 'xC1WB3EcQFgWAyDqXo7KMlN694chlpZ5'
    ).trim();
    const cleanHost = resolveIyzipayHost(
      process.env.IYZICO_BASE_URL || process.env.IYZICO_URI || 'https://api.iyzipay.com'
    );

    let parsedBody = req.body;
    if (typeof parsedBody === 'string') {
      parsedBody = parsedBody ? JSON.parse(parsedBody) : {};
    }
    if (!parsedBody || typeof parsedBody !== 'object') {
      parsedBody = {};
    }

    const price = String(parsedBody.price || '100.00');
    const paidPrice = String(parsedBody.paidPrice || price);
    const basketId = String(parsedBody.basketId || `MTF-${Date.now()}`);
    const callbackUrl = 'https://milan-torna-freze-store.vercel.app/api/iyzico/callback';
    const uriPath = '/payment/iyzipos/checkoutform/initialize/auth/ecom';

    const requestPayload = {
      locale: 'tr',
      conversationId: `CONV-${Date.now()}`,
      price,
      paidPrice,
      currency: 'TRY',
      basketId,
      paymentGroup: 'PRODUCT',
      callbackUrl,
      enabledInstallments: [1, 2, 3, 6, 9, 12],
      buyer: {
        id: String((parsedBody.buyer && parsedBody.buyer.id) || 'BY-MTF-001'),
        name: String((parsedBody.buyer && parsedBody.buyer.name) || 'Müşteri'),
        surname: String((parsedBody.buyer && parsedBody.buyer.surname) || 'Kurumsal'),
        gsmNumber: String((parsedBody.buyer && parsedBody.buyer.gsmNumber) || '+905324108590'),
        email: String((parsedBody.buyer && parsedBody.buyer.
