package vn.vuontu.service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.net.http.WebSocketHandshakeException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

final class EdgeTtsClient {
  private static final String TRUSTED_CLIENT_TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
  private static final String WSS_URL =
      "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken="
          + TRUSTED_CLIENT_TOKEN;
  private static final String CHROMIUM_FULL_VERSION = "143.0.3650.75";
  private static final String CHROMIUM_MAJOR_VERSION = "143";
  private static final String SEC_MS_GEC_VERSION = "2-" + CHROMIUM_FULL_VERSION;
  private static final String USER_AGENT =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
          + " (KHTML, like Gecko) Chrome/"
          + CHROMIUM_MAJOR_VERSION
          + ".0.0.0 Safari/537.36 Edg/"
          + CHROMIUM_MAJOR_VERSION
          + ".0.0.0";
  private static final String VOICE =
      "Microsoft Server Speech Text to Speech Voice (en-US, JennyNeural)";
  private static final DateTimeFormatter JS_DATE =
      DateTimeFormatter.ofPattern("EEE MMM dd yyyy HH:mm:ss 'GMT+0000 (Coordinated Universal Time)'")
          .withLocale(Locale.US)
          .withZone(ZoneOffset.UTC);

  private static final long WIN_EPOCH = 11644473600L;
  private static final SecureRandom RANDOM = new SecureRandom();
  private static final HexFormat UPPER_HEX = HexFormat.of().withUpperCase();

  private static final int[] SHA256_INITIAL = {
    0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A,
    0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19
  };
  private static final int[] SHA256_STATE = {
    0xFD9FBEA2, 0x91243CE7, 0xBE499094, 0xCD2E1E0A,
    0x6C006F49, 0x04BD35AB, 0xFEB0A7E4, 0x03EFFBD2
  };
  private static final int[] SHA256_SCHEDULE = {
    0xEB24BF9E, 0x1558691F, 0xA0C09EE2, 0x0CFA32BA,
    0xA622EE8C, 0xD1DD9491, 0xC0DD25A0, 0xF9E70AB6,
    0xF0C31573, 0x7058CE4E, 0x7188E606, 0x00E5AB33,
    0xD258B060, 0x72766564
  };
  private static final int[] SHA256_K = {
    0x428A2F98, 0x71374491, 0xB5C0FBCF, 0xE9B5DBA5,
    0x3956C25B, 0x59F111F1, 0x923F82A4, 0xAB1C5ED5,
    0xD807AA98, 0x12835B01, 0x243185BE, 0x550C7DC3,
    0x72BE5D74, 0x80DEB1FE, 0x9BDC06A7, 0xC19BF174,
    0xE49B69C1, 0xEFBE4786, 0x0FC19DC6, 0x240CA1CC,
    0x2DE92C6F, 0x4A7484AA, 0x5CB0A9DC, 0x76F988DA,
    0x983E5152, 0xA831C66D, 0xB00327C8, 0xBF597FC7,
    0xC6E00BF3, 0xD5A79147, 0x06CA6351, 0x14292967,
    0x27B70A85, 0x2E1B2138, 0x4D2C6DFC, 0x53380D13,
    0x650A7354, 0x766A0ABB, 0x81C2C92E, 0x92722C85,
    0xA2BFE8A1, 0xA81A664B, 0xC24B8B70, 0xC76C51A3,
    0xD192E819, 0xD6990624, 0xF40E3585, 0x106AA070,
    0x19A4C116, 0x1E376C08, 0x2748774C, 0x34B0BCB5,
    0x391C0CB3, 0x4ED8AA4A, 0x5B9CCA4F, 0x682E6FF3,
    0x748F82EE, 0x78A5636F, 0x84C87814, 0x8CC70208,
    0x90BEFFFA, 0xA4506CEB, 0xBEF9A3F7, 0xC67178F2
  };
  private static final int SHA256_ADJUSTMENT = 0xC9DC06A7;
  private static final int[] SHA256_BLOCK_K;
  private static final int SHA256_SIGMA0_ADJ = 0x059C0B80;
  private static final int SHA256_SIGMA1_ADJ = 0x000B92C0;

