import { Link } from 'react-router-dom';

const POS = ['noun', 'verb', 'adjective', 'adverb', 'other'];
const DIFF = ['easy', 'medium', 'hard'];
const date = (v) => (v ? String(v).slice(0, 10) : '—');
const wordRef = { table: 'words', select: 'id,word', label: (o) => o.word };

export const categories = {
  table: 'categories', title: 'Categories', order: ['name', true],
  select: '*, words(count)', search: ['name', 'description'],
  columns: [
    { label: 'Name', key: 'name' }, { label: 'Description', key: 'description' },
    { label: 'Words', render: (r) => r.words?.[0]?.count ?? 0 },
  ],
  fields: [
    { name: 'name', label: 'Name', required: true },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
};

export const words = {
  table: 'words', title: 'Words', order: ['word', true],
  select: '*, categories(name)', search: ['word', 'definition'],
  filters: [
    { name: 'difficulty', label: 'Difficulty', options: DIFF },
    { name: 'category_id', label: 'Category', ref: { table: 'categories', select: 'id,name', label: (o) => o.name } },
  ],
  columns: [
    { label: 'Word', render: (r) => <strong>{r.word}</strong> },
    { label: 'Type', render: (r) => <span className="badge pos">{r.part_of_speech}</span> },
    { label: 'Difficulty', render: (r) => <span className={`badge ${r.difficulty}`}>{r.difficulty}</span> },
    { label: 'Category', render: (r) => r.categories?.name },
    { label: 'Definition', key: 'definition', wrap: true },
    { label: 'Example', key: 'example_sentence', wrap: true },
  ],
  fields: [
    { name: 'word', label: 'Word', required: true },
    { name: 'part_of_speech', label: 'Part of speech', type: 'select', options: POS, required: true },
    { name: 'difficulty', label: 'Difficulty', type: 'select', options: DIFF, required: true },
    { name: 'category_id', label: 'Category', type: 'ref', required: true,
      ref: { table: 'categories', select: 'id,name', label: (o) => o.name } },
    { name: 'definition', label: 'Definition', type: 'textarea', required: true },
    { name: 'example_sentence', label: 'Example sentence', type: 'textarea' },
  ],
  insertExtra: (user) => ({ created_by: user.id }),
};

export const lists = {
  table: 'word_lists', title: 'My Word Lists', order: ['created_at', false],
  select: '*, word_list_items(count)', search: ['title', 'description'], write: 'any',
  insertExtra: (user) => ({ owner_id: user.id }),
  columns: [
    { label: 'Title', key: 'title' }, { label: 'Description', key: 'description', wrap: true },
    { label: 'Words', render: (r) => r.word_list_items?.[0]?.count ?? 0 },
    { label: 'Created', render: (r) => date(r.created_at) },
    { label: 'Open', render: (r) => <Link to={`/lists/${r.id}`}>View words</Link> },
  ],
  fields: [
    { name: 'title', label: 'Title', required: true },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
};

export const progress = {
  table: 'study_progress', title: 'My Progress', order: ['last_reviewed', false],
  select: '*, words(word, definition)', clientSearch: true, write: 'any',
  insertExtra: (user) => ({ user_id: user.id }),
  filters: [{ name: 'status', label: 'Status', options: ['new', 'learning', 'mastered'] }],
  columns: [
    { label: 'Word', render: (r) => <strong>{r.words?.word}</strong> },
    { label: 'Definition', render: (r) => r.words?.definition, wrap: true },
    { label: 'Status', render: (r) => <span className={`badge ${r.status}`}>{r.status}</span> },
    { label: 'Last reviewed', render: (r) => date(r.last_reviewed) },
  ],
  fields: [
    { name: 'word_id', label: 'Word', type: 'ref', required: true, ref: wordRef },
    { name: 'status', label: 'Status', type: 'select', options: ['new', 'learning', 'mastered'], required: true },
  ],
};

export const attempts = {
  table: 'quiz_attempts', title: 'Quiz Results', order: ['taken_at', false],
  select: '*, profiles(full_name), word_lists(title)', clientSearch: true, write: 'none', delete: 'admin', deleteLabel: 'Remove',
  columns: [
    { label: 'Student', render: (r) => r.profiles?.full_name },
    { label: 'List', render: (r) => r.word_lists?.title || 'All words' },
    { label: 'Score', render: (r) => `${r.score} / ${r.total}` },
    { label: 'Percent', render: (r) => {
      const pct = Math.round((r.score * 100) / r.total);
      return <span className={`badge ${pct >= 80 ? 'mastered' : pct >= 50 ? 'learning' : 'hard'}`}>{pct}%</span>;
    } },
    { label: 'Date', render: (r) => date(r.taken_at) },
  ],
  fields: [],
};
