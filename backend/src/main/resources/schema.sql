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
