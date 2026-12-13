-- Mages & Mortar: Spieler und Duelle
create table if not exists players (
  id          text primary key,          -- "dev:<geräte-id>" oder "steam:<steamid64>"
  name        text not null,
  elo         integer not null,
  games       integer not null default 0,
  wins        integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists matches (
  id           text primary key,
  host_id      text not null references players(id),
  guest_id     text not null references players(id),
  report_host  text,                      -- Sieger laut Host (Spieler-ID) oder null
  report_guest text,                      -- Sieger laut Gast
  status       text not null default 'open',   -- open · done · void
  winner_id    text,
  elo_host_before  integer,
  elo_guest_before integer,
  elo_host_after   integer,
  elo_guest_after  integer,
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz
);
create index if not exists matches_open_idx on matches (status, created_at);
create index if not exists players_elo_idx on players (elo desc);
