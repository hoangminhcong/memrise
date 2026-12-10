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
      Read visible English vocabulary in order. Skip illegible text. For A=B=C use A as en,
      B, C as synonyms. Provide concise Vietnamese meaning (vi), part of speech (pos), IPA (ipa).
      Keep synonyms empty unless given. Return JSON only, no commentary.
      """;
  private static final List<String> FIELDS = List.of("en", "vi", "pos", "ipa", "synonyms");
  private final RestClient client;
  private final ObjectMapper json;
  private final Validator validator;
  private final String configuredKey, googleKeys, groqKeys, model, groqModel;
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
  private final Map<String, Long> unavailableUntil = new java.util.concurrent.ConcurrentHashMap<>();

  public ImageVocabularyService(
      RestClient.Builder builder,
      ObjectMapper json,
      Validator validator,
      @Value("${GEMINI_API_KEY:}") String configuredKey,
      @Value("${GEMINI_API_KEYS:}") String googleKeys,
      @Value("${GROQ_API_KEYS:${GROQ_API_KEY:}}") String groqKeys,
      @Value("${GEMINI_MODEL:gemini-flash-lite-latest}") String model,
      @Value("${GROQ_VISION_MODEL:qwen/qwen3.8-27b}") String groqModel,
      @Value("${VOCAB_APP_ENV:D:/vocab-app/backend/.env}") String referenceEnv) {
    var transport =
        new JdkClientHttpRequestFactory(
            HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(6))
                .build());
    transport.setReadTimeout(Duration.ofSeconds(25));
    this.client = builder.requestFactory(transport).build();
    this.json = json;
    this.validator = validator;
    this.configuredKey = configuredKey;
    this.googleKeys = googleKeys;
    this.groqKeys = groqKeys;
    this.model = model;
    this.groqModel = groqModel;
    this.referenceEnv = Path.of(referenceEnv);
  }

  private List<String> keys(String configured, String legacy, String name) throws IOException {
    String text = configured.isBlank() ? legacy : configured;
    if (text.isBlank()) {
      for (var file : List.of(Path.of(".env"), Path.of("../.env"), referenceEnv)) {
        if (!Files.isRegularFile(file)) continue;
        var properties = new Properties();
        try (var reader = Files.newBufferedReader(file, StandardCharsets.UTF_8)) {
          properties.load(reader);
        }
        text = properties.getProperty(name + "S", properties.getProperty(name, ""));
        if (!text.isBlank()) break;
      }
    }
    return Arrays.stream(text.replace("\"", "").replace("'", "").split("[,\\s]+"))
        .filter(key -> !key.isBlank())
        .distinct()
        .toList();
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
    var google = keys(googleKeys, configuredKey, "GEMINI_API_KEY");
    var groq = keys(groqKeys, "", "GROQ_API_KEY");
    if (google.isEmpty() && groq.isEmpty())
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE, "Chưa cấu hình khóa quét ảnh.");
    var models = new LinkedHashSet<>(List.of(model, "gemini-flash-latest"));
    List<Entry> words = null;
    for (String selected : models) {
      words = tryProvider("Gemini", google, key -> gemini(selected, key, mime, encoded));
      if (words != null) break;
    }
    if (words == null) words = tryProvider("Groq", groq, key -> groq(key, mime, encoded));
    if (words == null)
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE,
          "Dịch vụ quét ảnh chưa sẵn sàng. Kiểm tra khóa, mô hình và hạn mức hoặc thử lại sau.");
    cache.put(cacheKey, new Cached(System.currentTimeMillis() + 1800000, List.copyOf(words)));
    return words;
  }

  private List<Entry> tryProvider(
      String provider,
      List<String> keys,
      java.util.function.Function<String, List<Entry>> request) {
    if (unavailableUntil.getOrDefault(provider, 0L) > System.currentTimeMillis()) return null;
    for (String key : keys) {
      if (unavailableUntil.getOrDefault(key, 0L) > System.currentTimeMillis()) continue;
      try {
        return request.apply(key);
      } catch (RestClientResponseException ex) {
        int code = ex.getStatusCode().value();
        log.warn("Image scan from {} returned HTTP {}", provider, code);
        if (code == 401
            || code == 403
            || (code == 400 && ex.getResponseBodyAsString().contains("API_KEY"))) {
          unavailableUntil.put(key, System.currentTimeMillis() + 300000);
          continue;
        }
        if (code == 429) {
          var headers = ex.getResponseHeaders();
          long retryAt = headers == null ? -1 : retryTime(headers.getFirst("Retry-After"));
          unavailableUntil.put(provider, Math.max(System.currentTimeMillis() + 1000, retryAt));
        }
        return null;
      } catch (RestClientException ex) {
        log.warn("Image scan transport error for {} ({})", provider,
            ex.getMostSpecificCause().getClass().getSimpleName());
        unavailableUntil.put(provider, System.currentTimeMillis() + 10000);
        return null;
      } catch (ResponseStatusException ex) {
        if (ex.getStatusCode().value() != 502) throw ex;
        log.warn("Incomplete vocabulary response from {}", provider);
        return null;
      }
    }
    return null;
  }

  private long retryTime(String value) {
    if (value != null) {
      try {
        return System.currentTimeMillis() + Long.parseLong(value) * 1000;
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
    return System.currentTimeMillis() + 60000;
  }

  private List<Entry> gemini(String selected, String key, String mime, String data) {
    var properties = new LinkedHashMap<String, Object>();
    FIELDS.forEach(field -> properties.put(field, Map.of("type", "STRING")));
    var schema =
        Map.of(
            "type",
            "ARRAY",
            "items",
            Map.of("type", "OBJECT", "properties", properties, "required", FIELDS));
    var parts =
        List.of(
            Map.of("text", INSTRUCTIONS),
            Map.of("inlineData", Map.of("mimeType", mime, "data", data)));
    var body =
        Map.of(
            "contents",
            List.of(Map.of("parts", parts)),
            "generationConfig",
            Map.of(
                "responseMimeType",
                "application/json",
                "responseSchema",
                schema,
                "maxOutputTokens",
                8192));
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
    return parse(text.toString(), false);
  }

  private List<Entry> groq(String key, String mime, String data) {
    var content =
        List.of(
            Map.of(
                "type",
                "text",
                "text",
                INSTRUCTIONS
                    + " JSON format: {\"words\":[{\"en\":\"\",\"vi\":\"\",\"pos\":\"\",\"ipa\":\"\",\"synonyms\":\"\"}]}. Use a string for every field."),
            Map.of(
                "type",
                "image_url",
                "image_url",
                Map.of("url", "data:" + mime + ";base64," + data)));
    var body = new LinkedHashMap<String, Object>();
    body.put("model", groqModel);
    body.put("messages", List.of(Map.of("role", "user", "content", content)));
    body.put("response_format", Map.of("type", "json_object"));
    body.put("max_completion_tokens", 8192);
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
    return parse(result.at("/choices/0/message/content").asText(), true);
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

  private List<Entry> parse(String text, boolean wrapped) {
    try {
      var array = json.readTree(text);
      if (array != null && wrapped) array = array.path("words");
      if (array == null || !array.isArray() || array.size() > 500) throw unreadable();
      var entries = new ArrayList<Entry>();
      for (var item : array) {
        for (String field : FIELDS) if (!item.path(field).isTextual()) throw unreadable();
        var entry = json.treeToValue(item, Entry.class);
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
