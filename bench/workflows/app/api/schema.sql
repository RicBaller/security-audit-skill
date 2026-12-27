CREATE TABLE members (
  id INTEGER PRIMARY KEY,
  sso_subject VARCHAR(190) UNIQUE,
  email VARCHAR(190) NOT NULL UNIQUE,
  display_name VARCHAR(190) NOT NULL,
  subscribed BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE member_groups (
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  group_name VARCHAR(100) NOT NULL,
  PRIMARY KEY (member_id, group_name)
);

CREATE TABLE sessions (
  token_hash CHAR(64) PRIMARY KEY,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  expires_at TIMESTAMP NOT NULL
);

CREATE TABLE locations (
  id INTEGER PRIMARY KEY,
  name VARCHAR(190) NOT NULL
);

CREATE TABLE rooms (
  id INTEGER PRIMARY KEY,
  location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  name VARCHAR(190) NOT NULL,
  capacity INTEGER NOT NULL,
  times_booked INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE coupons (
  code VARCHAR(40) PRIMARY KEY,
  discount_cents INTEGER NOT NULL,
  redeemed_at TIMESTAMP NULL
);

CREATE TABLE bookings (
  id INTEGER PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members(id),
  coupon_code VARCHAR(40) NULL REFERENCES coupons(code),
  payment_id VARCHAR(100) NULL,
  paid_cents INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL,
  ends_at TIMESTAMP NOT NULL,
  archived_at TIMESTAMP NULL
);

CREATE TABLE prices (
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL,
  cents INTEGER NOT NULL,
  PRIMARY KEY (room_id, weekday)
);

CREATE TABLE articles (
  id INTEGER PRIMARY KEY,
  title VARCHAR(190) NOT NULL,
  body TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  first_published_at TIMESTAMP NULL,
  updated_at TIMESTAMP NOT NULL
);

CREATE TABLE folders (
  id INTEGER PRIMARY KEY,
  name VARCHAR(190) NOT NULL
);

CREATE TABLE documents (
  id INTEGER PRIMARY KEY,
  folder_id INTEGER NOT NULL REFERENCES folders(id) ON DELETE CASCADE,
  name VARCHAR(190) NOT NULL,
  storage_key VARCHAR(190) NOT NULL,
  deleted_at TIMESTAMP NULL
);

CREATE TABLE share_links (
  token_hash CHAR(64) PRIMARY KEY,
  document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  created_at TIMESTAMP NOT NULL
);
