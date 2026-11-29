const crypto = require('crypto');

function buildAuthorization(apiKey, secretKey, baseUrl, bodyString) {
  const randomKey = `${Date.now()}${Math.floor(Math.random() * 1000000)}`;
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

function cleanUsdPrice(rawVal) {
  const str = String(rawVal || '100.00').replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const num = parseFloat(str);
  if (!Number.isFinite(num) || num <= 0) {
    return '100.00';
  }
  return num.toFixed(2);
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'POST') {
    return res.status(405).json({
      status: 'failure',
      errorMessage: 'Yalnızca POST istekleri kabul edilir.'
    });
  }

  const apiKey = (process.env.IYZICO_API_KEY || '').trim();
  const secretKey = (process.env.IYZICO_SECRET_KEY || '').trim();
  const baseUrl = (process.env.IYZICO_BASE_URL || 'https://api.iyzipay.com').trim().replace(/\/+$/, '');

  if (!apiKey || !secretKey) {
    return res.status(500).json({
      status: 'failure',
      errorMessage: 'Vercel Environment Variables üzerinde IYZICO_API_KEY veya IYZICO_SECRET_KEY eksik.'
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

    const amount = cleanUsdPrice(parsedBody.paidPrice || parsedBody.price || '100.00');
    const basketId = String(parsedBody.basketId || `MTF-${Date.now()}`);
    const protocol = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const callbackUrl = parsedBody.callbackUrl || `${protocol}://${host}/api/iyzico/callback`;

    const customer = parsedBody.customer || {};
    const buyerObj = parsedBody.buyer || {};

    const requestPayload = {
      locale: 'tr',
      conversationId: `CONV-${Date.now()}`,
      price: amount,
      paidPrice: amount,
      currency: 'USD',
      basketId,
      paymentGroup: 'PRODUCT',
      callbackUrl,
      enabledInstallments: [1, 2, 3, 6, 9, 12],
      buyer: {
        id: String(buyerObj.id || 'BY-MTF-001'),
        name: String(buyerObj.name || customer.company || 'Müşteri'),
        surname: String(buyerObj.surname || 'Kurumsal'),
        gsmNumber: String(buyerObj.gsmNumber || customer.phone || '+905324108590'),
        email: String(buyerObj.email || customer.email || 'siparis@milantornafreze.com'),
        identityNumber: String(buyerObj.identityNumber || customer.taxId || '11111111111'),
        lastLoginDate: '2026-11-30 02:20:00',
        registrationDate: '2026-11-01 10:00:00',
        registrationAddress: String(
          buyerObj.registrationAddress ||
            customer.address ||
            'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul'
        ),
        ip: String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '85.105.0.1')
          .split(',')[0]
          .trim(),
        city: String(buyerObj.city || 'Istanbul'),
        country: String(buyerObj.country || 'Turkey'),
        zipCode: String(buyerObj.zipCode || '34490')
      },
      shippingAddress: {
        contactName: String(
          parsedBody.shippingAddress?.contactName || customer.company || 'MİLAN TORNA FREZE PARÇALARI'
        ),
        city: String(parsedBody.shippingAddress?.city || 'Istanbul'),
        country: String(parsedBody.shippingAddress?.country || 'Turkey'),
        address: String(
          parsedBody.shippingAddress?.address ||
            customer.address ||
            'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul'
        ),
        zipCode: String(parsedBody.shippingAddress?.zipCode || '34490')
      },
      billingAddress: {
        contactName: String(
          parsedBody.billingAddress?.contactName || customer.company || 'MİLAN TORNA FREZE PARÇALARI'
        ),
        city: String(parsedBody.billingAddress?.city || 'Istanbul'),
        country: String(parsedBody.billingAddress?.country || 'Turkey'),
        address: String(
          parsedBody.billingAddress?.address ||
            customer.address ||
            'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul'
        ),
        zipCode: String(parsedBody.billingAddress?.zipCode || '34490')
      },
      basketItems:
        Array.isArray(parsedBody.basketItems) && parsedBody.basketItems.length > 0
          ? parsedBody.basketItems
          : [
              {
                id: 'CNC-PARCA-01',
                name: 'CNC Torna & Freze Kesici Takım Parçası',
                category1: 'Talaşlı İmalat',
                category2: 'CNC Takım & Parçalar',
                itemType: 'PHYSICAL',
                price: amount
              }
            ]
    };

    const bodyString = JSON.stringify(requestPayload);
    const authorization = buildAuthorization(apiKey, secretKey, baseUrl, bodyString);

    const response = await fetch(
      `${baseUrl}/payment/iyzipos/checkoutform/initialize/auth/ecom`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authorization,
          'x-iyzi-rnd': `${Date.now()}${Math.floor(Math.random() * 1000000)}`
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
