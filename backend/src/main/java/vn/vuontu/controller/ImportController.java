package vn.vuontu.controller;

import java.io.IOException;
import java.util.List;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.vuontu.model.Library.Entry;
import vn.vuontu.model.Library.Account;
import vn.vuontu.service.ImageVocabularyService;

@RestController
class ImportController {
  private final ImageVocabularyService scanner;

  ImportController(ImageVocabularyService scanner) {
    this.scanner = scanner;
  }

  @PostMapping(value = "/api/import/image", consumes = "multipart/form-data")
  List<Entry> scan(@SessionAttribute Account account, @RequestParam("file") MultipartFile file) throws IOException {
    return scanner.scan(account.id(), file);
  }
}
