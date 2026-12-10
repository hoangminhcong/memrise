package vn.vuontu.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Validator;
import java.io.IOException;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import vn.vuontu.model.Library.Entry;

@Service
public class ImageVocabularyService {
  private static final org.slf4j.Logger log =
      org.slf4j.LoggerFactory.getLogger(ImageVocabularyService.class);
  private static final String INSTRUCTIONS =
      """
      Read visible English vocabulary in order. A line "A = B = C : Vietnamese meaning" is ONE entry.
      Use A as en, copy everything after the colon as vi, and put B, C in synonyms in source order.
      Keep multi-word expressions together. Only include synonyms written in the source.
      Example: "fast = quick = rapid : nhanh" yields ["fast","nhanh","","quick, rapid"].
      When no meaning is written, supply a concise Vietnamese meaning. Give short pos when known.
      Use an empty string for missing synonyms. Skip pronunciation marks and illegible text. JSON only.
      """;
  private static final List<String> DEFAULT_GEMINI_MODELS =
      List.of(
          "gemini-3.5-flash",
          "gemini-3.6-flash",
          "gemini-flash-lite-latest",
          "gemini-flash-latest",
          "gemini-3.5-flash-lite");
  private final RestClient client;
  private final ObjectMapper json;
  private final Validator validator;
  private final String configuredKey, googleKeys, groqKeys, groqModel;
  private final List<String> geminiModels;
  private final boolean preferGroq;
  private final Path referenceEnv;

  private record Cached(long expires, List<Entry> words) {}

