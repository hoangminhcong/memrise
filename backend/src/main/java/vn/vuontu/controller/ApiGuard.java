package vn.vuontu.controller;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class ApiGuard extends OncePerRequestFilter {
  protected void doFilterInternal(
      HttpServletRequest req, HttpServletResponse res, FilterChain chain)
      throws IOException, ServletException {
    String path = req.getServletPath();
    if (path.startsWith("/api/")) {
      res.setHeader("Cache-Control", "no-store");
      if (!req.getMethod().equals("GET") && !"1".equals(req.getHeader("X-Vuon-Tu"))) {
        res.sendError(403);
        return;
      }
      boolean publicAuth = path.equals("/api/auth/login") || path.equals("/api/auth/register");
      if (!publicAuth
          && (req.getSession(false) == null
              || req.getSession(false).getAttribute("account") == null)) {
        res.sendError(401);
        return;
      }
    }
    chain.doFilter(req, res);
  }
}
