package vn.vuontu.controller;

import jakarta.servlet.http.*;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import vn.vuontu.model.Library.*;
import vn.vuontu.service.AccountService;

@RestController
@RequestMapping("/api/auth")
public class AccountController {
  private final AccountService service;

  public AccountController(AccountService service) {
    this.service = service;
  }

  @PostMapping("/{action:login|register}")
  public Account enter(
      @PathVariable String action, @Valid @RequestBody Credentials data, HttpServletRequest req) {
    var account = service.authenticate(data, action.equals("register"));
    if (req.getSession(false) != null) req.getSession(false).invalidate();
    req.getSession(true).setAttribute("account", account);
    return account;
  }

  @GetMapping("/me")
  public Account me(@SessionAttribute Account account) {
    return account;
  }

  @PostMapping("/logout")
  public void logout(HttpSession session) {
    session.invalidate();
  }
}
