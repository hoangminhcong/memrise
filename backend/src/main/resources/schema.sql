create schema if not exists vuontu;
create table if not exists vuontu.account (
 id bigint generated always as identity primary key,
 email varchar(254) not null unique, password_hash text not null
);
create table if not exists vuontu.course (
 id bigint generated always as identity primary key,
 owner_id bigint not null references vuontu.account, title varchar(120) not null
);
create index if not exists course_owner on vuontu.course(owner_id);
create table if not exists vuontu.pot (
 id bigint generated always as identity primary key,
 course_id bigint not null references vuontu.course, title varchar(120) not null,
 speed_best integer not null default 0
);
create index if not exists pot_course on vuontu.pot(course_id);
create table if not exists vuontu.word (
 id bigint generated always as identity primary key,
 pot_id bigint not null references vuontu.pot,
 en varchar(180) not null, vi varchar(400) not null, pos varchar(30) not null,
 milestone smallint not null default 0 check (milestone in (0,3,6))
);
alter table vuontu.word add column if not exists clue varchar(180);
alter table vuontu.word add column if not exists ipa varchar(180);
alter table vuontu.word add column if not exists batch_no integer;
with numbered as (
 select id, ((row_number() over (partition by pot_id order by id) - 1) / 5)::integer as batch
 from vuontu.word
)
update vuontu.word w set batch_no=n.batch from numbered n where w.id=n.id and w.batch_no is null;
create index if not exists word_pot on vuontu.word(pot_id);

alter table vuontu.word add column if not exists synonyms text;
do 'begin
  if to_regclass(''vuontu.legacy_folder_import'') is not null then
    update vuontu.word w set synonyms=v.synonyms
      from vuontu.legacy_folder_import i
      cross join lateral jsonb_to_recordset(i.original->''decks'') d(id bigint,title text)
      cross join lateral jsonb_to_recordset(i.original->''vocabularies'')
        v(deck_id bigint,english_word text,vi_meaning text,synonyms text),
        vuontu.pot p
      where p.id=w.pot_id and p.course_id=i.course_id and p.title=d.title
        and d.id=v.deck_id and w.en=v.english_word and w.vi=v.vi_meaning
        and w.synonyms is null and v.synonyms is not null;
  end if;
end';
update vuontu.word set synonyms='' where synonyms is null;
alter table vuontu.word alter column synonyms set default '';
alter table vuontu.word alter column synonyms set not null;

alter table vuontu.pot add column if not exists review_wins integer;
alter table vuontu.pot add column if not exists next_wither_at timestamptz;

-- Restore the saved schedules for decks imported before flower care was available.
-- A NULL win count marks pots that have never been initialized.
do 'begin
  if to_regclass(''vuontu.legacy_folder_import'') is not null then
    update vuontu.pot p
       set review_wins=coalesce(d.survival_wins,0), next_wither_at=d.next_wither_at
      from vuontu.legacy_folder_import i
      cross join lateral jsonb_to_recordset(i.original->''decks'')
        as d(title text, survival_wins integer, next_wither_at timestamptz)
     where p.course_id=i.course_id and p.title=d.title and p.review_wins is null;
  end if;
end';
update vuontu.pot set review_wins=0 where review_wins is null;
alter table vuontu.pot alter column review_wins set default 0;
alter table vuontu.pot alter column review_wins set not null;

create table if not exists vuontu.review_win (
 pot_id bigint not null references vuontu.pot on delete cascade,
 attempt_id uuid not null, primary key (pot_id, attempt_id)
);

alter table vuontu.course add column if not exists cover_image varchar(32);
update vuontu.course set cover_image = case
  when lower(title) like '%giao tiếp%' or lower(title) like '%giao tiep%' then 'flower-shelf'
  when lower(title) like '%ielts%' then 'seedling'
  else 'flower-bed'
end where cover_image is null;
alter table vuontu.course alter column cover_image set default 'flower-bed';
alter table vuontu.course alter column cover_image set not null;

alter table vuontu.pot add column if not exists plant_design varchar(32);
update vuontu.pot set plant_design = (array['tulip-amber','tulip-coral','bluebell','lavender','cactus'])[1 + mod(abs(id), 5)::integer]
  where plant_design is null;
alter table vuontu.pot alter column plant_design set default 'tulip-amber';
alter table vuontu.pot alter column plant_design set not null;

create table if not exists vuontu.activity (
 account_id bigint primary key references vuontu.account on delete cascade,
 last_active_day date not null,
 current_streak integer not null default 1,
 longest_streak integer not null default 1
);
