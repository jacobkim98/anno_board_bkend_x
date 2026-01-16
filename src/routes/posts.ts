import { Router, Response } from 'express';
import { supabase } from '../config/supabase';
import { requireAuth, optionalAuth } from '../middleware/auth';
import { AuthRequest, PostListItem, PostDetail } from '../types';

const router = Router();

// 글 목록 보기 (로그인 필요 없음)
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { data, error } = await supabase
      .from('posts')
      .select('id, title, view_count, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;

    const posts: PostListItem[] = (data || []).map((post) => ({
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

// 글 상세 보기 (로그인 필요 없음, 로그인 시 본인 글 여부 확인)
router.get('/:id', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    // 조회수 증가
    await supabase.rpc('increment_view_count', { post_id: id });

    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) {
      return res.status(404).json({ error: '글을 찾을 수 없습니다.' });
    }

    const post: PostDetail = {
      id: data.id,
      title: data.title,
      content: data.content,
      author_name: '익명',
      view_count: data.view_count + 1, // 방금 증가한 조회수 반영
      created_at: data.created_at,
      updated_at: data.updated_at,
      is_author: req.user?.id === data.author_id,
    };

    res.json(post);
  } catch (error) {
    console.error('글 상세 조회 오류:', error);
    res.status(500).json({ error: '글을 불러오는데 실패했습니다.' });
  }
});

// 글 작성 (로그인 필수)
router.post('/', requireAuth, async (req: AuthRequest, res: Response) => {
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

// 글 수정 (작성자 본인만 가능)
router.put('/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { title, content } = req.body;
    const userId = req.user!.id;

    // 본인 글인지 확인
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

// 글 삭제 (작성자 본인만 가능)
router.delete('/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // 본인 글인지 확인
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

export default router;
