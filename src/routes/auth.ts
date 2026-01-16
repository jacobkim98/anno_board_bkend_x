import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { supabase } from '../config/supabase';
import { generateToken } from '../middleware/auth';

const router = Router();

// 비밀번호 해싱 (간단한 방식 - 프로덕션에서는 bcrypt 권장)
const hashPassword = (password: string): string => {
  return crypto.createHash('sha256').update(password).digest('hex');
};

// 회원가입
router.post('/signup', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: '이메일과 비밀번호를 입력해주세요.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: '비밀번호는 6자 이상이어야 합니다.' });
    }

    // 이메일 중복 확인
    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', email)
      .single();

    if (existingUser) {
      return res.status(409).json({ error: '이미 사용 중인 이메일입니다.' });
    }

    // 사용자 생성
    const { data, error } = await supabase
      .from('users')
      .insert({
        email,
        password_hash: hashPassword(password),
      })
      .select('id, email')
      .single();

    if (error) throw error;

    const token = generateToken({ id: data.id, email: data.email });

    res.status(201).json({
      message: '회원가입이 완료되었습니다.',
      token,
      user: { id: data.id, email: data.email },
    });
  } catch (error) {
    console.error('회원가입 오류:', error);
    res.status(500).json({ error: '회원가입에 실패했습니다.' });
  }
});

// 로그인
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: '이메일과 비밀번호를 입력해주세요.' });
    }

    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, password_hash')
      .eq('email', email)
      .single();

    if (error || !user) {
      return res.status(401).json({ error: '이메일 또는 비밀번호가 올바르지 않습니다.' });
    }

    if (user.password_hash !== hashPassword(password)) {
      return res.status(401).json({ error: '이메일 또는 비밀번호가 올바르지 않습니다.' });
    }

    const token = generateToken({ id: user.id, email: user.email });

    res.json({
      message: '로그인 성공',
      token,
      user: { id: user.id, email: user.email },
    });
  } catch (error) {
    console.error('로그인 오류:', error);
    res.status(500).json({ error: '로그인에 실패했습니다.' });
  }
});

export default router;