  private final Map<String, Cached> cache =
      Collections.synchronizedMap(
          new LinkedHashMap<>(32, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, Cached> oldest) {
              return size() > 64;
            }
          });

  private record Failure(int status, String detail, long until) {
    String message(long now) {
      if (status == 429 && until > now) {
        return detail + " (thử lại sau " + ((until - now + 999) / 1000) + " giây)";
      }
      return detail;
    }
  }

  private final Map<String, Failure> cooldowns = new java.util.concurrent.ConcurrentHashMap<>();
  private final java.util.concurrent.atomic.AtomicInteger googleTurn =
      new java.util.concurrent.atomic.AtomicInteger();
  private final java.util.concurrent.atomic.AtomicInteger groqTurn =
      new java.util.concurrent.atomic.AtomicInteger();

  public ImageVocabularyService(
      RestClient.Builder builder,
      ObjectMapper json,
      Validator validator,
      @Value("${GEMINI_API_KEY:}") String configuredKey,
      @Value("${GEMINI_API_KEYS:}") String googleKeys,
      @Value("${GROQ_API_KEYS:} ${GROQ_API_KEY:}") String groqKeys,
      @Value("${GEMINI_MODEL:}") String model,
      @Value("${GEMINI_MODELS:}") String configuredGeminiModels,
      @Value("${GROQ_VISION_MODEL:qwen/qwen3.8-27b}") String groqModel,
      @Value("${AI_PRIMARY_PROVIDER:groq}") String primaryProvider,
      @Value("${VOCAB_APP_ENV:D:/vocab-app/backend/.env}") String referenceEnv) {
    var transport =
        new JdkClientHttpRequestFactory(
            HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(6))
                .build());
    transport.setReadTimeout(Duration.ofSeconds(45));
    this.client = builder.requestFactory(transport).build();
    this.json = json;
    this.validator = validator;
    this.configuredKey = configuredKey;
    this.googleKeys = googleKeys;
    this.groqKeys = groqKeys;
    this.groqModel = groqModel.isBlank() ? "qwen/qwen3.8-27b" : groqModel.strip();
    var models = new LinkedHashSet<String>();
    for (String item : (model + "," + configuredGeminiModels).split("[,\\s]+")) {
      if (!item.isBlank()) models.add(item.strip());
    }
    models.addAll(DEFAULT_GEMINI_MODELS);
    this.geminiModels = List.copyOf(models);
    this.preferGroq = !"gemini".equalsIgnoreCase(primaryProvider.strip());
    this.referenceEnv = Path.of(referenceEnv);
  }

  private List<String> keys(String configured, String legacy, String name) throws IOException {
    String text = configured + " " + legacy;
    if (text.isBlank()) {
      for (var file : List.of(Path.of(".env"), Path.of("../.env"), referenceEnv)) {
        if (!Files.isRegularFile(file)) continue;
        var properties = new Properties();
        try (var reader = Files.newBufferedReader(file, StandardCharsets.UTF_8)) {
          properties.load(reader);
        }
        text = properties.getProperty(name + "S", "") + " " + properties.getProperty(name, "");
        if (!text.isBlank()) break;
      }
    }
    return Arrays.stream(text.replace("\"", "").replace("'", "").split("[,\\s]+"))
        .filter(key -> !key.isBlank())
        .distinct()
        .toList();
  }

  private List<String> inTurn(List<String> keys, java.util.concurrent.atomic.AtomicInteger turn) {
    if (keys.size() < 2) return keys;
    var ordered = new ArrayList<>(keys);
    Collections.rotate(ordered, -Math.floorMod(turn.getAndIncrement(), ordered.size()));
    return ordered;
  }

  private boolean starts(byte[] bytes, int offset, int... signature) {
    if (bytes.length < offset + signature.length) return false;
    for (int i = 0; i < signature.length; i++)
      if ((bytes[offset + i] & 255) != signature[i]) return false;
    return true;
  }

  public List<Entry> scan(long user, MultipartFile file) throws IOException {
    if (file.isEmpty() || file.getSize() > 8L * 1024 * 1024)
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Chọn ảnh có dung lượng tối đa 8 MB.");
    byte[] bytes = file.getBytes();
    String mime;
    if (starts(bytes, 0, 137, 80, 78, 71, 13, 10, 26, 10)) mime = "image/png";
    else if (starts(bytes, 0, 255, 216, 255)) mime = "image/jpeg";
    else if (starts(bytes, 0, 82, 73, 70, 70) && starts(bytes, 8, 87, 69, 66, 80))
      mime = "image/webp";
    else
      throw new ResponseStatusException(
          HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Chọn ảnh JPG, PNG hoặc WebP.");
    String digest;
    try {
      digest =
          HexFormat.of()
              .formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes));
    } catch (java.security.NoSuchAlgorithmException ex) {
      throw new IllegalStateException(ex);
    }
    String cacheKey = user + ":" + digest;
    var cached = cache.get(cacheKey);
    if (cached != null && cached.expires() > System.currentTimeMillis()) return cached.words();
    String encoded = Base64.getEncoder().encodeToString(bytes);
    var google = inTurn(keys(googleKeys, configuredKey, "GEMINI_API_KEY"), googleTurn);
    var groq = inTurn(keys(groqKeys, "", "GROQ_API_KEY"), groqTurn);
    if (google.isEmpty() && groq.isEmpty())
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE, "Chưa cấu hình khóa quét ảnh.");
    var failures = new LinkedHashMap<String, Failure>();
    List<Entry> words = null;
    if (preferGroq) {
      words = tryProvider("Groq", groqModel, groq, failures, key -> groq(key, mime, encoded));
      if (words == null) words = tryGeminiModels(google, failures, mime, encoded);
    } else {
      words = tryGeminiModels(google, failures, mime, encoded);
      if (words == null)
        words = tryProvider("Groq", groqModel, groq, failures, key -> groq(key, mime, encoded));
    }
    if (words == null) {
      long now = System.currentTimeMillis();
      var reasons =
          failures.entrySet().stream()
              .map(e -> e.getKey() + " " + e.getValue().message(now))
              .collect(java.util.stream.Collectors.joining(". "));
      boolean limited =
          !failures.isEmpty() && failures.values().stream().allMatch(f -> f.status() == 429);
      throw new ResponseStatusException(
          limited ? HttpStatus.TOO_MANY_REQUESTS : HttpStatus.SERVICE_UNAVAILABLE, reasons + ".");
    }
    cache.put(cacheKey, new Cached(System.currentTimeMillis() + 1800000, List.copyOf(words)));
    return words;
  }

  private List<Entry> tryGeminiModels(
      List<String> google, Map<String, Failure> failures, String mime, String encoded) {
    if (google.isEmpty()) return null;
    for (String selected : geminiModels) {
      var words =
          tryProvider(
              "Gemini", selected, google, failures, key -> gemini(selected, key, mime, encoded));
      if (words != null) return words;
    }
    return null;
  }

  private boolean cooling(String scope) {
    var failure = cooldowns.get(scope);
    return failure != null && failure.until() > System.currentTimeMillis();
  }

  private List<Entry> tryProvider(
      String provider,
      String selectedModel,
      List<String> keys,
      Map<String, Failure> failures,
      java.util.function.Function<String, List<Entry>> request) {
    if (keys.isEmpty()) return null;
    String label = provider + " (" + selectedModel + ")";
    String modelScope = "model:" + provider + ":" + selectedModel;
    if (cooling(modelScope)) {
      failures.put(label, cooldowns.get(modelScope));
      return null;
    }
    for (String key : keys) {
      String keyScope = "key:" + key;
      if (cooling(keyScope)) {
        failures.put(label, cooldowns.get(keyScope));
        continue;
      }
      String bucketScope = "bucket:" + key + ":" + selectedModel;
      if (cooling(bucketScope)) {
        failures.put(label, cooldowns.get(bucketScope));
        continue;
      }
      try {
        return request.apply(key);
      } catch (RestClientResponseException ex) {
        int code = ex.getStatusCode().value();
        log.warn("Image scan from {} returned HTTP {}", label, code);
        if (code == 401
            || code == 403
            || (code == 400 && ex.getResponseBodyAsString().contains("API_KEY"))) {
          var failure =
              new Failure(
                  code,
                  "từ chối khóa hoặc quyền truy cập (HTTP " + code + ")",
                  System.currentTimeMillis() + 300000);
          cooldowns.put(keyScope, failure);
          failures.put(label, failure);
          continue;
        }
        if (code == 429) {
          var headers = ex.getResponseHeaders();
          long retryAt = retryTime(headers == null ? null : headers.getFirst("Retry-After"));
          var failure =
              new Failure(
                  code,
                  "đang giới hạn yêu cầu (HTTP 429)",
                  Math.max(System.currentTimeMillis() + 1000, retryAt));
          cooldowns.put(bucketScope, failure);
          failures.put(label, failure);
          continue;
        }
        if (code == 404) {
          var failure =
              new Failure(
                  code,
                  "không tìm thấy mô hình (HTTP 404)",
                  System.currentTimeMillis() + 3600000);
          cooldowns.put(modelScope, failure);
          failures.put(label, failure);
          return null;
        }
        if (code == 503) {
          var failure =
              new Failure(code, "đang bận (HTTP 503)", System.currentTimeMillis() + 30000);
          cooldowns.put(modelScope, failure);
          failures.put(label, failure);
          return null;
        }
        String reason =
            switch (code) {
              case 413 -> "từ chối ảnh vì yêu cầu quá lớn";
              case 400, 422 -> "từ chối định dạng yêu cầu";
              default -> "chưa xử lý được yêu cầu";
            };
        failures.put(label, new Failure(code, reason + " (HTTP " + code + ")", 0));
        return null;
      } catch (RestClientException ex) {
        log.warn(
            "Image scan transport error for {} ({})",
            label,
            ex.getMostSpecificCause().getClass().getSimpleName());
        var cause = ex.getMostSpecificCause();
        boolean timeout =
            cause instanceof java.net.http.HttpTimeoutException
                || cause instanceof java.net.SocketTimeoutException;
        var failure =
            new Failure(
                503,
                timeout ? "không phản hồi kịp" : "gặp lỗi kết nối",
                System.currentTimeMillis() + 10000);
        cooldowns.put(modelScope, failure);
        failures.put(label, failure);
        return null;
      } catch (ResponseStatusException ex) {
        if (ex.getStatusCode().value() != 502) throw ex;
        log.warn("Incomplete vocabulary response from {}", label);
        failures.put(label, new Failure(502, "trả danh sách từ chưa đầy đủ", 0));
        return null;
      }
    }
    return null;
  }

  private long retryTime(String value) {
    if (value != null) {
      try {
        return System.currentTimeMillis() + Long.parseLong(value.strip()) * 1000;
      } catch (NumberFormatException ignored) {
        try {
          return java.time.ZonedDateTime.parse(
                  value, java.time.format.DateTimeFormatter.RFC_1123_DATE_TIME)
              .toInstant()
              .toEpochMilli();
        } catch (java.time.format.DateTimeParseException ignoredDate) {
        }
      }
    }
    return System.currentTimeMillis() + 30000;
  }

  private List<Entry> gemini(String selected, String key, String mime, String data) {
    var schema =
        Map.of(
            "type",
            "ARRAY",
            "items",
            Map.of("type", "ARRAY", "items", Map.of("type", "STRING")));
    var parts =
        List.of(
            Map.of(
                "text",
                INSTRUCTIONS + " Format: [[en,vi,pos,synonyms],...]. Use exactly 4 strings per row."),
            Map.of("inlineData", Map.of("mimeType", mime, "data", data)));
    var generationConfig = new LinkedHashMap<String, Object>();
    generationConfig.put("responseMimeType", "application/json");
    generationConfig.put("responseSchema", schema);
    generationConfig.put("maxOutputTokens", 4096);
    generationConfig.put("thinkingConfig", Map.of("thinkingBudget", 0));
    var body =
        Map.of(
            "contents",
            List.of(Map.of("parts", parts)),
            "generationConfig",
            generationConfig);
    var result =
        post(
            client
                .post()
                .uri(
                    "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                    selected)
                .header("x-goog-api-key", key),
            body);
    if (result == null) throw unreadable();
    var candidate = result.at("/candidates/0");
    String finish = candidate.path("finishReason").asText();
    if ("MAX_TOKENS".equals(finish)) throw pageTooLong();
    if (result.path("promptFeedback").has("blockReason")
        || Set.of("SAFETY", "BLOCKLIST", "PROHIBITED_CONTENT", "RECITATION").contains(finish))
      throw new ResponseStatusException(
          HttpStatus.UNPROCESSABLE_ENTITY, "Gemini không thể xử lý ảnh này.");
    if (!"STOP".equals(finish)) throw unreadable();
    var text = new StringBuilder();
    for (var part : candidate.at("/content/parts"))
      if (!part.path("thought").asBoolean(false)) text.append(part.path("text").asText(""));
    return parse(text.toString());
  }

  private List<Entry> groq(String key, String mime, String data) {
    var content =
        List.of(
            Map.of(
                "type",
                "text",
                "text",
                INSTRUCTIONS
                    + " JSON format: {\"w\":[[\"en\",\"vi\",\"pos\",\"synonyms\"]]}."
                    + " Use exactly 4 strings per row."),
            Map.of(
                "type",
                "image_url",
                "image_url",
                Map.of("url", "data:" + mime + ";base64," + data)));
    var body = new LinkedHashMap<String, Object>();
    body.put("model", groqModel);
    body.put("messages", List.of(Map.of("role", "user", "content", content)));
    body.put("response_format", Map.of("type", "json_object"));
    body.put("max_completion_tokens", 4096);
    if ("qwen/qwen3.8-27b".equals(groqModel)) body.put("reasoning_effort", "none");
    var result =
        post(
            client
                .post()
                .uri("https://api.groq.com/openai/v1/chat/completions")
                .headers(h -> h.setBearerAuth(key)),
            body);
    if (result == null) throw unreadable();
    String finish = result.at("/choices/0/finish_reason").asText();
    if ("length".equals(finish)) throw pageTooLong();
    if (!"stop".equals(finish)) throw unreadable();
    return parse(result.at("/choices/0/message/content").asText());
  }

  private JsonNode post(RestClient.RequestBodySpec request, Object body) {
    try {
      byte[] payload = json.writeValueAsBytes(body);
      return request
          .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
          .contentLength(payload.length)
          .body(payload)
          .retrieve()
          .body(JsonNode.class);
    } catch (JsonProcessingException ex) {
      throw new IllegalStateException("Unable to serialize vision request", ex);
    }
  }

  private List<Entry> parse(String text) {
    try {
      var root = json.readTree(text);
      JsonNode array = root;
      if (root != null && root.isObject()) {
        if (root.path("w").isArray()) array = root.path("w");
        else if (root.path("words").isArray()) array = root.path("words");
      }
      if (array == null || !array.isArray() || array.size() > 500) throw unreadable();
      var entries = new ArrayList<Entry>();
      for (var item : array) {
        String en, vi, pos, synonyms;
        if (item.isArray()) {
          if (item.size() < 2) continue;
          en = tupleText(item, 0);
          vi = tupleText(item, 1);
          pos = tupleText(item, 2);
          // Older five-column responses included a pronunciation before the synonyms.
          synonyms = tupleText(item, item.size() == 5 ? 4 : 3);
        } else if (item.isObject()) {
          en = optionalText(item, "en");
          vi = optionalText(item, "vi");
          pos = optionalText(item, "pos");
          synonyms = cellText(item.path("synonyms"));
        } else {
          throw unreadable();
        }
        // Some providers copy the whole handwritten expression into the English field.
        if (en.contains("=") || en.contains("＝")) {
          String[] sides = en.split("[:：]", 2);
          if (sides.length == 2 && !sides[1].isBlank()) vi = sides[1].strip();
          String[] chain = sides[0].split("[=＝]", 2);
          if (chain.length == 2) {
            en = chain[0].strip();
            synonyms = chain[1] + "," + synonyms;
          }
        }
        if (en.isBlank() || vi.isBlank()) continue;
        var distinct = new LinkedHashMap<String, String>();
        for (String term : synonyms.split("[,，=＝]")) {
          String value = term.strip();
          if (!value.isEmpty() && !value.equalsIgnoreCase(en))
            distinct.putIfAbsent(value.toLowerCase(Locale.ROOT), value);
        }
        var entry = new Entry(clamp(en, 180), clamp(vi, 400), clamp(pos, 30), "", null,
            clamp(String.join(", ", distinct.values()), 1500));
        if (!validator.validate(entry).isEmpty()) throw unreadable();
        entries.add(entry);
      }
      if (entries.isEmpty())
        throw new ResponseStatusException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            "Không tìm thấy từ tiếng Anh. Hãy chụp rõ hơn hoặc cắt sát danh sách từ.");
      return entries;
    } catch (JsonProcessingException ex) {
      throw unreadable();
    }
  }

  private String tupleText(JsonNode array, int index) {
    return cellText(array.path(index));
  }

  private String cellText(JsonNode value) {
    if (value.isArray()) {
      var terms = new ArrayList<String>();
      for (var term : value) {
        if (term.isTextual() && !term.asText().isBlank()) terms.add(term.asText().strip());
      }
      return String.join(", ", terms);
    }
    return value.isTextual() ? value.asText().strip() : "";
  }

  private String clamp(String value, int max) {
    return value.length() <= max ? value : value.substring(0, max).strip();
  }

  private String optionalText(JsonNode item, String field) {
    var value = item.path(field);
    if (value.isMissingNode() || value.isNull()) return "";
    if (!value.isTextual()) throw unreadable();
    return value.asText().strip();
  }

  private ResponseStatusException unreadable() {
    return new ResponseStatusException(
        HttpStatus.BAD_GATEWAY,
        "AI chưa trả về danh sách từ đầy đủ. Hãy thử ảnh rõ hơn hoặc chia thành nhiều ảnh.");
  }

  private ResponseStatusException pageTooLong() {
    return new ResponseStatusException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        "Danh sách quá dài cho một lượt. Hãy cắt ảnh thành hai phần rồi quét từng phần.");
  }
}
