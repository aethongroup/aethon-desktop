CREATE TABLE IF NOT EXISTS users(
  id TEXT PRIMARY KEY, name TEXT, name_ar TEXT, role TEXT, initials TEXT, color TEXT, online INTEGER DEFAULT 0, email TEXT);
CREATE TABLE IF NOT EXISTS contacts(
  id TEXT PRIMARY KEY, name TEXT, name_ar TEXT, handle TEXT, channel TEXT, tags TEXT, note TEXT, city TEXT, since TEXT);
CREATE TABLE IF NOT EXISTS conversations(
  id TEXT PRIMARY KEY, contact_id TEXT, channel TEXT, status TEXT, assignee TEXT, unread INTEGER DEFAULT 0,
  priority TEXT, subject TEXT, created_at TEXT, last_at TEXT, first_response_sec INTEGER, ai_handled INTEGER DEFAULT 0, snoozed_until TEXT);
CREATE TABLE IF NOT EXISTS messages(
  id TEXT PRIMARY KEY, conversation_id TEXT, dir TEXT, author TEXT, body TEXT, created_at TEXT, kind TEXT DEFAULT 'text');
CREATE TABLE IF NOT EXISTS products(
  id TEXT PRIMARY KEY, sku TEXT, name TEXT, price REAL, qty INTEGER, unit TEXT);
CREATE TABLE IF NOT EXISTS orders(
  id TEXT PRIMARY KEY, contact_id TEXT, number TEXT, total REAL, status TEXT, created_at TEXT, items TEXT);
CREATE TABLE IF NOT EXISTS rules(
  id TEXT PRIMARY KEY, kind TEXT, name TEXT, keywords TEXT, reply TEXT, enabled INTEGER DEFAULT 1, channel TEXT);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_conv_last ON conversations(last_at);
