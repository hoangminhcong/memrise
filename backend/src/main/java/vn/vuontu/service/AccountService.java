package vn.vuontu.service;

import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import vn.vuontu.model.Library.*;

@Service
public class AccountService {
  private final JdbcTemplate db;
  private final Pbkdf2PasswordEncoder encoder =
      Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8();
  private final String dummy = encoder.encode("timing-placeholder");

  public AccountService(JdbcTemplate db) {
    this.db = db;
  }

  public Account authenticate(Credentials data, boolean register) {
    String email = data.email().strip().toLowerCase(Locale.ROOT);
    if (register) {
      var result =
          db.query(
              "insert into vuontu.account(email,password_hash) values (?,?) on conflict(email) do"
                  + " nothing returning id",
              (rs, i) -> new Account(rs.getLong(1), email),
              email,
              encoder.encode(data.password()));
      if (result.isEmpty())
        throw new ResponseStatusException(HttpStatus.CONFLICT, "Email đã được đăng ký.");
      return result.get(0);
    }
    var users = db.queryForList("select id,password_hash from vuontu.account where email=?", email);
    String hash = users.isEmpty() ? dummy : (String) users.get(0).get("password_hash");
    if (!encoder.matches(data.password(), hash) || users.isEmpty())
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Email hoặc mật khẩu chưa đúng.");
    return new Account(((Number) users.get(0).get("id")).longValue(), email);
  }
}
