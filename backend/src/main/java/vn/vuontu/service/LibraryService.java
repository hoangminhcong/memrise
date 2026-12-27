package vn.vuontu.service;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.vuontu.model.Library.*;

@Service
public class LibraryService {
  private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
  private static final Set<String> VALID_COURSE_IMAGES =
      Set.of("flower-bed", "flower-shelf", "seedling");
  private static final List<String> PLANT_DESIGNS =
      List.of("tulip-amber", "tulip-coral", "bluebell", "lavender", "cactus");

  private final JdbcTemplate db;
  private final EnglishDictionary dictionary;

  public LibraryService(JdbcTemplate db, EnglishDictionary dictionary) {
    this.db = db;
    this.dictionary = dictionary;
  }

  public GardenLibrary garden(long user) {
    return new GardenLibrary(list(user), findActivity(user));
  }

  public List<Course> list(long user) {
    var courses = new LinkedHashMap<Long, Course>();
    db.query(
        """
        select c.id cid, c.title course, c.cover_image,
               p.id pid, p.title pot, p.plant_design, p.speed_best, p.review_wins, p.next_wither_at,
               count(w.id) total,
               count(w.id) filter(where w.milestone=6) bloomed,
               coalesce(sum(w.milestone), 0) learned_steps
        from vuontu.course c left join vuontu.pot p on p.course_id=c.id
        left join vuontu.word w on w.pot_id=p.id where c.owner_id=?
        group by c.id, p.id order by c.id desc, p.id
        """,
        rs -> {
          long id = rs.getLong("cid");
          if (!courses.containsKey(id)) {
            String title = rs.getString("course");
            String cover = rs.getString("cover_image");
            courses.put(
                id,
                new Course(
                    id,
                    title,
                    VALID_COURSE_IMAGES.contains(cover) ? cover : resolveCourseImage(null, title),
                    new ArrayList<>()));
          }
          if (rs.getObject("pid") != null) {
            var deadline = rs.getTimestamp("next_wither_at");
            long pid = rs.getLong("pid");
            String design = rs.getString("plant_design");
            if (design == null || !PLANT_DESIGNS.contains(design)) {
              design = PLANT_DESIGNS.get(Math.floorMod(pid, PLANT_DESIGNS.size()));
            }
            courses
                .get(id)
                .pots()
                .add(
                    new Pot(
                        pid,
                        rs.getString("pot"),
                        design,
                        rs.getInt("total"),
                        rs.getInt("bloomed"),
                        rs.getInt("learned_steps"),
                        rs.getInt("speed_best"),
                        rs.getInt("review_wins"),
                        deadline == null ? null : deadline.toInstant()));
          }
        },
        user);
    return List.copyOf(courses.values());
  }

  public Activity findActivity(long user) {
    var rows =
        db.query(
            "select last_active_day, current_streak, longest_streak from vuontu.activity where account_id=?",
            (rs, i) ->
                new Activity(
                    rs.getObject("last_active_day", LocalDate.class).toString(),
                    rs.getInt("current_streak"),
                    rs.getInt("longest_streak")),
            user);
    return rows.isEmpty() ? null : rows.get(0);
  }

  @Transactional
  public Activity recordActivity(long user, Instant completedAt) {
    Instant now = Instant.now();
    Instant effective =
        (completedAt == null || completedAt.isAfter(now.plus(Duration.ofMinutes(5))))
            ? now
            : completedAt;
    LocalDate day = effective.atZone(VN_ZONE).toLocalDate();
    db.update(
        """
        insert into vuontu.activity(account_id, last_active_day, current_streak, longest_streak)
        values (?, ?, 1, 1) on conflict (account_id) do nothing
        """,
        user,
        day);
    return db.queryForObject(
        """
        select last_active_day, current_streak, longest_streak
        from vuontu.activity where account_id=? for update
        """,
        (rs, i) -> {
          LocalDate currentDay = rs.getObject("last_active_day", LocalDate.class);
          int streak = rs.getInt("current_streak");
          int longest = rs.getInt("longest_streak");
          if (!day.isAfter(currentDay)) {
            return new Activity(currentDay.toString(), streak, longest);
          }
          int nextStreak = currentDay.equals(day.minusDays(1)) ? streak + 1 : 1;
          int nextLongest = Math.max(longest, nextStreak);
          db.update(
              """
              update vuontu.activity
              set last_active_day=?, current_streak=?, longest_streak=?
              where account_id=?
              """,
              day,
              nextStreak,
              nextLongest,
              user);
          return new Activity(day.toString(), nextStreak, nextLongest);
        },
        user);
  }

