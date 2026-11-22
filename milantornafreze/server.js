require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || 'https://milantornafreze.com';
const VAT_RATE = 0.20;
const FREE_SHIPPING_THRESHOLD = 250.00;
const SHIPPING_COST = 15.00;

const CATALOG_PRICES_USD = {
  1: { sku: 'MLN-TRN-104', name: 'CNMG 120408 Karbür Torna Elması (10\'lu Kutu)', price: 111.00 },
  2: { sku: 'MLN-FRZ-208', name: '4 Ağızlı Karbür Parmak Freze HRC65', price: 144.00 },
  3: { sku: 'MLN-TUT-312', name: 'BT40 ER32-70 CNC Takım Tutucu', price: 408.00 },
  4: { sku: 'MLN-PNS-345', name: 'ER32 Hassas Pens Seti (18 Parça Ahşap Kutulu)', price: 870.00 },
  5: { sku: 'MLN-FRZ-240', name: 'Ø63mm Tarama Kafası + 10 Adet APMT1604 Uç', price: 672.00 },
  6: { sku: 'MLN-OLC-410', name: 'Dijital Kumpas 0-150mm IP67 Su & Yağ Korumalı', price: 534.00 },
  7: { sku: 'MLN-TRN-152', name: 'MCLNR 2525 M12 Dış Çap Torna Katarı', price: 252.00 },
  8: { sku: 'MLN-YDK-501', name: 'Hidrolik Hassas Taşlanmış CNC Mengene 150mm', price: 2940.00 },
  9: { sku: 'MLN-TRN-188', name: 'WNMG 080408 Çift Taraflı Karbür Elmas (10 Adet)', price: 129.00 },
  10: { sku: 'MLN-YDK-519', name: 'BT40 Çektirme Civatası (Pull Stud) 45° Mazak/Fanuc', price: 57.00 }
};

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin: process.env.NODE_ENV === 'production' ? ALLOWED_ORIGIN : true,
  methods: ['GET', 'POST']
}));
app.use(express.json({ limit: '100kb' }));

app.use((req, res, next) => {
  if (process.env.NODE_ENV === 'production' && req.headers['x-forwarded-proto'] !== 'https') {
    return res.redirect(301, `https://${req.hostname}${req.originalUrl}`);
  }
  next();
});

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'milan-torna-freze-backend',
    currency: 'USD',
    timestamp: new Date().toISOString()
  });
});

app.post('/api/checkout/prepare', (req, res) => {
  try {
    const { items, customer } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Sepet boş olamaz.' });
    }
    if (!customer || !customer.company || !customer.taxId) {
      return res.status(400).json({ error: 'Firma/Müşteri adı ve Vergi/TC Kimlik No zorunludur.' });
    }

    let subtotal = 0;
    const verifiedItems = [];

    for (const rawItem of items) {
      const productId = Number(rawItem.productId);
      const quantity = Math.floor(Number(rawItem.quantity));
      const catalogItem = CATALOG_PRICES_USD[productId];

      if (!catalogItem || !Number.isFinite(quantity) || quantity <= 0 || quantity > 10000) {
        return res.status(400).json({ error: `Geçersiz ürün veya adet: ID ${rawItem.productId}` });
      }

      const lineTotal = Number((catalogItem.price * quantity).toFixed(2));
      subtotal = Number((subtotal + lineTotal).toFixed(2));

      verifiedItems.push({
        productId,
        sku: catalogItem.sku,
        name: catalogItem.name,
        variant: String(rawItem.variant || 'Standart'),
        quantity,
        unitPriceUsd: catalogItem.price,
        lineTotalUsd: lineTotal
      });
    }

    const vatAmount = Number((subtotal * VAT_RATE).toFixed(2));
    const subtotalWithVat = Number((subtotal + vatAmount).toFixed(2));
    const shippingUsd = subtotalWithVat >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_COST;
    const grandTotalUsd = Number((subtotalWithVat + shippingUsd).toFixed(2));
    const orderRef = `MLN-USD-${Date.now()}`;

    return res.status(200).json({
      orderRef,
      currency: 'USD',
      pricing: {
        subtotalUsd: subtotal,
        vatRate: VAT_RATE,
        vatAmountUsd: vatAmount,
        shippingUsd,
        grandTotalUsd
      },
      items: verifiedItems,
      paymentGatewayReady: Boolean(process.env.PAYMENT_API_KEY && process.env.PAYMENT_SECRET_KEY)
    });
  } catch (err) {
    console.error('Checkout hazırlama hatası:', err);
    return res.status(500).json({ error: 'Ödeme oturumu oluşturulurken sunucu hatası oluştu.' });
  }
});

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`MİLAN TORNA FREZE sunucusu http://localhost:${PORT} adresinde çalışıyor.`);
});
