// 배포 환경에서는 상대 경로 사용
const API_URL = '/api';

let token = localStorage.getItem('token');
let currentUser = JSON.parse(localStorage.getItem('user'));
let isLoginMode = true;
let editingPostId = null;

// 초기화
document.addEventListener('DOMContentLoaded', () => {
  updateAuthUI();
  loadPosts();

  document.getElementById('auth-form').addEventListener('submit', handleAuth);
  document.getElementById('post-form').addEventListener('submit', handlePostSubmit);
});

// 인증 UI 업데이트
function updateAuthUI() {
  const authArea = document.getElementById('auth-area');
  const writeBtn = document.getElementById('write-btn');

  if (token && currentUser) {
    authArea.innerHTML = `
      <span>${currentUser.email}</span>
      <button class="btn" onclick="logout()">로그아웃</button>
    `;
    writeBtn.style.display = 'block';
  } else {
    authArea.innerHTML = `
      <button class="btn btn-primary" onclick="showAuthModal()">로그인</button>
    `;
    writeBtn.style.display = 'none';
  }
}

// 글 목록 로드
async function loadPosts() {
  const postList = document.getElementById('post-list');
  postList.innerHTML = '<div class="loading">로딩 중...</div>';

  try {
    const res = await fetch(`${API_URL}/posts`);
    const posts = await res.json();

    if (posts.length === 0) {
      postList.innerHTML = '<div class="empty-list">아직 글이 없습니다.</div>';
      return;
    }

    postList.innerHTML = posts.map(post => `
      <div class="post-item" onclick="viewPost('${post.id}')">
        <div class="post-item-title">${escapeHtml(post.title)}</div>
        <div class="post-item-meta">
          <span>${post.author_name}</span>
          <span>${formatDate(post.created_at)}</span>
          <span>조회 ${post.view_count}</span>
        </div>
      </div>
    `).join('');
  } catch (error) {
    postList.innerHTML = '<div class="empty-list">글을 불러오는데 실패했습니다.</div>';
    console.error(error);
  }
}

// 글 상세 보기
async function viewPost(id) {
  try {
    const headers = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(`${API_URL}/posts/${id}`, { headers });
    const post = await res.json();

    if (!res.ok) {
      alert(post.error || '글을 불러올 수 없습니다.');
      return;
    }

    document.getElementById('post-detail').innerHTML = `
      <div class="post-detail-header">
        <h2 class="post-detail-title">${escapeHtml(post.title)}</h2>
        <div class="post-detail-meta">
          <span>${post.author_name}</span>
          <span>${formatDate(post.created_at)}</span>
          <span>조회 ${post.view_count}</span>
        </div>
      </div>
      <div class="post-detail-content">${escapeHtml(post.content)}</div>
    `;

    const editBtn = document.getElementById('edit-btn');
    const deleteBtn = document.getElementById('delete-btn');

    if (post.is_author) {
      editBtn.style.display = 'block';
      deleteBtn.style.display = 'block';
      editBtn.onclick = () => showEditForm(post);
      deleteBtn.onclick = () => deletePost(id);
    } else {
      editBtn.style.display = 'none';
      deleteBtn.style.display = 'none';
    }

    showSection('post-detail-section');
  } catch (error) {
    alert('글을 불러오는데 실패했습니다.');
    console.error(error);
  }
}

// 글 작성 폼 표시
function showWriteForm() {
  editingPostId = null;
  document.getElementById('form-title').textContent = '글 작성';
  document.getElementById('post-title').value = '';
  document.getElementById('post-content').value = '';
  showSection('post-form-section');
}

// 글 수정 폼 표시
function showEditForm(post) {
  editingPostId = post.id;
  document.getElementById('form-title').textContent = '글 수정';
  document.getElementById('post-title').value = post.title;
  document.getElementById('post-content').value = post.content;
  showSection('post-form-section');
}

// 글 저장 (작성/수정)
async function handlePostSubmit(e) {
  e.preventDefault();

  const title = document.getElementById('post-title').value.trim();
  const content = document.getElementById('post-content').value.trim();

  if (!title || !content) {
    alert('제목과 내용을 입력해주세요.');
    return;
  }

  try {
    const url = editingPostId
      ? `${API_URL}/posts/${editingPostId}`
      : `${API_URL}/posts`;

    const method = editingPostId ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ title, content })
    });

    const data = await res.json();

    if (!res.ok) {
      alert(data.error || '저장에 실패했습니다.');
      return;
    }

    alert(editingPostId ? '글이 수정되었습니다.' : '글이 작성되었습니다.');
    goToList();
  } catch (error) {
    alert('저장에 실패했습니다.');
    console.error(error);
  }
}

// 글 삭제
async function deletePost(id) {
  if (!confirm('정말 삭제하시겠습니까?')) return;

  try {
    const res = await fetch(`${API_URL}/posts/${id}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    const data = await res.json();

    if (!res.ok) {
      alert(data.error || '삭제에 실패했습니다.');
      return;
    }

    alert('글이 삭제되었습니다.');
    goToList();
  } catch (error) {
    alert('삭제에 실패했습니다.');
    console.error(error);
  }
}

// 인증 처리
async function handleAuth(e) {
  e.preventDefault();

  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;

  const endpoint = isLoginMode ? '/auth/login' : '/auth/signup';

  try {
    const res = await fetch(`${API_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();

    if (!res.ok) {
      alert(data.error || '인증에 실패했습니다.');
      return;
    }

    token = data.token;
    currentUser = data.user;
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(currentUser));

    closeAuthModal();
    updateAuthUI();
    alert(isLoginMode ? '로그인 되었습니다.' : '회원가입이 완료되었습니다.');
  } catch (error) {
    alert('인증에 실패했습니다.');
    console.error(error);
  }
}

// 로그아웃
function logout() {
  token = null;
  currentUser = null;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  updateAuthUI();
  goToList();
}

// 인증 모달 표시
function showAuthModal() {
  isLoginMode = true;
  updateAuthModalUI();
  document.getElementById('auth-modal').style.display = 'flex';
  document.getElementById('auth-email').value = '';
  document.getElementById('auth-password').value = '';
}

// 인증 모달 닫기
function closeAuthModal() {
  document.getElementById('auth-modal').style.display = 'none';
}

// 로그인/회원가입 모드 전환
function toggleAuthMode(e) {
  e.preventDefault();
  isLoginMode = !isLoginMode;
  updateAuthModalUI();
}

function updateAuthModalUI() {
  document.getElementById('auth-modal-title').textContent = isLoginMode ? '로그인' : '회원가입';
  document.getElementById('auth-submit-btn').textContent = isLoginMode ? '로그인' : '회원가입';
  document.getElementById('auth-switch-text').textContent = isLoginMode ? '계정이 없으신가요?' : '이미 계정이 있으신가요?';
  document.getElementById('auth-switch-link').textContent = isLoginMode ? '회원가입' : '로그인';
}

// 목록으로 이동
function goToList() {
  showSection('post-list-section');
  loadPosts();
}

// 섹션 전환
function showSection(sectionId) {
  document.getElementById('post-list-section').style.display = 'none';
  document.getElementById('post-detail-section').style.display = 'none';
  document.getElementById('post-form-section').style.display = 'none';
  document.getElementById(sectionId).style.display = 'block';
}

// 날짜 포맷
function formatDate(dateStr) {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now - date;

  if (diff < 60000) return '방금 전';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}분 전`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}시간 전`;

  return date.toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

// XSS 방지
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
