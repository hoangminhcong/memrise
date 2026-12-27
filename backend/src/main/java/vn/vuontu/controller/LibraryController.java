package vn.vuontu.controller;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.*;
import vn.vuontu.model.Library.*;
import vn.vuontu.service.LibraryService;

@RestController
@RequestMapping("/api")
class LibraryController {
  private final LibraryService library;

  LibraryController(LibraryService library) {
    this.library = library;
  }

  @GetMapping("/library")
  GardenLibrary garden(@SessionAttribute Account account) {
    return library.garden(account.id());
  }

  @PostMapping("/activity")
  Activity recordActivity(
      @SessionAttribute Account account,
      @RequestBody(required = false) ActivityRequest data) {
    return library.recordActivity(account.id(), data == null ? null : data.completedAt());
  }

  @GetMapping("/courses")
  List<Course> courses(@SessionAttribute Account account) {
    return library.list(account.id());
  }

  @PostMapping("/courses")
  long add(@SessionAttribute Account account, @Valid @RequestBody Title data) {
    return library.course(account.id(), data);
  }

  @PostMapping("/courses/{id}/pots")
  long plant(
      @SessionAttribute Account account, @PathVariable long id, @Valid @RequestBody NewPot data) {
    return library.pot(account.id(), id, data);
  }

  @PostMapping("/courses/{id}/title")
  void renameCourse(@SessionAttribute Account account, @PathVariable long id, @Valid @RequestBody Title data) {
    library.renameCourse(account.id(), id, data);
  }

  @PostMapping("/courses/{id}/delete")
  void deleteCourse(@SessionAttribute Account account, @PathVariable long id) {
    library.deleteCourse(account.id(), id);
  }

  @GetMapping("/pots/{id}/words")
  List<Word> words(@SessionAttribute Account account, @PathVariable long id) {
    return library.words(account.id(), id);
  }

  @PostMapping("/pots/{id}/words")
  int append(
      @SessionAttribute Account account,
      @PathVariable long id,
      @Valid @RequestBody ImportWords data) {
    return library.append(account.id(), id, data.words());
  }

  @PostMapping("/pots/{id}/rounds")
  void saveRound(
      @SessionAttribute Account account, @PathVariable long id, @Valid @RequestBody Checkpoint cp) {
    library.finish(account.id(), id, cp);
  }

  @PostMapping("/pots/{id}/speed")
  void score(
      @SessionAttribute Account account, @PathVariable long id, @Valid @RequestBody Score score) {
    library.score(account.id(), id, score);
  }

  @PostMapping("/pots/{id}/wither-date")
  void reschedule(
      @SessionAttribute Account account, @PathVariable long id, @Valid @RequestBody WitherDate date) {
    library.reschedule(account.id(), id, date.nextWitherAt());
  }

  @PostMapping("/pots/{id}/delete")
  void delete(@SessionAttribute Account account, @PathVariable long id) {
    library.deletePot(account.id(), id);
  }

  @PostMapping("/pots/{id}/title")
  void rename(@SessionAttribute Account account, @PathVariable long id, @Valid @RequestBody Title title) {
    library.rename(account.id(), id, title);
  }

  @PostMapping("/words/{id}/synonyms")
  void synonyms(@SessionAttribute Account account, @PathVariable long id, @Valid @RequestBody Synonyms data) {
    library.synonyms(account.id(), id, data.synonyms());
  }
}
