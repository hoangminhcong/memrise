package vn.vuontu.model;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public class Library {
  public record Credentials(
      @NotBlank @Email @Size(max = 254) String email,
      @NotNull @Size(min = 8, max = 128) String password) {}

  public record Account(long id, String email) {}

  public record Title(
      @NotBlank @Size(max = 120) String title,
      @Size(max = 32) String image) {}

  public record Entry(
      @NotBlank @Size(max = 180) String en,
      @NotBlank @Size(max = 400) String vi,
      @NotNull @Size(max = 30) String pos,
      @Size(max = 180) String clue,
      @Size(max = 180) String ipa,
      @Size(max = 1500) String synonyms) {}

  public record WordMeta(String ipa, String pos) {}

  public record Synonyms(@NotNull @Size(max = 1500) String synonyms) {}

  public record ImportWords(@NotEmpty @Size(max = 500) List<@NotNull @Valid Entry> words) {}

  public record PronunciationRequest(
      @NotEmpty @Size(max = 500) List<@NotBlank @Size(max = 180) String> words) {}

  public record NewPot(
      @NotBlank @Size(max = 120) String title,
      @NotEmpty @Size(max = 500) List<@NotNull @Valid Entry> words) {}

  public record Word(
      long id,
      String en,
      String vi,
      String pos,
      String clue,
      String ipa,
      int level,
      int batch,
      String synonyms) {}

  public record Pot(
      long id,
      String title,
      String plantDesign,
      int total,
      int bloomed,
      int learnedSteps,
      int best,
      int reviewWins,
      Instant nextWitherAt) {}

  public record WitherDate(@NotNull Instant nextWitherAt) {}

  public record Course(long id, String title, String image, List<Pot> pots) {}

  public record Activity(String day, int streak, int longestStreak) {}

  public record ActivityRequest(Instant completedAt) {}

  public record GardenLibrary(List<Course> courses, Activity activity) {}

  public record Checkpoint(
      @NotNull @Min(1) @Max(2) Integer round,
      @NotEmpty @Size(max = 5) List<@NotNull Long> words,
      Instant completedAt) {}

  public record Score(
      @NotNull @Min(0) @Max(100000) Integer score,
      @Min(0) @Max(500) Integer answered,
      UUID attemptId,
      Instant completedAt) {}
}
