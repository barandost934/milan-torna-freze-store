const crypto = require('crypto');

function generateIyzipayAuthorization(apiKey, secretKey, uri, bodyString) {
  const randomKey = `${Date.now()}${Math.floor(Math.random() * 1000000)}`;
  const pathMatch = uri.match(/^https?:\/\/[^/]+(\/.*)?$/);
  const basePath = pathMatch && pathMatch[1] && pathMatch[1] !== '/' ? pathMatch[1] : '';
  const endpointPath = `${basePath}/payment/iyzipos/checkoutform/initialize/auth/ecom`;
  const payload = `${randomKey}${endpointPath}${bodyString}`;
  const signature = crypto
    .createHmac('sha256', secretKey)
    .update(payload)
    .digest('base64');

  const authorizationParams = [
    `apiKey:${apiKey}`,
    `randomKey:${randomKey}`,
    `signature:${signature}`
  ].join('&');

  return `IYZWSv2 ${Buffer.from(authorizationParams).toString('base64')}`;
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'POST') {
    return res.status(405).json({
      status: 'failure',
      errorMessage: 'Yalnızca POST istekleri kabul edilir.'
    });
  }

  const apiKey = process.env.IYZICO_API_KEY;
  const secretKey = process.env.IYZICO_SECRET_KEY;
  const baseUrl = (process.env.IYZICO_BASE_URL || 'https://api.iyzipay.com').replace(/\/+$/, '');

  if (!apiKey || !secretKey) {
    return res.status(500).json({
      status: 'failure',
      errorMessage: 'Vercel Environment Variables üzerinde IYZICO_API_KEY veya IYZICO_SECRET_KEY tanımlı değil.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const price = String(body.price || '100.00');
    const paidPrice = String(body.paidPrice || price);
    const basketId = String(body.basketId || `MTF-${Date.now()}`);
    const protocol = req.headers['x-forwarded-proto'] || 'https';
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const callbackUrl = body.callbackUrl || `${protocol}://${host}/api/iyzico/callback`;

    const payloadObj = {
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
        id: body.buyer?.id || 'BY-MTF-001',
        name: body.buyer?.name || 'Müşteri',
        surname: body.buyer?.surname || 'Kurumsal',
        gsmNumber: body.buyer?.gsmNumber || '+905324108590',
        email: body.buyer?.email || 'siparis@milantornafreze.com',
        identityNumber: body.buyer?.identityNumber || '11111111111',
        lastLoginDate: '2026-11-30 01:30:00',
        registrationDate: '2026-11-01 10:00:00',
        registrationAddress:
          body.buyer?.registrationAddress ||
          'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul',
        ip: String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '85.105.0.1')
          .split(',')[0]
          .trim(),
        city: body.buyer?.city || 'Istanbul',
        country: body.buyer?.country || 'Turkey',
        zipCode: body.buyer?.zipCode || '34490'
      },
      shippingAddress: {
        contactName: body.shippingAddress?.contactName || 'MİLAN TORNA FREZE PARÇALARI',
        city: body.shippingAddress?.city || 'Istanbul',
        country: body.shippingAddress?.country || 'Turkey',
        address:
          body.shippingAddress?.address ||
          'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul',
        zipCode: body.shippingAddress?.zipCode || '34490'
      },
      billingAddress: {
        contactName: body.billingAddress?.contactName || 'MİLAN TORNA FREZE PARÇALARI',
        city: body.billingAddress?.city || 'Istanbul',
        country: body.billingAddress?.country || 'Turkey',
        address:
          body.billingAddress?.address ||
          'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul',
        zipCode: body.billingAddress?.zipCode || '34490'
      },
      basketItems:
        Array.isArray(body.basketItems) && body.basketItems.length > 0
          ? body.basketItems
          : [
              {
                id: 'CNC-PARCA-01',
                name: 'CNC Torna & Freze Kesici Takım Parçası',
                category1: 'Talaşlı İmalat',
                category2: 'CNC Takım & Parçalar',
                itemType: 'PHYSICAL',
                price: paidPrice
              }
            ]
    };

    const bodyString = JSON.stringify(payloadObj);
    const authorization = generateIyzipayAuthorization(apiKey, secretKey, baseUrl, bodyString);

    const iyziResponse = await fetch(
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

    const data = await iyziResponse.json();
    return res.status(iyziResponse.ok ? 200 : 400).json(data);
  } catch (error) {
    return res.status(500).json({
      status: 'failure',
      errorMessage: error.message || 'Sunucu içi beklenmeyen hata oluştu.'
    });
  }
};
