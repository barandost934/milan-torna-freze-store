const crypto = require('crypto');
const https = require('https');

function generateRandomKey() {
  return `${Date.now()}${Math.floor(100000 + Math.random() * 900000)}`;
}

function buildAuthorization(apiKey, secretKey, uriPath, bodyString, randomKey) {
  const payloadToSign = `${randomKey}${uriPath}${bodyString}`;
  const signature = crypto
    .createHmac('sha256', secretKey)
    .update(payloadToSign, 'utf8')
    .digest('hex');

  const authString = `apiKey:${apiKey}&randomKey:${randomKey}&signature:${signature}`;
  return {
    authorization: `IYZWSv2 ${Buffer.from(authString, 'utf8').toString('base64')}`,
    signPreview: `${payloadToSign.slice(0, 36)}...${payloadToSign.slice(-24)}`,
    signLength: payloadToSign.length
  };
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
      currency: 'USD',
      basketId,
      paymentGroup: 'PRODUCT',
      callbackUrl,
      enabledInstallments: [1, 2, 3, 6, 9, 12],
      buyer: {
        id: String((parsedBody.buyer && parsedBody.buyer.id) || 'BY-MTF-001'),
        name: String((parsedBody.buyer && parsedBody.buyer.name) || 'Müşteri'),
        surname: String((parsedBody.buyer && parsedBody.buyer.surname) || 'Kurumsal'),
        gsmNumber: String((parsedBody.buyer && parsedBody.buyer.gsmNumber) || '+905324108590'),
        email: String((parsedBody.buyer && parsedBody.buyer.email) || 'siparis@milantornafreze.com'),
        identityNumber: String((parsedBody.buyer && parsedBody.buyer.identityNumber) || '11111111111'),
        lastLoginDate: '2026-11-30 01:50:00',
        registrationDate: '2026-11-01 10:00:00',
        registrationAddress: String(
          (parsedBody.buyer && parsedBody.buyer.registrationAddress) ||
            'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul'
        ),
        ip: String(
          (req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip'])) ||
            '85.105.0.1'
        )
          .split(',')[0]
          .trim(),
        city: String((parsedBody.buyer && parsedBody.buyer.city) || 'Istanbul'),
        country: String((parsedBody.buyer && parsedBody.buyer.country) || 'Turkey'),
        zipCode: String((parsedBody.buyer && parsedBody.buyer.zipCode) || '34490')
      },
      shippingAddress: {
        contactName: String(
          (parsedBody.shippingAddress && parsedBody.shippingAddress.contactName) ||
            'MİLAN TORNA FREZE PARÇALARI'
        ),
        city: String((parsedBody.shippingAddress && parsedBody.shippingAddress.city) || 'Istanbul'),
        country: String((parsedBody.shippingAddress && parsedBody.shippingAddress.country) || 'Turkey'),
        address: String(
          (parsedBody.shippingAddress && parsedBody.shippingAddress.address) ||
            'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul'
        ),
        zipCode: String((parsedBody.shippingAddress && parsedBody.shippingAddress.zipCode) || '34490')
      },
      billingAddress: {
        contactName: String(
          (parsedBody.billingAddress && parsedBody.billingAddress.contactName) ||
            'MİLAN TORNA FREZE PARÇALARI'
        ),
        city: String((parsedBody.billingAddress && parsedBody.billingAddress.city) || 'Istanbul'),
        country: String((parsedBody.billingAddress && parsedBody.billingAddress.country) || 'Turkey'),
        address: String(
          (parsedBody.billingAddress && parsedBody.billingAddress.address) ||
            'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul'
        ),
        zipCode: String((parsedBody.billingAddress && parsedBody.billingAddress.zipCode) || '34490')
      },
      basketItems: normalizeBasketItems(parsedBody.basketItems, paidPrice)
    };

    const randomKey = generateRandomKey();
    const bodyString = JSON.stringify(requestPayload);
    const { authorization, signPreview, signLength } = buildAuthorization(
      apiKey,
      secretKey,
      uriPath,
      bodyString,
      randomKey
    );

    const apiRes = await postJson(
      cleanHost,
      uriPath,
      {
        'Content-Type': 'application/json',
        Authorization: authorization,
        'x-iyzi-rnd': randomKey
      },
      bodyString
    );

    let jsonData;
    try {
      jsonData = JSON.parse(apiRes.body);
    } catch (_) {
      jsonData = {
        status: 'failure',
        errorMessage: 'iyzico servisinden geçersiz yanıt formatı alındı.',
        rawResponse: apiRes.body.slice(0, 300)
      };
    }

    if (jsonData && jsonData.status === 'failure') {
      jsonData.sentCallbackUrl = callbackUrl;
      jsonData.debug = {
        host: cleanHost,
        uriPath,
        apiKeyCheck: maskKey(apiKey),
        secretKeyCheck: maskKey(secretKey),
        signLength,
        signPreview
      };
    }

    return res.status(apiRes.statusCode >= 200 && apiRes.statusCode < 300 ? 200 : 400).json(jsonData);
  } catch (err) {
    return res.status(500).json({
      status: 'failure',
      errorMessage: err && err.message ? err.message : 'Sunucu fonksiyon hatası.'
    });
  }
};