  private static String resolveCourseImage(String requested, String title) {
    if (requested != null && !requested.isBlank()) {
      String trimmed = requested.strip();
      if (VALID_COURSE_IMAGES.contains(trimmed)) return trimmed;
    }
    String lower = title.toLowerCase(Locale.ROOT);
    if (lower.contains("giao tiếp") || lower.contains("giao tiep")) return "flower-shelf";
    if (lower.contains("ielts")) return "seedling";
    return "flower-bed";
  }

  private String pickPlantDesign(long courseId) {
    var prev =
        db.queryForList(
            "select plant_design from vuontu.pot where course_id=? order by id desc limit 1",
            String.class,
            courseId);
    String last = prev.isEmpty() ? null : prev.get(0);
    List<String> choices =
        last == null
            ? PLANT_DESIGNS
            : PLANT_DESIGNS.stream().filter(d -> !d.equals(last)).toList();
    return choices.get(ThreadLocalRandom.current().nextInt(choices.size()));
  }

  public long course(long user, Title data) {
    String cleanTitle = data.title().strip();
    String image = resolveCourseImage(data.image(), cleanTitle);
    return db.queryForObject(
        "insert into vuontu.course(owner_id,title,cover_image) values (?,?,?) returning id",
        Long.class,
        user,
        cleanTitle,
        image);
  }

  private ResponseStatusException missing() {
    return new ResponseStatusException(
        HttpStatus.NOT_FOUND, "Không tìm thấy mục này trong tài khoản của bạn.");
  }

  public void renameCourse(long user, long course, Title title) {
    if (db.update(
            "update vuontu.course set title=? where id=? and owner_id=?",
            title.title().strip(),
            course,
            user)
        == 0) throw missing();
  }

  @Transactional
  public void deleteCourse(long user, long course) {
    if (db.queryForList(
            "select id from vuontu.course where id=? and owner_id=? for update",
            Long.class,
            course,
            user)
        .isEmpty()) throw missing();
    db.queryForList(
        "select id from vuontu.pot where course_id=? order by id for update", Long.class, course);
    db.update(
        "delete from vuontu.word where pot_id in (select id from vuontu.pot where course_id=?)",
        course);
    db.update("delete from vuontu.pot where course_id=?", course);
    if (Boolean.TRUE.equals(
        db.queryForObject(
            "select to_regclass('vuontu.legacy_folder_import') is not null", Boolean.class)))
      db.update("delete from vuontu.legacy_folder_import where course_id=?", course);
    db.update("delete from vuontu.course where id=? and owner_id=?", course, user);
  }