  private static final int[][] CS64_COEFFS = {
    {0xE82E91B1, 0xB32700D0},
    {0x44DE24C6, 0x88DFF51D},
    {0x3BEB65BC, 0x29514038},
    {0xC89C5933, 0xB328CBDF},
    {0x8D1EC211, 0xD405B4D5},
    {0x314EF5D5, 0x26E55F3C},
    {0xE92491B1, 0x607801C6},
    {0xF0A5B9D5, 0x82B2C1FB},
    {0x06064CF3, 0xFA51A3DA},
    {0xDA79FA60, 0x207CC464},
    {0xBED20560, 0x3C3C74F3},
    {0x89F9C9F8, 0xD2D14B61},
    {0x35FA38C6, 0xBB04A2C1},
    {0xCB49E3C6, 0xC5626167}
  };
  private static final int CS64_FACTOR = 0x82893933;
  private static final int CS64_ADJ0 = 0xF2F90B1A;
  private static final int CS64_ADJ1 = 0x0B1A0000;

  static {
    SHA256_BLOCK_K = SHA256_K.clone();
    SHA256_BLOCK_K[14] = SHA256_ADJUSTMENT;
  }

  private final HttpClient httpClient;
  private volatile double clockSkewSeconds = 0.0;

  EdgeTtsClient() {
    this.httpClient =
        HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();
  }

