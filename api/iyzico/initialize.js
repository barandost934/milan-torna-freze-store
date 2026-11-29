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

function cleanPhone(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.startsWith('90') && digits.length >= 12) {
    return `+${digits.slice(0, 12)}`;
  }
  if (digits.startsWith('0') && digits.length >= 11) {
    return `+9${digits.slice(0, 11)}`;
  }
  if (digits.length >= 10) {
    return `+90${digits.slice(-10)}`;
  }
  return '+905324108590';
}

function cleanIdentityNumber(rawId) {
  const digits = String(rawId || '').replace(/\D/g, '');
  return digits.length === 11 ? digits : '11111111111';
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
    return res.status(400).json({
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
    const fullCompanyName = String(buyerObj.name || customer.company || 'Müşteri').trim() || 'Müşteri';
    const nameParts = fullCompanyName.split(/\s+/);
    const firstName = nameParts[0] || 'Müşteri';
    const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : 'Kurumsal';
    const addressText =
      String(
        buyerObj.registrationAddress ||
          customer.address ||
          'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul'
      ).trim() || 'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul';

    const clientIpRaw = String(
      req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '85.105.0.1'
    )
      .split(',')[0]
      .trim();
    const clientIp = clientIpRaw.includes(':') ? '85.105.0.1' : clientIpRaw;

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
        name: firstName,
        surname: lastName,
        gsmNumber: cleanPhone(buyerObj.gsmNumber || customer.phone),
        email: String(buyerObj.email || customer.email || 'siparis@milantornafreze.com').trim(),
        identityNumber: cleanIdentityNumber(buyerObj.identityNumber || customer.taxId),
        lastLoginDate: '2026-11-30 02:30:00',
        registrationDate: '2026-11-01 10:00:00',
        registrationAddress: addressText,
        ip: clientIp,
        city: String(buyerObj.city || 'Istanbul'),
        country: String(buyerObj.country || 'Turkey'),
        zipCode: String(buyerObj.zipCode || '34490')
      },
      shippingAddress: {
        contactName: fullCompanyName,
        city: String(parsedBody.shippingAddress?.city || 'Istanbul'),
        country: String(parsedBody.shippingAddress?.country || 'Turkey'),
        address: String(parsedBody.shippingAddress?.address || addressText),
        zipCode: String(parsedBody.shippingAddress?.zipCode || '34490')
      },
      billingAddress: {
        contactName: fullCompanyName,
        city: String(parsedBody.billingAddress?.city || 'Istanbul'),
        country: String(parsedBody.billingAddress?.country || 'Turkey'),
        address: String(parsedBody.billingAddress?.address || addressText),
        zipCode: String(parsedBody.billingAddress?.zipCode || '34490')
      },
      basketItems:
        Array.isArray(parsedBody.basketItems) && parsedBody.basketItems.length > 0
          ? parsedBody.basketItems.map((item, idx) => ({
              id: String(item.productId || item.id || `CNC-PARCA-0${idx + 1}`),
              name: String(item.name || item.variant || 'CNC Torna & Freze Kesici Takım Parçası'),
              category1: 'Talaşlı İmalat',
              category2: 'CNC Takım & Parçalar',
              itemType: 'PHYSICAL',
              price: amount
            }))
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

    return res.status(200).json(jsonData);
  } catch (err) {
    return res.status(200).json({
      status: 'failure',
      errorMessage: err && err.message ? err.message : 'Sunucu fonksiyon hatası.'
    });
  }
};
