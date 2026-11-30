const express = require('express');
const path = require('path');
const Iyzipay = require('iyzipay');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const iyzipay = new Iyzipay({
  apiKey: process.env.IYZICO_API_KEY || 'uyk1bvieswQr2g5nPSzLsPV8isS5mEDs',
  secretKey: process.env.IYZICO_SECRET_KEY || 'xC1WB3EcQFgWAyDqXo7KMlN694chlpZ5',
  uri: process.env.IYZICO_URI || 'https://api.iyzipay.com'
});

const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir));

app.get('/api/health', (req, res) => {
  res.status(200).json({ ok: true, service: 'milan-torna-freze-store' });
});

app.post('/api/iyzico/initialize', (req, res) => {
  const {
    price = '10.00',
    paidPrice = '10.00',
    currency = 'USD',
    basketId = 'B-MILAN-001',
    callbackUrl = `${req.protocol}://${req.get('host')}/api/iyzico/callback`,
    buyer = {},
    shippingAddress = {},
    billingAddress = {},
    basketItems = []
  } = req.body || {};

  const request = {
    locale: Iyzipay.LOCALE.TR,
    conversationId: `CONV-${Date.now()}`,
    price: String(price),
    paidPrice: String(paidPrice),
    currency: currency === 'USD' ? Iyzipay.CURRENCY.USD : (req.body.currency || 'USD'),
    basketId: String(basketId),
    paymentGroup: Iyzipay.PAYMENT_GROUP.PRODUCT,
    callbackUrl,
    enabledInstallments: [1, 2, 3, 6, 9],
    buyer: {
      id: buyer.id || 'BY-001',
      name: buyer.name || 'Musteri',
      surname: buyer.surname || 'Ad',
      gsmNumber: buyer.gsmNumber || '+905000000000',
      email: buyer.email || 'siparis@milantornafreze.com',
      identityNumber: buyer.identityNumber || '11111111111',
      lastLoginDate: buyer.lastLoginDate || '2026-11-30 03:00:00',
      registrationDate: buyer.registrationDate || '2026-01-01 03:00:00',
      registrationAddress: buyer.registrationAddress || 'Organize Sanayi Bolgesi',
      ip: req.ip || buyer.ip || '127.0.0.1',
      city: buyer.city || 'Sakarya',
      country: buyer.country || 'Turkey',
      zipCode: buyer.zipCode || '54000'
    },
    shippingAddress: {
      contactName: shippingAddress.contactName || 'Musteri Ad',
      city: shippingAddress.city || 'Sakarya',
      country: shippingAddress.country || 'Turkey',
      address: shippingAddress.address || 'Organize Sanayi Bolgesi',
      zipCode: shippingAddress.zipCode || '54000'
    },
    billingAddress: {
      contactName: billingAddress.contactName || 'Musteri Ad',
      city: billingAddress.city || 'Sakarya',
      country: billingAddress.country || 'Turkey',
      address: billingAddress.address || 'Organize Sanayi Bolgesi',
      zipCode: billingAddress.zipCode || '54000'
    },
    basketItems:
      Array.isArray(basketItems) && basketItems.length > 0
        ? basketItems
        : [
            {
              id: 'ITEM-001',
              name: 'Torna Freze Parcasi',
              category1: 'Endustriyel Parca',
              category2: 'Torna Freze',
              itemType: Iyzipay.BASKET_ITEM_TYPE.PHYSICAL,
              price: String(paidPrice)
            }
          ]
  };

  iyzipay.checkoutFormInitialize.create(request, (err, result) => {
    if (err) {
      return res.status(500).json({ status: 'failure', errorMessage: err.message || 'iyzico init error' });
    }
    return res.status(200).json(result);
  });
});

app.post('/api/iyzico/callback', (req, res) => {
  const { token } = req.body || {};
  if (!token) {
    return res.status(400).json({ status: 'failure', errorMessage: 'Token eksik' });
  }

  iyzipay.checkoutForm.retrieve(
    {
      locale: Iyzipay.LOCALE.TR,
      conversationId: `CB-${Date.now()}`,
      token
    },
    (err, result) => {
      if (err) {
        return res.status(500).json({ status: 'failure', errorMessage: err.message || 'Callback error' });
      }
      return res.status(200).json(result);
    }
  );
});

app.get('*', (req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'), (err) => {
    if (err) {
      res.status(200).send('MİLAN TORNA FREZE PARÇALARI mağazası yayında.');
    }
  });
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

module.exports = app;
