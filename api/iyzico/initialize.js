module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    return res.status(405).json({ status: 'failure', errorMessage: 'POST gerekli.' });
  }
  return res.status(200).json({
    status: 'failure',
    errorMessage: 'API fonksiyonu hatasız çalışıyor.'
  });
};
