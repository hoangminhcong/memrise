package vn.vuontu.controller;

import jakarta.validation.Valid;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.vuontu.model.Library.Entry;
import vn.vuontu.model.Library.Account;
import vn.vuontu.model.Library.PronunciationRequest;
import vn.vuontu.service.ImageVocabularyService;
import vn.vuontu.service.PronunciationService;

@RestController
class ImportController {
  private final ImageVocabularyService scanner;
  private final PronunciationService pronunciations;

  ImportController(ImageVocabularyService scanner, PronunciationService pronunciations) {
    this.scanner = scanner;
    this.pronunciations = pronunciations;
  }

  @PostMapping("/api/import/pronunciations")
  Map<String, String> pronunciations(@Valid @RequestBody PronunciationRequest request) {
    var result = new LinkedHashMap<String, String>();
    for (String word : request.words()) result.computeIfAbsent(word, pronunciations::lookup);
    return result;
  }

  @PostMapping(value = "/api/import/image", consumes = "multipart/form-data")
  List<Entry> scan(@SessionAttribute Account account, @RequestParam("file") MultipartFile file) throws IOException {
    return scanner.scan(account.id(), file);
  }
}
