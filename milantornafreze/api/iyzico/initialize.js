const crypto = require('crypto');

function generateRandomKey() {
  return `${Date.now()}${Math.floor(100000 + Math.random() * 900000)}`;
}

function buildAuthorization(apiKey, secretKey, baseUrl, bodyString, randomKey) {
  const parsed = new URL(baseUrl);
  const basePath = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname.replace(/\/+$/, '') : '';
  const uriPath = `${basePath}/payment/iyzipos/checkoutform/initialize/auth/ecom`;
  const signature = crypto
    .createHmac('sha256', secretKey)
    .update(`${randomKey}${uriPath}${bodyString}`)
    .digest('base64');

  const authString = `apiKey:${apiKey}&randomKey:${randomKey}&signature:${signature}`;
  return `IYZWSv2 ${Buffer.from(authString).toString('base64')}`;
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

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'POST') {
    return res.status(405).json({
      status: 'failure',
      errorMessage: 'Yalnızca POST istekleri kabul edilir.'
    });
  }

  const apiKey = (
    process.env.IYZICO_API_KEY || 'uyk1bvieswQr2g5nPSzLsPV8isS5mEDs'
  ).trim();
  const secretKey = (
    process.env.IYZICO_SECRET_KEY || 'xC1WB3EcQFgWAyDqXo7KMlN694chlpZ5'
  ).trim();
  const baseUrl = (
    process.env.IYZICO_BASE_URL ||
    process.env.IYZICO_URI ||
    'https://api.iyzipay.com'
  )
    .trim()
    .replace(/\/+$/, '');

  if (!apiKey || !secretKey) {
    return res.status(500).json({
      status: 'failure',
      errorMessage: 'IYZICO_API_KEY veya IYZICO_SECRET_KEY ortam değişkenleri eksik.'
    });
  }

  try {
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
    const protocol = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const fallbackHost = host || 'milan-torna-freze-store.vercel.app';
const rawCallbackUrl =
  typeof parsedBody.callbackUrl === 'string' ? parsedBody.callbackUrl.trim() : '';
const callbackUrl =
  rawCallbackUrl.startsWith('https://') || rawCallbackUrl.startsWith('http://')
    ? rawCallbackUrl
    : `https://${fallbackHost}/api/iyzico/callback`;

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
        id: String(parsedBody.buyer?.id || 'BY-MTF-001'),
        name: String(parsedBody.buyer?.name || 'Müşteri'),
        surname: String(parsedBody.buyer?.surname || 'Kurumsal'),
        gsmNumber: String(parsedBody.buyer?.gsmNumber || '+905324108590'),
        email: String(parsedBody.buyer?.email || 'siparis@milantornafreze.com'),
        identityNumber: String(parsedBody.buyer?.identityNumber || '11111111111'),
        lastLoginDate: '2026-11-30 01:50:00',
        registrationDate: '2026-11-01 10:00:00',
        registrationAddress: String(
          parsedBody.buyer?.registrationAddress ||
            'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul'
        ),
        ip: String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '85.105.0.1')
          .split(',')[0]
          .trim(),
        city: String(parsedBody.buyer?.city || 'Istanbul'),
        country: String(parsedBody.buyer?.country || 'Turkey'),
        zipCode: String(parsedBody.buyer?.zipCode || '34490')
      },
      shippingAddress: {
        contactName: String(parsedBody.shippingAddress?.contactName || 'MİLAN TORNA FREZE PARÇALARI'),
        city: String(parsedBody.shippingAddress?.city || 'Istanbul'),
        country: String(parsedBody.shippingAddress?.country || 'Turkey'),
        address: String(
          parsedBody.shippingAddress?.address ||
            'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul'
        ),
        zipCode: String(parsedBody.shippingAddress?.zipCode || '34490')
      },
      billingAddress: {
        contactName: String(parsedBody.billingAddress?.contactName || 'MİLAN TORNA FREZE PARÇALARI'),
        city: String(parsedBody.billingAddress?.city || 'Istanbul'),
        country: String(parsedBody.billingAddress?.country || 'Turkey'),
        address: String(
          parsedBody.billingAddress?.address ||
            'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul'
        ),
        zipCode: String(parsedBody.billingAddress?.zipCode || '34490')
      },
      basketItems: normalizeBasketItems(parsedBody.basketItems, paidPrice)
    };

    const randomKey = generateRandomKey();
    const bodyString = JSON.stringify(requestPayload);
    const authorization = buildAuthorization(apiKey, secretKey, baseUrl, bodyString, randomKey);

    const response = await fetch(
      `${baseUrl}/payment/iyzipos/checkoutform/initialize/auth/ecom`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authorization,
          'x-iyzi-rnd': randomKey
        },
        body: bodyString
      }
    );

    const rawText = await response.text();
    let jsonData;
    try {
      jsonData = JSON.parse(rawText);
    } catch (_) {
      jsonData = {
        status: 'failure',
        errorMessage: 'iyzico servisinden geçersiz yanıt formatı alındı.',
        rawResponse: rawText.slice(0, 300)
      };
    }

    return res.status(response.ok ? 200 : 400).json(jsonData);
  } catch (err) {
    return res.status(500).json({
      status: 'failure',
      errorMessage: err && err.message ? err.message : 'Sunucu fonksiyon hatası.'
    });
  }
};
