module.exports = (req, res) => {
  res.status(200).json({
    ok: true,
    method: req.method,
    hasApiKey: Boolean(process.env.IYZICO_API_KEY),
    hasSecretKey: Boolean(process.env.IYZICO_SECRET_KEY),
    baseUrl: process.env.IYZICO_BASE_URL || 'not-set'
  });
};