  byte[] synthesize(String rawText) throws IOException {
    String clean = sanitizeText(rawText);
    if (clean.isEmpty() || clean.length() > 180) {
      throw new IOException("Invalid vocabulary entry");
    }
    String escaped = escapeXml(clean);
    boolean drmRetried = false;
    IOException lastError = null;
    for (int attempt = 0; attempt < 3; attempt++) {
      try {
        return synthesizeOnce(escaped);
      } catch (Handshake403Exception ex) {
        lastError = new IOException("Edge TTS returned HTTP 403", ex);
        if (drmRetried || !adjustClockSkew(ex.serverDate)) {
          throw lastError;
        }
        drmRetried = true;
        attempt--;
      } catch (IOException ex) {
        lastError = ex;
        if (attempt < 2) {
          try {
            Thread.sleep(500L << attempt);
          } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            throw new IOException("Interrupted during TTS retry", ie);
          }
        }
      }
    }
    throw lastError != null ? lastError : new IOException("TTS synthesis failed");
  }

  private byte[] synthesizeOnce(String escapedText) throws IOException, Handshake403Exception {
    String connId = randomHexUuid();
    String url =
        WSS_URL
            + "&ConnectionId="
            + connId
            + "&Sec-MS-GEC="
            + generateSecMsGec(Instant.now().toEpochMilli() / 1000.0 + clockSkewSeconds)
            + "&Sec-MS-GEC-Version="
            + SEC_MS_GEC_VERSION;

    var audioOut = new ByteArrayOutputStream();
    var done = new CompletableFuture<Void>();
    var textBuf = new StringBuilder();
    var binBuf = new ByteArrayOutputStream();
    var wsRef = new AtomicReference<WebSocket>();

    WebSocket.Listener listener =
        new WebSocket.Listener() {
          @Override
          public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
            textBuf.append(data);
            if (last) {
              String message = textBuf.toString();
              textBuf.setLength(0);
              if (hasHeader(message, "Path", "turn.end")) {
                done.complete(null);
                webSocket.sendClose(WebSocket.NORMAL_CLOSURE, "");
                return null;
              }
            }
            webSocket.request(1);
            return null;
          }

          @Override
          public CompletionStage<?> onBinary(WebSocket webSocket, ByteBuffer data, boolean last) {
            byte[] chunk = new byte[data.remaining()];
            data.get(chunk);
            binBuf.writeBytes(chunk);
            if (last) {
              byte[] full = binBuf.toByteArray();
              binBuf.reset();
              if (full.length >= 2) {
                int headerLen = ((full[0] & 0xFF) << 8) | (full[1] & 0xFF);
                int payloadOffset = 2 + headerLen;
                if (payloadOffset <= full.length) {
                  String headerText =
                      new String(full, 2, headerLen, StandardCharsets.UTF_8);
                  if (hasHeader(headerText, "Path", "audio")
                      && hasHeader(headerText, "Content-Type", "audio/mpeg")
                      && payloadOffset < full.length) {
                    audioOut.write(full, payloadOffset, full.length - payloadOffset);
                  }
                }
              }
            }
            webSocket.request(1);
            return null;
          }

          @Override
          public CompletionStage<?> onClose(WebSocket webSocket, int statusCode, String reason) {
            if (!done.isDone()) {
              done.completeExceptionally(
                  new IOException("Edge TTS closed before turn.end (code " + statusCode + ")"));
            }
            return null;
          }

          @Override
          public void onError(WebSocket webSocket, Throwable error) {
            done.completeExceptionally(error);
          }
        };

    WebSocket ws;
    try {
      ws =
          httpClient
              .newWebSocketBuilder()
              .connectTimeout(Duration.ofSeconds(10))
              .header("Pragma", "no-cache")
              .header("Cache-Control", "no-cache")
              .header("Origin", "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold")
              .header("User-Agent", USER_AGENT)
              .header("Accept-Encoding", "gzip, deflate, br, zstd")
              .header("Accept-Language", "en-US,en;q=0.9")
              .header("Cookie", "muid=" + generateMuid() + ";")
              .buildAsync(URI.create(url), listener)
              .get(12, TimeUnit.SECONDS);
      wsRef.set(ws);
    } catch (Exception ex) {
      Throwable cause = ex instanceof CompletionException ? ex.getCause() : ex;
      if (cause instanceof java.util.concurrent.ExecutionException ee && ee.getCause() != null) {
        cause = ee.getCause();
      }
      if (cause instanceof WebSocketHandshakeException wse
          && wse.getResponse() != null
          && wse.getResponse().statusCode() == 403) {
        String dateHeader = wse.getResponse().headers().firstValue("Date").orElse(null);
        throw new Handshake403Exception(dateHeader, wse);
      }
      if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
      throw new IOException("Edge TTS handshake failed", cause);
    }

    try {
      String timestamp = JS_DATE.format(Instant.now());
      String speechConfig =
          "X-Timestamp:"
              + timestamp
              + "\r\n"
              + "Content-Type:application/json; charset=utf-8\r\n"
              + "Path:speech.config\r\n\r\n"
              + "{\"context\":{\"synthesis\":{\"audio\":{\"metadataoptions\":{"
              + "\"sentenceBoundaryEnabled\":\"true\",\"wordBoundaryEnabled\":\"false\""
              + "},\"outputFormat\":\"audio-24khz-48kbitrate-mono-mp3\"}}}}\r\n";

      String ssml =
          "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>"
              + "<voice name='"
              + VOICE
              + "'>"
              + "<prosody pitch='+0Hz' rate='+0%' volume='+0%'>"
              + escapedText
              + "</prosody></voice></speak>";

      String ssmlMsg =
          "X-RequestId:"
              + randomHexUuid()
              + "\r\n"
              + "Content-Type:application/ssml+xml\r\n"
              + "X-Timestamp:"
              + timestamp
              + "Z\r\n"
              + "Path:ssml\r\n\r\n"
              + ssml;

      ws.sendText(speechConfig, true).get(5, TimeUnit.SECONDS);
      ws.sendText(ssmlMsg, true).get(5, TimeUnit.SECONDS);
      done.get(18, TimeUnit.SECONDS);
    } catch (Exception ex) {
      if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
      throw new IOException("Edge TTS stream failed", ex);
    } finally {
      WebSocket active = wsRef.get();
      if (active != null && !active.isOutputClosed()) {
        active.abort();
      }
    }

    byte[] result = audioOut.toByteArray();
    if (result.length == 0) {
      throw new IOException("Edge TTS returned empty audio");
    }
    return result;
  }

  private boolean adjustClockSkew(String serverDate) {
    if (serverDate == null || serverDate.isBlank()) return false;
    try {
      double serverEpoch =
          ZonedDateTime.parse(serverDate, DateTimeFormatter.RFC_1123_DATE_TIME)
              .toInstant()
              .toEpochMilli()
              / 1000.0;
      double clientEpoch = Instant.now().toEpochMilli() / 1000.0 + clockSkewSeconds;
      clockSkewSeconds += (serverEpoch - clientEpoch);
      return true;
    } catch (Exception ignored) {
      return false;
    }
  }

  private static boolean hasHeader(String headers, String key, String expected) {
    for (String line : headers.split("\r\n")) {
      int colon = line.indexOf(':');
      if (colon > 0) {
        String k = line.substring(0, colon).trim();
        String v = line.substring(colon + 1).trim();
        if (k.equals(key) && v.equals(expected)) return true;
      }
    }
    return false;
  }

  private static String sanitizeText(String raw) {
    if (raw == null) return "";
    var sb = new StringBuilder(raw.length());
    for (int i = 0; i < raw.length(); i++) {
      char c = raw.charAt(i);
      if ((c <= 8) || (c >= 11 && c <= 12) || (c >= 14 && c <= 31)) {
        sb.append(' ');
      } else {
        sb.append(c);
      }
    }
    return sb.toString().trim();
  }

  private static String escapeXml(String text) {
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
  }

  private static String randomHexUuid() {
    return UUID.randomUUID().toString().replace("-", "");
  }

  private static String generateMuid() {
    byte[] bytes = new byte[16];
    RANDOM.nextBytes(bytes);
    return UPPER_HEX.formatHex(bytes);
  }

  static String generateSecMsGec(double unixSeconds) {
    double ticks = unixSeconds + WIN_EPOCH;
    ticks -= ticks % 300.0;
    ticks *= 1e9 / 100.0;
    String str = String.format(Locale.ROOT, "%.0f", ticks) + TRUSTED_CLIENT_TOKEN;
    byte[] data = str.getBytes(StandardCharsets.US_ASCII);
    byte[] digest = customSha256(data);
    int[] cs = cs64Digest(data, digest);
    byte[] csBytes =
        ByteBuffer.allocate(8)
            .order(ByteOrder.LITTLE_ENDIAN)
            .putInt(cs[0])
            .putInt(cs[1])
            .array();
    return UPPER_HEX.formatHex(csBytes) + "-" + UPPER_HEX.formatHex(digest);
  }

  private static int sigma0(int v) {
    return Integer.rotateRight(v, 7) ^ Integer.rotateRight(v, 18) ^ (v >>> 3);
  }

  private static int sigma1(int v) {
    return Integer.rotateRight(v, 17) ^ Integer.rotateRight(v, 19) ^ (v >>> 10);
  }

  private static int[] sha256Rounds(int[] state, int[] words, int firstRound) {
    int a = state[0], b = state[1], c = state[2], d = state[3];
    int e = state[4], f = state[5], g = state[6], h = state[7];
    int[] k = firstRound == 14 ? SHA256_BLOCK_K : SHA256_K;
    for (int i = firstRound; i < 64; i++) {
      int s1 =
          Integer.rotateRight(e, 6) ^ Integer.rotateRight(e, 11) ^ Integer.rotateRight(e, 25);
      int ch = g ^ (e & (f ^ g));
      int t1 = h + s1 + ch + k[i] + words[i];
      int s0 =
          Integer.rotateRight(a, 2) ^ Integer.rotateRight(a, 13) ^ Integer.rotateRight(a, 22);
      int maj = (a & b) | (c & (a | b));
      int t2 = s0 + maj;
      h = g;
      g = f;
      f = e;
      e = d + t1;
      d = c;
      c = b;
      b = a;
      a = t1 + t2;
    }
    return new int[] {a, b, c, d, e, f, g, h};
  }

  private static void expandSchedule(int[] words, int firstWord) {
    for (int i = firstWord; i < 64; i++) {
      words[i] = sigma1(words[i - 2]) + words[i - 7] + sigma0(words[i - 15]) + words[i - 16];
    }
  }

  private static int[] sha256Init(byte[] data) {
    int[] words = new int[64];
    words[14] = ((data[0] & 0xFF) << 16) | ((data[1] & 0xFF) << 8) | (data[2] & 0xFF);
    words[15] =
        ((data[3] & 0xFF) << 24)
            | ((data[4] & 0xFF) << 16)
            | ((data[5] & 0xFF) << 8)
            | (data[6] & 0xFF);
    for (int i = 16; i < 30; i++) {
      int value = SHA256_SCHEDULE[i - 16];
      if (i - 2 >= 14) {
        int s1 = sigma1(words[i - 2]);
        value += (i == 16) ? (s1 ^ SHA256_SIGMA1_ADJ) : s1;
      }
      if (i - 7 >= 14) {
        value += words[i - 7];
      }
      if (i - 15 >= 14) {
        int s0 = sigma0(words[i - 15]);
        value += (i == 29) ? (s0 ^ SHA256_SIGMA0_ADJ) : s0;
      }
      words[i] = value;
    }
    words[30] =
        sigma1(words[28])
            + words[23]
            + sigma0(words[15])
            + words[14]
            + SHA256_ADJUSTMENT
            - SHA256_K[14];
    expandSchedule(words, 31);
    int[] working = sha256Rounds(SHA256_STATE, words, 14);
    int[] out = new int[8];
    for (int i = 0; i < 8; i++) out[i] = SHA256_INITIAL[i] + working[i];
    return out;
  }

  private static byte[] customSha256(byte[] data) {
    int totalLen = 57 + data.length;
    int tailLen = data.length - 7;
    int padZeros = Math.floorMod(55 - totalLen, 64);
    ByteBuffer padded = ByteBuffer.allocate(tailLen + 1 + padZeros + 8).order(ByteOrder.BIG_ENDIAN);
    padded.put(data, 7, tailLen);
    padded.put((byte) 0x80);
    for (int i = 0; i < padZeros; i++) padded.put((byte) 0);
    padded.putLong((long) totalLen * 8L);
    byte[] blocks = padded.array();

    int[] state = sha256Init(data);
    int[] words = new int[64];
    for (int offset = 0; offset < blocks.length; offset += 64) {
      for (int i = 0; i < 16; i++) {
        int p = offset + i * 4;
        words[i] =
            ((blocks[p] & 0xFF) << 24)
                | ((blocks[p + 1] & 0xFF) << 16)
                | ((blocks[p + 2] & 0xFF) << 8)
                | (blocks[p + 3] & 0xFF);
      }
      expandSchedule(words, 16);
      int[] working = sha256Rounds(state, words, 0);
      for (int i = 0; i < 8; i++) state[i] += working[i];
    }
    ByteBuffer out = ByteBuffer.allocate(32).order(ByteOrder.BIG_ENDIAN);
    for (int s : state) out.putInt(s);
    return out.array();
  }

  private static int[] cs64Digest(byte[] data, byte[] digest) {
    ByteBuffer db = ByteBuffer.wrap(digest).order(ByteOrder.LITTLE_ENDIAN);
    int keyA = db.getInt() | 1;
    int keyB = db.getInt() | 1;
    int factorA = keyA * CS64_FACTOR;
    int factorB = keyB * CS64_FACTOR;

    byte[] prefixed = new byte[1 + data.length];
    System.arraycopy(data, 0, prefixed, 1, data.length);
    int padLen = (prefixed.length + 3) & ~3;
    int wordCount = padLen / 4;
    if ((wordCount & 1) != 0) wordCount++;
    byte[] padded = new byte[wordCount * 4];
    System.arraycopy(prefixed, 0, padded, 0, prefixed.length);
    ByteBuffer wb = ByteBuffer.wrap(padded).order(ByteOrder.LITTLE_ENDIAN);

    int totalTerms = CS64_COEFFS.length + wordCount;
    int[] terms = new int[totalTerms];
    int[] offsets = new int[totalTerms];
    for (int i = 0; i < CS64_COEFFS.length; i++) {
      terms[i] = CS64_COEFFS[i][0] * ((i & 1) == 0 ? factorA : factorB);
      offsets[i] = CS64_COEFFS[i][1];
    }
    for (int i = 0; i < wordCount; i++) {
      int w = wb.getInt();
      int term = w * ((i & 1) == 0 ? keyA : keyB);
      int off = Integer.rotateLeft(w, 16) * ((i & 1) == 0 ? 0xEF0569FB : 0xC31713DB);
      if (i == 0) {
        term += CS64_ADJ0 * factorA;
        off += CS64_ADJ1;
      }
      terms[CS64_COEFFS.length + i] = term;
      offsets[CS64_COEFFS.length + i] = off;
    }

    int swapAcc = 0, swapLast = 0, state = 0, acc = 0;
    for (int i = 0; i < totalTerms; i += 2) {
      int x = terms[i], y = terms[i + 1];
      int t = Integer.rotateLeft(offsets[i] + x, 16);
      int q = t * 0x76F50F34;
      swapAcc += Integer.rotateLeft(q, 16) * 0xC3EFEA97 + q;
      t = Integer.rotateLeft(offsets[i + 1] + y, 16);
      q = t * 0x1881CE3C;
      swapLast = Integer.rotateLeft(q, 16) * 0x35BD1EC9 + q;
      swapAcc += swapLast;

      state = state * keyA + x;
      state = Integer.rotateLeft(state, 16) * 0xCF98B111;
      state = Integer.rotateLeft(state, 16) * 0x87085B9F;
      state = Integer.rotateLeft(state, 16) * 0x12CEB96D;
      state = Integer.rotateLeft(state, 16) * 0x257E1D83;
      acc += state;
      t = state * keyB + y;
      t = Integer.rotateLeft(t, 16) * 0xA27416F5;
      t = Integer.rotateLeft(t, 16) * 0xD38396FF;
      state = Integer.rotateLeft(Integer.rotateLeft(t, 16) * 0x7C932B89, 16) * 0xBFA49F69;
      acc += state;
    }
    return new int[] {swapLast ^ state, swapAcc ^ acc};
  }

  private static final class Handshake403Exception extends Exception {
    final String serverDate;

    Handshake403Exception(String serverDate, Throwable cause) {
      super(cause);
      this.serverDate = serverDate;
    }
  }
}
