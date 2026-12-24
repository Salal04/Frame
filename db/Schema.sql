create table if not exists backends(id serial primary key, name text not null, github_repo text, key_hash text unique not null, blocked boolean not null default false);
create table if not exists users(id serial primary key, email text unique not null check(email=lower(email)), google_sub text unique, name text,
  status text not null default 'invited' check(status in('invited','active','blocked')), refresh_token text,
  backend_id int references backends(id), created_at timestamptz default now(), last_login timestamptz);
create table if not exists events(id bigserial primary key, user_id int references users(id), type text not null, detail jsonb, at timestamptz default now());
