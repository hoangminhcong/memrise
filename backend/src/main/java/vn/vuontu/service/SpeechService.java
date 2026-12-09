package vn.vuontu.service;

import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SpeechService {
  private final String python, script;
  private final Path cache;
  private final Object[] locks = new Object[8];

  SpeechService(
      @Value("${tts.python}") String python,
      @Value("${tts.script}") String script,
      @Value("${tts.cache}") String cache) {
    this.python = python;
    this.script = script;
    this.cache = Path.of(cache);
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
          var tmp = Files.createTempFile(cache, "voice-", ".part");
          try {
            Process proc =
                new ProcessBuilder(python, script, tmp.toAbsolutePath().toString())
                    .redirectError(ProcessBuilder.Redirect.INHERIT)
                    .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                    .start();
            try {
              try (var input = proc.getOutputStream()) {
                input.write(bytes);
              }
              if (!proc.waitFor(18, TimeUnit.SECONDS)
                  || proc.exitValue() != 0
                  || Files.size(tmp) == 0) throw new java.io.IOException("TTS unavailable");
            } finally {
              if (proc.isAlive()) proc.destroyForcibly().waitFor();
            }
            Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING);
          } finally {
            Files.deleteIfExists(tmp);
          }
        }
        return Files.readAllBytes(file);
      }
    } catch (Exception ex) {
      if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE, "Chưa tải được phát âm. Hãy thử nghe lại.");
    }
  }
}
