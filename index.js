const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

// 连接池配置，使用 Render 中设置的环境变量 DATABASE_URL
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// 1. 验证兑换码并扣减次数
app.post('/api/redeem', async (req, res) => {
  const { code } = req.body;
  if (!code) return res.status(400).json({ valid: false, message: '请输入兑换码' });

  try {
    const result = await pool.query('SELECT * FROM codes WHERE code = $1', [code.toUpperCase()]);
    if (result.rows.length === 0) {
      return res.json({ valid: false, message: '兑换码无效' });
    }

    const record = result.rows[0];
    if (record.remaining <= 0) {
      return res.json({ valid: false, message: '该兑换码已用完' });
    }

    await pool.query('UPDATE codes SET remaining = remaining - 1 WHERE code = $1', [code.toUpperCase()]);
    res.json({ valid: true, message: '验证成功' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ valid: false, message: '服务器错误' });
  }
});

// 2. 后台获取所有兑换码列表
app.get('/api/codes', async (req, res) => {
  if (req.query.password !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: '密码错误' });
  }
  try {
    const result = await pool.query('SELECT * FROM codes ORDER BY code');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: '获取失败' });
  }
});

// 3. 后台批量生成兑换码
app.post('/api/admin/create', async (req, res) => {
  const { password, count = 5 } = req.body;
  if (password !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: '密码错误' });
  }

  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const newCodes = [];
  
  try {
    for (let i = 0; i < count; i++) {
      let newCode = 'RQ' + Array.from({length: 6}, () => chars[Math.floor(Math.random() * chars.length)]).join('');
      await pool.query('INSERT INTO codes (code, remaining) VALUES ($1, 1)', [newCode]);
      newCodes.push(newCode);
    }
    res.json({ success: true, codes: newCodes });
  } catch (error) {
    res.status(500).json({ error: '生成失败' });
  }
});

// 健康检查
app.get('/', (req, res) => res.send('Backend is running!'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