  @Transactional
  public long pot(long user, long course, NewPot pot) {
    if (db.queryForList(
            "select id from vuontu.course where id=? and owner_id=? for update",
            Long.class,
            course,
            user)
        .isEmpty()) throw missing();
    String design = pickPlantDesign(course);
    long id =
        db.queryForObject(
            "insert into vuontu.pot(course_id,title,plant_design) values (?,?,?) returning id",
            Long.class,
            course,
            pot.title().strip(),
            design);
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
            dictionary.partOfSpeech(word.en(), word.pos()),
            Objects.toString(word.clue(), "").strip(),
            dictionary.resolve(word.en(), word.ipa()),
            firstBatch + rows.size() / 5,
            Objects.toString(word.synonyms(), "").strip()
          });
    }
    db.batchUpdate(
        "insert into vuontu.word(pot_id,en,vi,pos,clue,ipa,batch_no,synonyms) values (?,?,?,?,?,?,?,?)",
        rows);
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
        "select id,en,vi,pos,clue,ipa,milestone,batch_no,synonyms from vuontu.word where pot_id=? order by"
            + " id",
        (rs, i) ->
            new Word(
                rs.getLong(1),
                rs.getString(2),
                rs.getString(3),
                dictionary.partOfSpeech(rs.getString(2), rs.getString(4)),
                rs.getString(5),
                dictionary.resolve(rs.getString(2), rs.getString(6)),
                rs.getInt(7),
                rs.getInt(8),
                rs.getString(9)),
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

  public void rename(long user, long pot, Title title) {
    if (db.update(
            """
            update vuontu.pot p set title=? from vuontu.course c
            where p.id=? and p.course_id=c.id and c.owner_id=?
            """,
            title.title().strip(),
            pot,
            user)
        == 0) throw missing();
  }

  public void synonyms(long user, long word, String value) {
    if (db.update(
            """
            update vuontu.word w set synonyms=? from vuontu.pot p join vuontu.course c on c.id=p.course_id
            where w.id=? and w.pot_id=p.id and c.owner_id=?
            """,
            value.strip(),
            word,
            user)
        == 0) throw missing();
  }

  @Transactional
  public void deletePot(long user, long pot) {
    if (db.queryForList(
            """
            select p.id from vuontu.pot p join vuontu.course c on c.id=p.course_id
            where p.id=? and c.owner_id=? for update of p
            """,
            Long.class,
            pot,
            user)
        .isEmpty()) throw missing();
    db.update("delete from vuontu.word where pot_id=?", pot);
    db.update("delete from vuontu.pot where id=?", pot);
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
    recordActivity(user, cp.completedAt());
  }

  @Transactional
  public void score(long user, long pot, Score result) {
    own(user, pot);
    int score = result.score();
    // Serialize results with imports and other reviews of this pot.
    db.queryForObject("select id from vuontu.pot where id=? for update", Long.class, pot);
    long size =
        db.queryForObject("select count(*) from vuontu.word where pot_id=?", Long.class, pot);
    if (score % 200 != 0 || score > size * 200)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Điểm chưa hợp lệ cho chậu này.");
    db.update("update vuontu.pot set speed_best=greatest(speed_best,?) where id=?", score, pot);
    if (result.answered() == null || result.answered() > 0) {
      recordActivity(user, result.completedAt());
    }
    if (result.answered() == null && result.attemptId() == null) return;
    if (result.answered() == null
        || result.attemptId() == null
        || result.answered() > size
        || result.answered() < score / 200
        || result.answered() - score / 200 > 3)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Kết quả lượt ôn không hợp lệ.");
    if (size == 0 || result.answered() != size || size - score / 200 >= 3) return;
    int inserted =
        db.update(
            "insert into vuontu.review_win(pot_id,attempt_id) values (?,?) on conflict do nothing",
            pot,
            result.attemptId());
    if (inserted == 0) return;
    if (!Boolean.TRUE.equals(
        db.queryForObject(
            "select bool_and(milestone=6) from vuontu.word where pot_id=?", Boolean.class, pot)))
      return;
    db.update(
        """
        update vuontu.pot set review_wins=review_wins+1, next_wither_at=case
          when review_wins=1 then
            (((now() at time zone 'Asia/Ho_Chi_Minh')::date + 1) + time '07:00') at time zone 'Asia/Ho_Chi_Minh'
          when review_wins>=2 and next_wither_at<=now() then
            (((now() at time zone 'Asia/Ho_Chi_Minh')::date + 7) + time '07:00') at time zone 'Asia/Ho_Chi_Minh'
          else next_wither_at end where id=?
        """,
        pot);
  }

  public void reschedule(long user, long pot, Instant when) {
    own(user, pot);
    int changed =
        db.update(
            """
            update vuontu.pot set next_wither_at=? where id=? and review_wins>=2
            and not exists (select 1 from vuontu.word where pot_id=? and milestone<6)
            """,
            java.sql.Timestamp.from(when),
            pot,
            pot);
    if (changed == 0)
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Chỉ chỉnh lịch héo khi chậu đã nở hoa.");
  }
}
