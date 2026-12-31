const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const { getHomeworkHelp } = require('../services/ai');

const router = express.Router();

// POST /api/ai — AI Homework Helper (students only)
router.post('/', requireAuth, requireRole('student'), async (req, res, next) => {
  try {
    const question = String(req.body.question || '').trim();
    if (!question) return res.status(400).json({ error: 'Please enter a question' });
    if (question.length > 1500) return res.status(400).json({ error: 'Question is too long (max 1500 characters)' });

    const result = await getHomeworkHelp(question);
    const saved = await req.app.locals.repo.createAiChat({
      userId: req.user.id,
      question,
      answer: result.answer,
      subject: result.subject,
      source: result.source,
    });
    res.json({ chat: saved, source: result.source, aiEnabled: Boolean(process.env.OPENAI_API_KEY) });
  } catch (err) {
    return next(err);
  }
});

router.get('/history', requireAuth, requireRole('student'), async (req, res, next) => {
  try {
    const chats = await req.app.locals.repo.listAiChats(req.user.id);
    res.json({ chats, aiEnabled: Boolean(process.env.OPENAI_API_KEY) });
  } catch (err) {
    return next(err);
  }
});

router.delete('/history', requireAuth, requireRole('student'), async (req, res, next) => {
  try {
    await req.app.locals.repo.clearAiChats(req.user.id);
    res.json({ message: 'History cleared' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
