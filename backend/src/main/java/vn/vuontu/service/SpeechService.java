package vn.vuontu.service;

import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.HexFormat;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SpeechService {
  private static final Logger log = LoggerFactory.getLogger(SpeechService.class);
  private final Path cache;
  private final EdgeTtsClient client;
  private final Object[] locks = new Object[8];

  SpeechService(@Value("${tts.cache}") String cache) {
    this.cache = Path.of(cache);
    this.client = new EdgeTtsClient();
    java.util.Arrays.setAll(locks, i -> new Object());
  }

  public byte[] audio(String word) {
    try {
      var bytes = word.getBytes(StandardCharsets.UTF_8);
      var key = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
      var file = cache.resolve(key + ".mp3");
      synchronized (locks[Math.floorMod(key.hashCode(), locks.length)]) {
        if (!Files.exists(file)) {
          Files.createDirectories(cache);
          byte[] mp3 = client.synthesize(word);
          var tmp = Files.createTempFile(cache, "voice-", ".part");
          try {
            Files.write(tmp, mp3);
            Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING);
          } finally {
            Files.deleteIfExists(tmp);
          }
        }
        return Files.readAllBytes(file);
      }
    } catch (Exception ex) {
      if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
      log.warn("Speech synthesis failed: {}", ex.getMessage());
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE, "Chưa tải được phát âm. Hãy thử nghe lại.");
    }
  }
}
