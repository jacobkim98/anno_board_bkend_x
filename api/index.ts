import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { createClient } from '@supabase/supabase-js';

const app = express();

// Supabase 설정
const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_ANON_KEY!
);

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

// 타입 정의
interface User {
  id: string;
  email: string;
}

interface AuthRequest extends Request {
  user?: User;
}

// 미들웨어
app.use(cors());
app.use(express.json());

// 비밀번호 해싱
const hashPassword = (password: string): string => {
  return crypto.createHash('sha256').update(password).digest('hex');
};

// JWT 토큰 생성
const generateToken = (user: User): string => {
  return jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, {
    expiresIn: '7d',
  });
};

// 로그인 필수 미들웨어
const requireAuth = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: '로그인이 필요합니다.' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as User;
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ error: '유효하지 않은 토큰입니다.' });
  }
};

// 선택적 인증 미들웨어
const optionalAuth = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as User;
      req.user = decoded;
    } catch {
      // 토큰이 유효하지 않아도 진행
    }
  }
  next();
};

// ===== 인증 API =====

// 회원가입
app.post('/api/auth/signup', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: '이메일과 비밀번호를 입력해주세요.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: '비밀번호는 6자 이상이어야 합니다.' });
    }

    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', email)
      .single();

    if (existingUser) {
      return res.status(409).json({ error: '이미 사용 중인 이메일입니다.' });
    }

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
app.post('/api/auth/login', async (req: Request, res: Response) => {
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

// ===== 게시글 API =====

// 글 목록
app.get('/api/posts', async (req: Request, res: Response) => {
  try {
    const { data, error } = await supabase
      .from('posts')
      .select('id, title, view_count, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;

    const posts = (data || []).map((post) => ({
      id: post.id,
      title: post.title,
      author_name: '익명',
      view_count: post.view_count,
      created_at: post.created_at,
    }));

    res.json(posts);
  } catch (error) {
    console.error('글 목록 조회 오류:', error);
    res.status(500).json({ error: '글 목록을 불러오는데 실패했습니다.' });
  }
});

// 글 상세
app.get('/api/posts/:id', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    await supabase.rpc('increment_view_count', { post_id: id });

    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) {
      return res.status(404).json({ error: '글을 찾을 수 없습니다.' });
    }

    res.json({
      id: data.id,
      title: data.title,
      content: data.content,
      author_name: '익명',
      view_count: data.view_count + 1,
      created_at: data.created_at,
      updated_at: data.updated_at,
      is_author: req.user?.id === data.author_id,
    });
  } catch (error) {
    console.error('글 상세 조회 오류:', error);
    res.status(500).json({ error: '글을 불러오는데 실패했습니다.' });
  }
});

// 글 작성
app.post('/api/posts', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { title, content } = req.body;
    const authorId = req.user!.id;

    if (!title || !content) {
      return res.status(400).json({ error: '제목과 내용을 입력해주세요.' });
    }

    if (title.length > 200) {
      return res.status(400).json({ error: '제목은 200자 이내로 작성해주세요.' });
    }

    const { data, error } = await supabase
      .from('posts')
      .insert({
        title,
        content,
        author_id: authorId,
      })
      .select()
      .single();

    if (error) throw error;

    res.status(201).json({
      id: data.id,
      title: data.title,
      content: data.content,
      author_name: '익명',
      view_count: data.view_count,
      created_at: data.created_at,
    });
  } catch (error) {
    console.error('글 작성 오류:', error);
    res.status(500).json({ error: '글 작성에 실패했습니다.' });
  }
});

// 글 수정
app.put('/api/posts/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { title, content } = req.body;
    const userId = req.user!.id;

    const { data: existingPost, error: fetchError } = await supabase
      .from('posts')
      .select('author_id')
      .eq('id', id)
      .single();

    if (fetchError || !existingPost) {
      return res.status(404).json({ error: '글을 찾을 수 없습니다.' });
    }

    if (existingPost.author_id !== userId) {
      return res.status(403).json({ error: '본인의 글만 수정할 수 있습니다.' });
    }

    if (!title || !content) {
      return res.status(400).json({ error: '제목과 내용을 입력해주세요.' });
    }

    if (title.length > 200) {
      return res.status(400).json({ error: '제목은 200자 이내로 작성해주세요.' });
    }

    const { data, error } = await supabase
      .from('posts')
      .update({ title, content })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    res.json({
      id: data.id,
      title: data.title,
      content: data.content,
      author_name: '익명',
      view_count: data.view_count,
      created_at: data.created_at,
      updated_at: data.updated_at,
    });
  } catch (error) {
    console.error('글 수정 오류:', error);
    res.status(500).json({ error: '글 수정에 실패했습니다.' });
  }
});

// 글 삭제
app.delete('/api/posts/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const { data: existingPost, error: fetchError } = await supabase
      .from('posts')
      .select('author_id')
      .eq('id', id)
      .single();

    if (fetchError || !existingPost) {
      return res.status(404).json({ error: '글을 찾을 수 없습니다.' });
    }

    if (existingPost.author_id !== userId) {
      return res.status(403).json({ error: '본인의 글만 삭제할 수 있습니다.' });
    }

    const { error } = await supabase.from('posts').delete().eq('id', id);

    if (error) throw error;

    res.json({ message: '글이 삭제되었습니다.' });
  } catch (error) {
    console.error('글 삭제 오류:', error);
    res.status(500).json({ error: '글 삭제에 실패했습니다.' });
  }
});

// 헬스 체크
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

export default app;
