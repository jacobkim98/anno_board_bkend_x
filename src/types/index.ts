import { Request } from 'express';

export interface User {
  id: string;
  email: string;
}

export interface AuthRequest extends Request {
  user?: User;
}

export interface Post {
  id: string;
  title: string;
  content: string;
  author_id: string;
  view_count: number;
  created_at: string;
  updated_at: string;
}

export interface PostListItem {
  id: string;
  title: string;
  author_name: string; // 항상 "익명"
  view_count: number;
  created_at: string;
}

export interface PostDetail {
  id: string;
  title: string;
  content: string;
  author_name: string; // 항상 "익명"
  view_count: number;
  created_at: string;
  updated_at: string;
  is_author: boolean; // 본인 글인지 여부
}
