package vn.vuontu.service;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.StringJoiner;
import java.util.regex.Pattern;
import java.util.zip.GZIPInputStream;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

@Service
public class EnglishDictionary {
  private static final Pattern WORD_BREAK = Pattern.compile("[\\p{Z}\\s‐‑-]+");
  private final Map<String, String> dictionary;
  private final Map<String, String> partsOfSpeech;

  public EnglishDictionary() throws IOException {
    dictionary = load("en_US.txt.gz", false);
    partsOfSpeech = load("wordnet-pos.tsv.gz", true);
  }

  private static Map<String, String> load(String filename, boolean shareValues) throws IOException {
    var resource = new ClassPathResource("pronunciation/" + filename);
    var entries = new HashMap<String, String>();
    try (var stream = resource.getInputStream();
        var gzip = new GZIPInputStream(stream);
        var reader = new BufferedReader(new InputStreamReader(gzip, StandardCharsets.UTF_8))) {
      String line;
      while ((line = reader.readLine()) != null) {
        int tab = line.indexOf('\t');
        String value = line.substring(tab + 1);
        entries.put(line.substring(0, tab), shareValues ? value.intern() : value);
      }
    }
    return entries;
  }

  public String partOfSpeech(String english, String supplied) {
    if (supplied != null && !supplied.isBlank()) return supplied.strip();
    String key = english.strip().toLowerCase(Locale.ROOT).replace('’', '\'');
    return partsOfSpeech.getOrDefault(key, "");
  }

  public String resolve(String english, String supplied) {
    return supplied == null || supplied.isBlank() ? lookup(english) : supplied.strip();
  }

  public String lookup(String english) {
    String term = english.strip().toLowerCase(Locale.ROOT).replace('’', '\'');
    String exact = dictionary.get(term);
    if (exact != null) return exact.length() <= 180 ? exact : "";

    var phrase = new StringJoiner(" ", "/", "/");
    for (String word : WORD_BREAK.split(term, -1)) {
      String readings = dictionary.get(word);
      if (readings == null) return "";
      // For phrases use the first dictionary reading of each word.
      int end = readings.indexOf('/', 1);
      if (!readings.startsWith("/") || end < 2) return "";
      phrase.add(readings.substring(1, end));
    }
    return phrase.length() <= 180 ? phrase.toString() : "";
  }
}
