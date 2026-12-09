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
    library.score(account.id(), id, score.score());
  }
}
