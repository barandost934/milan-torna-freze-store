module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ status: 'failure', errorMessage: 'Yalnızca POST desteklenir.' });
  }

  const token = req.body && req.body.token;
  if (!token) {
    return res.status(400).json({ status: 'failure', errorMessage: 'Token eksik.' });
  }

  return res.status(200).json({ status: 'success', token });
};
