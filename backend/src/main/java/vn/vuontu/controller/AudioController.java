package vn.vuontu.controller;

import org.springframework.web.bind.annotation.*;
import vn.vuontu.model.Library.Account;
import vn.vuontu.service.*;

@RestController
class AudioController {
  private final LibraryService library;
  private final SpeechService speech;

  AudioController(LibraryService library, SpeechService speech) {
    this.library = library;
    this.speech = speech;
  }

  @GetMapping(value = "/api/words/{id}/audio", produces = "audio/mpeg")
  byte[] listen(@SessionAttribute Account account, @PathVariable long id) {
    return speech.audio(library.english(account.id(), id));
  }
}
