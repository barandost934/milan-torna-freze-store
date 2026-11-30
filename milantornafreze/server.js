const express = require('express');
const path = require('path');
const Iyzipay = require('iyzipay');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

const iyzipay = new Iyzipay({
  apiKey: process.env.IYZICO_API_KEY,'uyk1bvieswQr2g5nPSzLsPV8isS5mEDs'
  secretKey: process.env.IYZICO_SECRET_KEY,'xC1WB3EcQFgWAyDqXo7KMlN694chlpZ5'
  uri: process.env.IYZICO_BASE_URL || 'https://api.iyzipay.com'
});

app.post('/api/iyzico/initialize', (req, res) => {
  const {
    price = '100.00',
    paidPrice = '100.00',
    basketId = `MTF-${Date.now()}`,
    callbackUrl,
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
    currency: Iyzipay.CURRENCY.USD,
    basketId: String(basketId),
    paymentGroup: Iyzipay.PAYMENT_GROUP.PRODUCT,
    callbackUrl:
      callbackUrl ||
      `${req.protocol}://${req.get('host')}/api/iyzico/callback`,
    enabledInstallments: [1, 2, 3, 6, 9, 12],
    buyer: {
      id: buyer.id || 'BY-MTF-001',
      name: buyer.name || 'Müşteri',
      surname: buyer.surname || 'Kurumsal',
      gsmNumber: buyer.gsmNumber || '+905324108590',
      email: buyer.email || 'siparis@milantornafreze.com',
      identityNumber: buyer.identityNumber || '11111111111',
      lastLoginDate: '2026-11-30 01:30:00',
      registrationDate: '2026-11-01 10:00:00',
      registrationAddress:
        buyer.registrationAddress ||
        'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul',
      ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1',
      city: buyer.city || 'Istanbul',
      country: buyer.country || 'Turkey',
      zipCode: buyer.zipCode || '34490'
    },
    shippingAddress: {
      contactName: shippingAddress.contactName || 'MİLAN TORNA FREZE PARÇALARI',
      city: shippingAddress.city || 'Istanbul',
      country: shippingAddress.country || 'Turkey',
      address:
        shippingAddress.address ||
        'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul',
      zipCode: shippingAddress.zipCode || '34490'
    },
    billingAddress: {
      contactName: billingAddress.contactName || 'MİLAN TORNA FREZE PARÇALARI',
      city: billingAddress.city || 'Istanbul',
      country: billingAddress.country || 'Turkey',
      address:
        billingAddress.address ||
        'İkitelli OSB Metal İş Sanayi Sitesi, 14. Blok No: 42 Başakşehir / İstanbul',
      zipCode: billingAddress.zipCode || '34490'
    },
    basketItems:
      basketItems.length > 0
        ? basketItems
        : [
            {
              id: 'CNC-PARCA-01',
              name: 'CNC Torna & Freze Kesici Takım Parçası',
              category1: 'Talaşlı İmalat',
              category2: 'CNC Takım & Parçalar',
              itemType: Iyzipay.BASKET_ITEM_TYPE.PHYSICAL,
              price: String(paidPrice)
            }
          ]
  };

  iyzipay.checkoutFormInitialize.create(request, (err, result) => {
    if (err) {
      return res.status(500).json({
        status: 'failure',
        errorMessage: err.message || 'iyzico bağlantı hatası oluştu.'
      });
    }
    return res.status(200).json(result);
  });
});

app.post('/api/iyzico/callback', (req, res) => {
  const { token } = req.body || {};

  if (!token) {
    return res.status(400).send('Eksik ödeme token bilgisi.');
  }

  iyzipay.checkoutForm.retrieve(
    {
      locale: Iyzipay.LOCALE.TR,
      token
    },
    (err, result) => {
      if (err) {
        return res.status(500).send(`Ödeme doğrulama hatası: ${err.message}`);
      }
      if (result.paymentStatus === 'SUCCESS') {
        return res.redirect('/?payment=success');
      }
      return res.redirect('/?payment=failed');
    }
  );
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Sunucu ${PORT} portunda çalışıyor.`);
});if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Sunucu ${PORT} portunda çalışıyor.`);
  });
}

module.exports = app;
