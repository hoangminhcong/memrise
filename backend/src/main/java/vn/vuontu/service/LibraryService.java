package vn.vuontu.service;

import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.vuontu.model.Library.*;

@Service
public class LibraryService {
  private final JdbcTemplate db;

  public LibraryService(JdbcTemplate db) {
    this.db = db;
  }

  public List<Course> list(long user) {
    var courses = new LinkedHashMap<Long, Course>();
    db.query(
        """
        select c.id cid,c.title course,p.id pid,p.title pot,p.speed_best,count(w.id) total,
               count(w.id) filter(where w.milestone=6) bloomed
        from vuontu.course c left join vuontu.pot p on p.course_id=c.id
        left join vuontu.word w on w.pot_id=p.id where c.owner_id=?
        group by c.id,p.id order by c.id desc,p.id
        """,
        rs -> {
          long id = rs.getLong("cid");
          if (!courses.containsKey(id))
            courses.put(id, new Course(id, rs.getString("course"), new ArrayList<>()));
          if (rs.getObject("pid") != null)
            courses
                .get(id)
                .pots()
                .add(
                    new Pot(
                        rs.getLong("pid"),
                        rs.getString("pot"),
                        rs.getInt("total"),
                        rs.getInt("bloomed"),
                        rs.getInt("speed_best")));
        },
        user);
    return List.copyOf(courses.values());
  }

  public long course(long user, Title title) {
    return db.queryForObject(
        "insert into vuontu.course(owner_id,title) values (?,?) returning id",
        Long.class,
        user,
        title.title().strip());
  }

  private ResponseStatusException missing() {
    return new ResponseStatusException(
        HttpStatus.NOT_FOUND, "Không tìm thấy mục này trong tài khoản của bạn.");
  }

  @Transactional
  public long pot(long user, long course, NewPot pot) {
    var ids =
        db.queryForList(
            """
            insert into vuontu.pot(course_id,title) select id,? from vuontu.course
            where id=? and owner_id=? returning id
            """,
            Long.class,
            pot.title().strip(),
            course,
            user);
    if (ids.isEmpty()) throw missing();
    long id = ids.get(0);
    insertWords(id, pot.words(), 0);
    return id;
  }

  private void insertWords(long pot, List<Entry> entries, int firstBatch) {
    var rows = new ArrayList<Object[]>();
    for (var word : entries) {
      rows.add(
          new Object[] {
            pot,
            word.en().strip(),
            word.vi().strip(),
            word.pos().strip(),
            Objects.toString(word.clue(), "").strip(),
            Objects.toString(word.ipa(), "").strip(),
            firstBatch + rows.size() / 5
          });
    }
    db.batchUpdate(
        "insert into vuontu.word(pot_id,en,vi,pos,clue,ipa,batch_no) values (?,?,?,?,?,?,?)", rows);
  }

  private List<String> identity(String en, String vi) {
    return List.of(en.strip().toLowerCase(Locale.ROOT), vi.strip().toLowerCase(Locale.ROOT));
  }

  @Transactional
  public int append(long user, long pot, List<Entry> entries) {
    var owned =
        db.queryForList(
            """
            select p.id from vuontu.pot p join vuontu.course c on c.id=p.course_id
            where p.id=? and c.owner_id=? for update of p
            """,
            Long.class,
            pot,
            user);
    if (owned.isEmpty()) throw missing();
    var existing = words(user, pot);
    var seen = new HashSet<List<String>>();
    existing.forEach(w -> seen.add(identity(w.en(), w.vi())));
    var additions = entries.stream().filter(w -> seen.add(identity(w.en(), w.vi()))).toList();
    if (existing.size() + additions.size() > 500)
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Chậu chứa tối đa 500 từ. Hãy bớt từ hoặc tạo chậu mới.");
    if (!additions.isEmpty())
      insertWords(pot, additions, existing.stream().mapToInt(Word::batch).max().orElse(-1) + 1);
    return additions.size();
  }

  private void own(long user, long pot) {
    if (!Boolean.TRUE.equals(
        db.queryForObject(
            """
select exists(select 1 from vuontu.pot p join vuontu.course c on c.id=p.course_id where p.id=? and c.owner_id=?)
""",
            Boolean.class,
            pot,
            user))) throw missing();
  }

  public List<Word> words(long user, long pot) {
    own(user, pot);
    return db.query(
        "select id,en,vi,pos,clue,ipa,milestone,batch_no from vuontu.word where pot_id=? order by"
            + " id",
        (rs, i) ->
            new Word(
                rs.getLong(1),
                rs.getString(2),
                rs.getString(3),
                rs.getString(4),
                rs.getString(5),
                rs.getString(6),
                rs.getInt(7),
                rs.getInt(8)),
        pot);
  }

  public String english(long user, long id) {
    return db
        .queryForList(
            """
select w.en from vuontu.word w join vuontu.pot p on p.id=w.pot_id join vuontu.course c on c.id=p.course_id
where w.id=? and c.owner_id=?
""",
            String.class,
            id,
            user)
        .stream()
        .findFirst()
        .orElseThrow(this::missing);
  }

  @Transactional
  public void finish(long user, long pot, Checkpoint cp) {
    own(user, pot);
    var batch = cp.words().stream().sorted().toList();
    var expected =
        db.queryForList(
            """
            select id from vuontu.word where pot_id=? and batch_no=(
              select batch_no from vuontu.word where pot_id=? and id=?
            ) order by id
            """,
            Long.class,
            pot,
            pot,
            batch.get(0));
    if (!expected.equals(batch))
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Nhóm từ không khớp với chậu cây.");
    for (long id : batch) {
      int rows =
          db.update(
              """
update vuontu.word set milestone=greatest(milestone,?) where id=? and pot_id=? and milestone>=?
""",
              3 * cp.round(),
              id,
              pot,
              3 * (cp.round() - 1));
      if (rows != 1)
        throw new ResponseStatusException(
            HttpStatus.CONFLICT, "Lượt học không khớp với tiến độ đã lưu.");
    }
  }

  public void score(long user, long pot, int score) {
    own(user, pot);
    long size =
        db.queryForObject("select count(*) from vuontu.word where pot_id=?", Long.class, pot);
    if (score % 200 != 0 || score > size * 200)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Điểm chưa hợp lệ cho chậu này.");
    db.update("update vuontu.pot set speed_best=greatest(speed_best,?) where id=?", score, pot);
  }
}
